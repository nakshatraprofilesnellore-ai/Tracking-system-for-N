const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { validLocationTimestamp, validGpsSnapshot, evaluateMovement } = require('./tripDetection');
const { sendPushBestEffort } = require('./notificationDelivery');
const {
  requireOwnerUid, requireActiveDriverProfile, validateLocationShareRequest,
  requirePendingShareRequest, requireValidShareRequestId, requireRevocableShareGrant
} = require('./locationSharePolicy');

initializeApp();
const db = getFirestore();

function requireOwner(request) {
  return requireOwnerUid(request.auth, HttpsError);
}
function requireDriver(request) {
  if (!request.auth || request.auth.token.role !== 'driver') {
    throw new HttpsError('permission-denied', 'An authenticated Driver account is required.');
  }
  return request.auth.uid;
}
async function assertActiveDriver(uid) {
  const snap = await db.doc(`drivers/${uid}`).get();
  return requireActiveDriverProfile(snap.exists ? snap.data() : null, HttpsError);
}
async function notifyUsers(uids, notification, data = {}) {
  const unique = [...new Set(uids.filter(Boolean))];
  if (!unique.length) return;
  await Promise.all(unique.map(uid => db.collection('userNotifications').add({
    userUid: uid,
    title: String(notification.title || 'TR System notification').slice(0, 120),
    body: String(notification.body || '').slice(0, 500),
    type: String(data.type || 'system'),
    data,
    read: false,
    createdAt: FieldValue.serverTimestamp()
  })));
  try {
    const docs = await Promise.all(unique.map(uid => db.doc(`deviceTokens/${uid}`).get()));
    const tokenOwners = docs.flatMap((snap, index) => snap.exists
      ? (snap.data().tokens || []).filter(token => typeof token === 'string' && token.length >= 20)
        .map(token => ({ uid: unique[index], token }))
      : []);
    for (let offset = 0; offset < tokenOwners.length; offset += 500) {
      const batch = tokenOwners.slice(offset, offset + 500);
      const tokens = batch.map(item => item.token);
      const invalidByUid = new Map();
      await sendPushBestEffort({
        tokens,
        send: batchTokens => getMessaging().sendEachForMulticast({
          tokens: batchTokens,
          notification,
          data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]))
        }),
        removeInvalidTokens: async invalidTokens => {
          invalidTokens.forEach(token => {
            const item = batch.find(entry => entry.token === token);
            if (!item) return;
            if (!invalidByUid.has(item.uid)) invalidByUid.set(item.uid, []);
            invalidByUid.get(item.uid).push(token);
          });
          await Promise.all([...invalidByUid].map(([uid, tokensToRemove]) =>
            db.doc(`deviceTokens/${uid}`).update({
              tokens: FieldValue.arrayRemove(...tokensToRemove),
              updatedAt: FieldValue.serverTimestamp()
            })
          ));
        }
      });
    }
  } catch (error) {
    console.warn('Push notification preparation failed; in-app notifications remain saved.', error);
  }
}
async function audit(actorUid, action, target, details = {}) {
  await db.collection('auditLogs').add({
    actorUid, action, target, details,
    createdAt: FieldValue.serverTimestamp()
  });
}



exports.registerDeviceToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before registering this device.');
  const token = String((request.data || {}).token || '').trim();
  const platform = String((request.data || {}).platform || 'unknown');
  if (token.length < 20 || token.length > 4096 || !['android', 'web'].includes(platform)) {
    throw new HttpsError('invalid-argument', 'A valid FCM token and supported platform are required.');
  }
  await db.doc(`deviceTokens/${request.auth.uid}`).set({
    tokens: FieldValue.arrayUnion(token),
    platforms: FieldValue.arrayUnion(platform),
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });
  return { ok: true };
});

exports.unregisterDeviceToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before removing this device.');
  const token = String((request.data || {}).token || '').trim();
  if (token.length < 20 || token.length > 4096) {
    throw new HttpsError('invalid-argument', 'A valid FCM token is required.');
  }
  await db.doc(`deviceTokens/${request.auth.uid}`).set({
    tokens: FieldValue.arrayRemove(token),
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });
  return { ok: true };
});

exports.registerOwnerSettings = onCall(async (request) => {
  const ownerUid = requireOwner(request);
  await db.doc('ownerSettings/main').set({ ownerUid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { ok: true };
});

exports.registerDriverProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in before requesting Driver access.');
  const uid = request.auth.uid;
  const email = String(request.auth.token.email || '').trim().toLowerCase();
  const displayName = String((request.data || {}).displayName || '').trim().slice(0, 100);
  const phone = String((request.data || {}).phone || '').trim().slice(0, 30);
  if (!email || !displayName) throw new HttpsError('invalid-argument', 'Name and verified account email are required.');
  const ref = db.doc(`drivers/${uid}`);
  const existing = await ref.get();
  if (existing.exists) return { ok: true, status: existing.data().status || 'pending' };
  await ref.create({
    uid, email, displayName, phone,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await audit(uid, 'driver_access_requested', uid, { email });
  const ownerSettings = await db.doc('ownerSettings/main').get();
  const ownerUid = ownerSettings.exists ? ownerSettings.data().ownerUid : null;
  if (ownerUid) await notifyUsers([ownerUid], { title: 'New Driver access request', body: `${displayName} requested access to Drive.` }, { type: 'driver_access_requested', driverUid: uid });
  return { ok: true, status: 'pending' };
});

exports.setDriverAccess = onCall(async (request) => {
  const ownerUid = requireOwner(request);
  const { driverUid, active } = request.data || {};
  if (typeof driverUid !== 'string' || typeof active !== 'boolean') {
    throw new HttpsError('invalid-argument', 'driverUid and active are required.');
  }
  const ref = db.doc(`drivers/${driverUid}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Driver access request not found.');
  const user = await require('firebase-admin/auth').getAuth().getUser(driverUid);
  const claims = { ...(user.customClaims || {}) };
  if (active) {
    claims.role = 'driver';
    delete claims.owner;
  } else {
    delete claims.role;
  }
  await require('firebase-admin/auth').getAuth().setCustomUserClaims(driverUid, claims);
  await ref.update({
    status: active ? 'active' : 'disabled',
    accessChangedBy: ownerUid,
    accessChangedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await audit(ownerUid, active ? 'driver_access_activated' : 'driver_access_disabled', driverUid);
  await notifyUsers([driverUid], {
    title: active ? 'Drive access activated' : 'Drive access disabled',
    body: active ? 'The Owner approved your Driver access.' : 'Your Driver access was disabled by the Owner.'
  }, { type: active ? 'driver_access_activated' : 'driver_access_disabled' });
  return { ok: true, status: active ? 'active' : 'disabled' };
});



exports.listActiveDriversForSharing = onCall(async (request) => {
  const callerUid = requireDriver(request);
  await assertActiveDriver(callerUid);
  const snap = await db.collection('drivers').where('status', '==', 'active').get();
  return { drivers: snap.docs.filter(d => d.id !== callerUid).map(d => ({
    uid: d.id, displayName: d.data().displayName || d.data().email || 'Driver'
  })) };
});

exports.submitLocationShareRequest = onCall(async (request) => {
  const requesterUid = requireDriver(request);
  await assertActiveDriver(requesterUid);
  const { recipientUid, shareType, durationMinutes } = request.data || {};
  validateLocationShareRequest({ requesterUid, recipientUid, shareType, durationMinutes }, HttpsError);
  const recipient = await assertActiveDriver(recipientUid);
  const duplicate = await db.collection('locationShareRequests')
    .where('requesterUid', '==', requesterUid)
    .where('recipientUid', '==', recipientUid)
    .where('status', '==', 'pending').limit(1).get();
  if (!duplicate.empty) throw new HttpsError('already-exists', 'A pending request already exists for this Driver.');
  const requester = await db.doc(`drivers/${requesterUid}`).get();
  const ref = db.collection('locationShareRequests').doc();
  await ref.create({
    requesterUid, requesterName: requester.data().displayName || requester.data().email || 'Driver',
    recipientUid, recipientName: recipient.displayName || recipient.email || 'Driver',
    shareType, durationMinutes, status: 'pending',
    createdAt: FieldValue.serverTimestamp()
  });
  const ownerSettings = await db.doc('ownerSettings/main').get();
  const ownerUid = ownerSettings.exists ? ownerSettings.data().ownerUid : null;
  if (ownerUid) await notifyUsers([ownerUid], {
    title: 'Driver location-sharing approval needed',
    body: `${requester.data().displayName || 'A Driver'} requests ${shareType} location sharing with ${recipient.displayName || 'another Driver'}.`
  }, { type: 'location_share_requested', requestId: ref.id });
  await audit(requesterUid, 'location_share_requested', ref.id, { recipientUid, shareType, durationMinutes });
  return { ok: true, requestId: ref.id, status: 'pending' };
});

exports.approveLocationShare = onCall(async (request) => {
  const ownerUid = requireOwner(request);
  const { requestId } = request.data || {};
  requireValidShareRequestId(requestId, HttpsError);
  const reqRef = db.doc(`locationShareRequests/${requestId}`);
  const reqSnap = await reqRef.get();
  if (!reqSnap.exists) throw new HttpsError('not-found', 'Share request not found.');
  const share = reqSnap.data();
  requirePendingShareRequest(share, HttpsError);
  validateLocationShareRequest({
    requesterUid: share.requesterUid, recipientUid: share.recipientUid,
    shareType: share.shareType, durationMinutes: share.durationMinutes
  }, HttpsError);
  const expiresAt = Timestamp.fromMillis(Date.now() + share.durationMinutes * 60 * 1000);
  const requesterRef = db.doc(`drivers/${share.requesterUid}`);
  const recipientRef = db.doc(`drivers/${share.recipientUid}`);
  const gpsRef = db.doc(`gpsLocations/${share.requesterUid}`);
  const grantId = `${share.requesterUid}_${share.recipientUid}`;
  const grantRef = db.doc(`locationShareGrants/${grantId}`);
  await db.runTransaction(async tx => {
    const [fresh, requesterProfile, recipientProfile] = await Promise.all([
      tx.get(reqRef), tx.get(requesterRef), tx.get(recipientRef)
    ]);
    if (!fresh.exists) throw new HttpsError('not-found', 'Share request not found.');
    requirePendingShareRequest(fresh.data(), HttpsError);
    requireActiveDriverProfile(requesterProfile.exists ? requesterProfile.data() : null, HttpsError);
    requireActiveDriverProfile(recipientProfile.exists ? recipientProfile.data() : null, HttpsError);
    let locationSnapshot = null;
    if (share.shareType === 'current') {
      const gps = await tx.get(gpsRef);
      if (!gps.exists || !validGpsSnapshot(gps.data())) {
        throw new HttpsError('failed-precondition', 'A fresh, valid GPS fix is not available. Ask the Driver to open Drive and refresh their location before approving this current-location request.');
      }
      const point = gps.data();
      locationSnapshot = {
        latitude: point.latitude, longitude: point.longitude,
        accuracy: point.accuracy, receivedAt: point.receivedAt || null,
        locationTimestamp: point.locationTimestamp
      };
    }
    tx.update(reqRef, { status: 'approved', decidedBy: ownerUid, decidedAt: FieldValue.serverTimestamp(), expiresAt });
    tx.set(grantRef, {
      driverUid: share.requesterUid, recipientUid: share.recipientUid,
      requestId, shareType: share.shareType, status: 'approved',
      approvedBy: ownerUid, approvedAt: FieldValue.serverTimestamp(), expiresAt,
      ...(share.shareType === 'current' ? { locationSnapshot } : {})
    });
  });
  await audit(ownerUid, 'location_share_approved', requestId, { requesterUid: share.requesterUid, recipientUid: share.recipientUid, shareType: share.shareType, durationMinutes: share.durationMinutes });
  await notifyUsers([share.requesterUid, share.recipientUid], { title: 'Location sharing approved', body: `Owner approved ${share.shareType} location sharing.` }, { type: 'location_share_approved', requestId });
  return { ok: true, expiresAt: expiresAt.toDate().toISOString() };
});

exports.rejectLocationShare = onCall(async (request) => {
  const ownerUid = requireOwner(request);
  const { requestId, reason = '' } = request.data || {};
  requireValidShareRequestId(requestId, HttpsError);
  const ref = db.doc(`locationShareRequests/${requestId}`);
  let recipientUid = null;
  let requesterUid = null;
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Share request not found.');
    requirePendingShareRequest(snap.data(), HttpsError);
    recipientUid = snap.data().recipientUid;
    requesterUid = snap.data().requesterUid;
    tx.update(ref, { status: 'rejected', decidedBy: ownerUid, decidedAt: FieldValue.serverTimestamp(), rejectionReason: String(reason).slice(0, 300) });
  });
  await audit(ownerUid, 'location_share_rejected', requestId, { reason: String(reason).slice(0, 300) });
  await notifyUsers([requesterUid, recipientUid], { title: 'Location sharing request declined', body: 'The Owner did not approve this request.' }, { type: 'location_share_rejected', requestId });
  return { ok: true };
});

exports.revokeLocationShare = onCall(async (request) => {
  const ownerUid = requireOwner(request);
  const { driverUid, recipientUid, reason = '' } = request.data || {};
  validateLocationShareRequest({ requesterUid: driverUid, recipientUid, shareType: 'live', durationMinutes: 1 }, HttpsError);
  const grantRef = db.doc(`locationShareGrants/${driverUid}_${recipientUid}`);
  await db.runTransaction(async tx => {
    const grant = await tx.get(grantRef);
    requireRevocableShareGrant(grant.exists ? grant.data() : null, HttpsError);
    tx.update(grantRef, { status: 'revoked', revokedBy: ownerUid, revokedAt: FieldValue.serverTimestamp(), revokeReason: String(reason).slice(0, 300) });
  });
  await audit(ownerUid, 'location_share_revoked', `${driverUid}_${recipientUid}`, { driverUid, recipientUid, reason: String(reason).slice(0, 300) });
  await notifyUsers([driverUid, recipientUid], { title: 'Location sharing ended', body: 'The Owner revoked this location-sharing permission.' }, { type: 'location_share_revoked' });
  return { ok: true };
});

exports.completeTrip = onCall(async (request) => {
  const ownerUid = requireOwner(request);
  const { tripId, completionNote = '' } = request.data || {};
  if (typeof tripId !== 'string' || !tripId.trim()) throw new HttpsError('invalid-argument', 'A valid tripId is required.');
  const ref = db.doc(`trips/${tripId}`);
  let driverUid = null;
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Trip not found.');
    if (snap.data().status === 'completed') throw new HttpsError('failed-precondition', 'Trip is already completed.');
    driverUid = snap.data().driverUid || null;
    const stateRef = driverUid ? db.doc(`driverTrackingState/${driverUid}`) : null;
    const gpsRef = driverUid ? db.doc(`gpsLocations/${driverUid}`) : null;
    const [stateSnap, gpsSnap] = stateRef
      ? await Promise.all([tx.get(stateRef), tx.get(gpsRef)])
      : [null, null];
    const finalGps = gpsSnap && gpsSnap.exists ? gpsSnap.data() : null;
    tx.update(ref, {
      status: 'completed',
      completedBy: ownerUid,
      completedAt: FieldValue.serverTimestamp(),
      endedAt: FieldValue.serverTimestamp(),
      completionNote: String(completionNote).slice(0, 500),
      ...(finalGps && Number.isFinite(finalGps.latitude) && Number.isFinite(finalGps.longitude)
        ? { endLatitude: finalGps.latitude, endLongitude: finalGps.longitude }
        : {})
    });
    if (stateSnap && stateSnap.exists && stateSnap.data().activeTripId === tripId) {
      tx.update(stateRef, { activeTripId: null, movingSamples: 0, movingSinceMs: null, lastMovingSampleAtMs: null, updatedAt: FieldValue.serverTimestamp() });
    }
  });
  await audit(ownerUid, 'trip_completed_by_owner', tripId, { driverUid, completionNote: String(completionNote).slice(0, 500) });
  if (driverUid) await notifyUsers([driverUid], { title: 'Trip completed', body: 'The Owner marked your trip as completed.' }, { type: 'trip_completed', tripId });
  return { ok: true };
});

exports.submitDriverGps = onCall({ enforceAppCheck: true }, async (request) => {
  const driverUid = requireDriver(request);
  await assertActiveDriver(driverUid);
  const { latitude, longitude, accuracy, speedKmh = null, heading = null, locationTimestampMs } = request.data || {};
  if (![latitude, longitude, accuracy].every(Number.isFinite)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
    || accuracy < 0 || accuracy > 10000
    || (speedKmh !== null && (!Number.isFinite(speedKmh) || speedKmh < 0 || speedKmh > 300))
    || (heading !== null && (!Number.isFinite(heading) || heading < 0 || heading >= 360))
    || !validLocationTimestamp(locationTimestampMs)) {
    throw new HttpsError('invalid-argument', 'GPS coordinates, timestamp, or sensor values are invalid or stale.');
  }
  const now = FieldValue.serverTimestamp();
  const locationTime = Timestamp.fromMillis(locationTimestampMs);
  const gpsRef = db.doc(`gpsLocations/${driverUid}`);
  const trackingRef = db.doc(`driverTrackingState/${driverUid}`);
  const driver = await assertActiveDriver(driverUid);
  const vehicleSnap = await db.collection('vehicles')
    .where('assignedDriverUid', '==', driverUid).limit(1).get();
  const vehicle = vehicleSnap.empty ? null : vehicleSnap.docs[0];
  const isMoving = speedKmh !== null && speedKmh >= 8 && accuracy <= 100;
  let tripStarted = false;
  let ignoredOutOfOrder = false;
  await db.runTransaction(async tx => {
    const [gpsSnap, stateSnap, activeTripsSnap] = await Promise.all([
      tx.get(gpsRef),
      tx.get(trackingRef),
      tx.get(db.collection('trips').where('driverUid', '==', driverUid).where('status', '==', 'active').limit(1))
    ]);
    if (gpsSnap.exists) {
      const previousTimestamp = gpsSnap.data().locationTimestamp;
      const previousMs = previousTimestamp?.toMillis
        ? previousTimestamp.toMillis()
        : previousTimestamp?.toDate
          ? previousTimestamp.toDate().getTime()
          : Number(previousTimestamp);
      if (Number.isFinite(previousMs) && locationTime.toMillis() <= previousMs) {
        ignoredOutOfOrder = true;
        return;
      }
    }
    const state = stateSnap.exists ? stateSnap.data() : {};
    const movement = evaluateMovement(state, speedKmh, accuracy, locationTimestampMs);
    const movingSamples = movement.movingSamples;
    let activeTripId = state.activeTripId || null;
    let tripRef = activeTripId ? db.doc(`trips/${activeTripId}`) : null;
    let tripSnap = tripRef ? await tx.get(tripRef) : null;
    if (tripSnap && (!tripSnap.exists || tripSnap.data().status !== 'active')) {
      activeTripId = null;
      tripRef = null;
      tripSnap = null;
    }
    // Recover the active trip from history if tracking state was lost or reset.
    if (!activeTripId && !activeTripsSnap.empty) {
      tripSnap = activeTripsSnap.docs[0];
      tripRef = tripSnap.ref;
      activeTripId = tripSnap.id;
    }
    if (!activeTripId && movement.shouldStartTrip) {
      tripRef = db.collection('trips').doc();
      activeTripId = tripRef.id;
      tripStarted = true;
      tx.set(tripRef, {
        driverUid,
        driverName: driver.displayName || driver.email || 'Driver',
        vehicleId: vehicle ? vehicle.id : null,
        vehicleRegistration: vehicle ? (vehicle.data().registrationNumber || null) : null,
        status: 'active',
        startLatitude: latitude,
        startLongitude: longitude,
        startedAt: FieldValue.serverTimestamp(),
        startSource: 'automatic_gps_movement',
        lastLatitude: latitude,
        lastLongitude: longitude,
        lastSpeedKmh: speedKmh,
        lastMovementAt: FieldValue.serverTimestamp()
      });
    } else if (activeTripId && tripRef && tripSnap && tripSnap.exists) {
      tx.update(tripRef, {
        lastLatitude: latitude,
        lastLongitude: longitude,
        lastSpeedKmh: speedKmh,
        lastMovementAt: isMoving ? FieldValue.serverTimestamp() : tripSnap.data().lastMovementAt || null
      });
    }
    tx.set(trackingRef, {
      driverUid,
      activeTripId,
      movingSamples,
      movingSinceMs: movement.movingSinceMs,
      lastMovingSampleAtMs: movement.lastMovingSampleAtMs,
      lastSpeedKmh: speedKmh,
      lastGpsAt: FieldValue.serverTimestamp(),
      stoppedSince: isMoving ? null : (state.stoppedSince || FieldValue.serverTimestamp()),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(gpsRef, {
      driverUid, latitude, longitude, accuracy, speedKmh, heading,
      source: 'driver_app', receivedAt: now, locationTimestamp: locationTime, state: 'live',
      vehicleId: vehicle ? vehicle.id : null,
      vehicleRegistration: vehicle ? (vehicle.data().registrationNumber || null) : null
    }, { merge: true });
  });
  if (ignoredOutOfOrder) {
    return { ok: true, ignored: true, reason: 'out_of_order', tripStarted: false };
  }
  return { ok: true, ignored: false, tripStarted, receivedAt: new Date().toISOString() };
});
