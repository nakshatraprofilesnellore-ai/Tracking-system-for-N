const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-nakshatra-location-rules';
process.env.GOOGLE_CLOUD_PROJECT = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('FIRESTORE_EMULATOR_HOST is required; run this suite through the Firestore Emulator.');
}

const { createRequire } = require('node:module');
const requireFunctions = createRequire(require.resolve('../functions/package.json'));
const functions = require('../functions/index');
const { getFirestore, Timestamp } = requireFunctions('firebase-admin/firestore');
const { getApps, getApp } = requireFunctions('firebase-admin/app');
const db = getFirestore();

const ownerAuth = { uid: 'owner-1', token: { owner: true } };
const driverAuth = uid => ({ uid, token: { role: 'driver' } });

async function clearCollection(name) {
  const snap = await db.collection(name).get();
  if (snap.empty) return;
  const batch = db.batch();
  snap.docs.forEach(doc => batch.delete(doc.ref));
  await batch.commit();
}

async function reset() {
  for (const name of [
    'drivers', 'ownerSettings', 'locationShareRequests',
    'locationShareGrants', 'gpsLocations', 'driverTrackingState', 'trips', 'vehicles', 'userNotifications', 'auditLogs', 'deviceTokens'
  ]) await clearCollection(name);
}

async function seedDrivers() {
  await db.doc('drivers/driver-a').set({ uid: 'driver-a', status: 'active', displayName: 'Driver A' });
  await db.doc('drivers/driver-b').set({ uid: 'driver-b', status: 'active', displayName: 'Driver B' });
  await db.doc('ownerSettings/main').set({ ownerUid: 'owner-1' });
}

async function call(fn, data, auth) {
  return fn.run({ data, auth });
}

async function expectCallableCode(promise, code) {
  await assert.rejects(promise, error => error && error.code === code);
}

test.beforeEach(reset);
test.after(async () => {
  await reset();
  const app = getApps().find(item => item.name === '[DEFAULT]') || getApp();
  await app.delete();
});

test('Driver request creates a pending request and notifies only the configured Owner', async () => {
  await seedDrivers();
  const result = await call(functions.submitLocationShareRequest, {
    recipientUid: 'driver-b', shareType: 'live', durationMinutes: 45
  }, driverAuth('driver-a'));

  assert.equal(result.status, 'pending');
  const request = await db.doc(`locationShareRequests/${result.requestId}`).get();
  assert.equal(request.data().requesterUid, 'driver-a');
  assert.equal(request.data().recipientUid, 'driver-b');
  assert.equal(request.data().status, 'pending');

  const notices = await db.collection('userNotifications').get();
  assert.equal(notices.size, 1);
  assert.equal(notices.docs[0].data().userUid, 'owner-1');
  assert.equal(notices.docs[0].data().type, 'location_share_requested');
  const audit = await db.collection('auditLogs').where('action', '==', 'location_share_requested').get();
  assert.equal(audit.size, 1);
});

test('non-Owner cannot approve a request and no grant or notification is created', async () => {
  await seedDrivers();
  await db.doc('locationShareRequests/request-1').set({
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', durationMinutes: 60, status: 'pending'
  });

  await expectCallableCode(
    call(functions.approveLocationShare, { requestId: 'request-1' }, driverAuth('driver-a')),
    'permission-denied'
  );
  assert.equal((await db.doc('locationShareRequests/request-1').get()).data().status, 'pending');
  assert.equal((await db.collection('locationShareGrants').get()).size, 0);
  assert.equal((await db.collection('userNotifications').get()).size, 0);
});

test('Owner approval atomically creates a live grant and notifies only the two involved Drivers', async () => {
  await seedDrivers();
  await db.doc('locationShareRequests/request-1').set({
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', durationMinutes: 60, status: 'pending'
  });

  const result = await call(functions.approveLocationShare, { requestId: 'request-1' }, ownerAuth);
  assert.equal(result.ok, true);
  assert.ok(Number.isFinite(Date.parse(result.expiresAt)));

  const request = (await db.doc('locationShareRequests/request-1').get()).data();
  assert.equal(request.status, 'approved');
  assert.equal(request.decidedBy, 'owner-1');

  const grant = (await db.doc('locationShareGrants/driver-a_driver-b').get()).data();
  assert.equal(grant.status, 'approved');
  assert.equal(grant.shareType, 'live');
  assert.equal(grant.approvedBy, 'owner-1');
  assert.equal(grant.requestId, 'request-1');

  const notices = await db.collection('userNotifications').get();
  assert.deepEqual(notices.docs.map(doc => doc.data().userUid).sort(), ['driver-a', 'driver-b']);
  assert.ok(notices.docs.every(doc => doc.data().type === 'location_share_approved'));
  const audit = await db.collection('auditLogs').where('action', '==', 'location_share_approved').get();
  assert.equal(audit.size, 1);
});

test('Owner approval refuses a disabled Driver and leaves the request pending', async () => {
  await seedDrivers();
  await db.doc('drivers/driver-b').update({ status: 'disabled' });
  await db.doc('locationShareRequests/request-disabled').set({
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', durationMinutes: 60, status: 'pending'
  });

  await expectCallableCode(
    call(functions.approveLocationShare, { requestId: 'request-disabled' }, ownerAuth),
    'failed-precondition'
  );
  assert.equal((await db.doc('locationShareRequests/request-disabled').get()).data().status, 'pending');
  assert.equal((await db.collection('locationShareGrants').get()).size, 0);
  assert.equal((await db.collection('userNotifications').get()).size, 0);
});

test('current-location approval stores a fresh snapshot, not an ongoing live grant', async () => {
  await seedDrivers();
  await db.doc('gpsLocations/driver-a').set({
    driverUid: 'driver-a', latitude: 14.4426, longitude: 79.9865,
    accuracy: 15, locationTimestamp: Timestamp.fromMillis(Date.now())
  });
  await db.doc('locationShareRequests/current-1').set({
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'current', durationMinutes: 10, status: 'pending'
  });

  await call(functions.approveLocationShare, { requestId: 'current-1' }, ownerAuth);
  const grant = (await db.doc('locationShareGrants/driver-a_driver-b').get()).data();
  assert.equal(grant.shareType, 'current');
  assert.equal(grant.locationSnapshot.latitude, 14.4426);
  assert.equal(grant.locationSnapshot.longitude, 79.9865);
});

test('Owner rejection records decision and notifies only the two involved Drivers', async () => {
  await seedDrivers();
  await db.doc('locationShareRequests/reject-1').set({
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', durationMinutes: 60, status: 'pending'
  });

  const result = await call(functions.rejectLocationShare, {
    requestId: 'reject-1', reason: 'Not approved for this delivery'
  }, ownerAuth);
  assert.equal(result.ok, true);
  const request = (await db.doc('locationShareRequests/reject-1').get()).data();
  assert.equal(request.status, 'rejected');
  assert.equal(request.decidedBy, 'owner-1');
  assert.equal(request.rejectionReason, 'Not approved for this delivery');

  const notices = await db.collection('userNotifications').get();
  assert.deepEqual(notices.docs.map(doc => doc.data().userUid).sort(), ['driver-a', 'driver-b']);
  assert.ok(notices.docs.every(doc => doc.data().type === 'location_share_rejected'));
  assert.equal((await db.collection('locationShareGrants').get()).size, 0);
});

test('Owner revocation marks an approved grant revoked and notifies both involved Drivers', async () => {
  await seedDrivers();
  await db.doc('locationShareGrants/driver-a_driver-b').set({
    driverUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', status: 'approved',
    expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000)
  });

  const result = await call(functions.revokeLocationShare, {
    driverUid: 'driver-a', recipientUid: 'driver-b', reason: 'Trip ended'
  }, ownerAuth);
  assert.equal(result.ok, true);
  const grant = (await db.doc('locationShareGrants/driver-a_driver-b').get()).data();
  assert.equal(grant.status, 'revoked');
  assert.equal(grant.revokedBy, 'owner-1');
  assert.equal(grant.revokeReason, 'Trip ended');

  const notices = await db.collection('userNotifications').get();
  assert.deepEqual(notices.docs.map(doc => doc.data().userUid).sort(), ['driver-a', 'driver-b']);
  assert.ok(notices.docs.every(doc => doc.data().type === 'location_share_revoked'));
});

test('a request or grant cannot be decided twice', async () => {
  await seedDrivers();
  await db.doc('locationShareRequests/once-1').set({
    requesterUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', durationMinutes: 60, status: 'pending'
  });
  await call(functions.rejectLocationShare, { requestId: 'once-1' }, ownerAuth);
  await expectCallableCode(
    call(functions.approveLocationShare, { requestId: 'once-1' }, ownerAuth),
    'failed-precondition'
  );
  assert.equal((await db.collection('userNotifications').get()).size, 2);

  await db.doc('locationShareGrants/driver-a_driver-b').set({
    driverUid: 'driver-a', recipientUid: 'driver-b',
    shareType: 'live', status: 'approved'
  });
  await call(functions.revokeLocationShare, { driverUid: 'driver-a', recipientUid: 'driver-b' }, ownerAuth);
  await expectCallableCode(
    call(functions.revokeLocationShare, { driverUid: 'driver-a', recipientUid: 'driver-b' }, ownerAuth),
    'not-found'
  );
});


test('active Driver GPS submission stores a validated location and tracking state', async () => {
  await seedDrivers();
  const timestamp = Date.now() - 5_000;
  const result = await call(functions.submitDriverGps, {
    latitude: 14.4426, longitude: 79.9865, accuracy: 12,
    speedKmh: 0, heading: 90, locationTimestampMs: timestamp
  }, driverAuth('driver-a'));

  assert.equal(result.ok, true);
  assert.equal(result.tripStarted, false);
  const gps = (await db.doc('gpsLocations/driver-a').get()).data();
  assert.equal(gps.latitude, 14.4426);
  assert.equal(gps.longitude, 79.9865);
  assert.equal(gps.accuracy, 12);
  assert.equal(gps.state, 'live');
  assert.equal(gps.source, 'driver_app');
  const state = (await db.doc('driverTrackingState/driver-a').get()).data();
  assert.equal(state.driverUid, 'driver-a');
  assert.equal(state.activeTripId, null);
});

test('disabled Driver cannot submit GPS and invalid coordinates are rejected', async () => {
  await seedDrivers();
  await db.doc('drivers/driver-a').update({ status: 'disabled' });
  await expectCallableCode(call(functions.submitDriverGps, {
    latitude: 14.4, longitude: 79.9, accuracy: 10,
    speedKmh: 0, locationTimestampMs: Date.now()
  }, driverAuth('driver-a')), 'failed-precondition');
  await db.doc('drivers/driver-a').update({ status: 'active' });
  await expectCallableCode(call(functions.submitDriverGps, {
    latitude: 91, longitude: 79.9, accuracy: 10,
    speedKmh: 0, locationTimestampMs: Date.now()
  }, driverAuth('driver-a')), 'invalid-argument');
  assert.equal((await db.doc('gpsLocations/driver-a').get()).exists, false);
});

test('older or duplicate GPS fixes are ignored without overwriting location or trip evidence', async () => {
  await seedDrivers();
  const newer = Date.now() - 10_000;
  await call(functions.submitDriverGps, {
    latitude: 14.4430, longitude: 79.9870, accuracy: 8,
    speedKmh: 18, heading: 90, locationTimestampMs: newer
  }, driverAuth('driver-a'));
  const beforeState = (await db.doc('driverTrackingState/driver-a').get()).data();

  const olderResult = await call(functions.submitDriverGps, {
    latitude: 14.4000, longitude: 79.9000, accuracy: 5,
    speedKmh: 25, heading: 180, locationTimestampMs: newer - 1_000
  }, driverAuth('driver-a'));
  const duplicateResult = await call(functions.submitDriverGps, {
    latitude: 14.4100, longitude: 79.9100, accuracy: 5,
    speedKmh: 25, heading: 180, locationTimestampMs: newer
  }, driverAuth('driver-a'));

  assert.equal(olderResult.ignored, true);
  assert.equal(olderResult.reason, 'out_of_order');
  assert.equal(duplicateResult.ignored, true);
  const gps = (await db.doc('gpsLocations/driver-a').get()).data();
  assert.equal(gps.latitude, 14.4430);
  assert.equal(gps.longitude, 79.9870);
  assert.equal(gps.locationTimestamp.toMillis(), newer);
  const afterState = (await db.doc('driverTrackingState/driver-a').get()).data();
  assert.equal(afterState.movingSamples, beforeState.movingSamples);
  assert.equal(afterState.lastMovingSampleAtMs, beforeState.lastMovingSampleAtMs);
  assert.equal((await db.collection('trips').get()).size, 0);
});

test('three sustained accurate moving GPS samples automatically create one active trip', async () => {
  await seedDrivers();
  const now = Date.now();
  const samples = [
    { latitude: 14.4426, longitude: 79.9865, accuracy: 12, speedKmh: 15, heading: 90, locationTimestampMs: now - 60_000 },
    { latitude: 14.4430, longitude: 79.9870, accuracy: 10, speedKmh: 18, heading: 90, locationTimestampMs: now - 30_000 },
    { latitude: 14.4435, longitude: 79.9875, accuracy: 9, speedKmh: 20, heading: 91, locationTimestampMs: now }
  ];
  let result;
  for (const sample of samples) {
    result = await call(functions.submitDriverGps, sample, driverAuth('driver-a'));
  }
  assert.equal(result.tripStarted, true);

  const trips = await db.collection('trips').where('driverUid', '==', 'driver-a').get();
  assert.equal(trips.size, 1);
  const trip = trips.docs[0].data();
  assert.equal(trip.status, 'active');
  assert.equal(trip.startSource, 'automatic_gps_movement');
  assert.equal(trip.startLatitude, 14.4435);
  assert.equal(trip.startLongitude, 79.9875);
  assert.ok(trip.vehicleId === null || typeof trip.vehicleId === 'string');
  const tracking = (await db.doc('driverTrackingState/driver-a').get()).data();
  assert.equal(tracking.activeTripId, trips.docs[0].id);
  assert.equal(tracking.movingSamples, 3);
});

test('concurrent GPS submissions cannot create duplicate active trips for one Driver', async () => {
  await seedDrivers();
  const now = Date.now() - 5_000;
  await db.doc('gpsLocations/driver-a').set({
    driverUid: 'driver-a', latitude: 14.4420, longitude: 79.9860,
    accuracy: 10, locationTimestamp: Timestamp.fromMillis(now - 30_000)
  });
  await db.doc('driverTrackingState/driver-a').set({
    driverUid: 'driver-a', activeTripId: null,
    movingSamples: 2, movingSinceMs: now - 60_000,
    lastMovingSampleAtMs: now - 30_000
  });
  const samples = [now, now + 30_000].map((timestamp, index) => ({
    latitude: 14.4430 + index * 0.0001,
    longitude: 79.9870 + index * 0.0001,
    accuracy: 10, speedKmh: 18, heading: 90,
    locationTimestampMs: timestamp
  }));
  await Promise.all(samples.map(sample =>
    call(functions.submitDriverGps, sample, driverAuth('driver-a'))
  ));
  const activeTrips = await db.collection('trips')
    .where('driverUid', '==', 'driver-a')
    .where('status', '==', 'active').get();
  assert.equal(activeTrips.size, 1);
  const state = (await db.doc('driverTrackingState/driver-a').get()).data();
  assert.equal(state.activeTripId, activeTrips.docs[0].id);
});

test('GPS tracking recovers an existing active trip when tracking state is missing', async () => {
  await seedDrivers();
  const tripRef = db.doc('trips/existing-active-trip');
  await tripRef.set({ driverUid: 'driver-a', status: 'active', lastLatitude: 14.4, lastLongitude: 79.9 });
  const now = Date.now();
  const result = await call(functions.submitDriverGps, {
    latitude: 14.4426, longitude: 79.9865, accuracy: 10,
    speedKmh: 18, heading: 90, locationTimestampMs: now
  }, driverAuth('driver-a'));
  assert.equal(result.tripStarted, false);
  const trips = await db.collection('trips').where('driverUid', '==', 'driver-a').where('status', '==', 'active').get();
  assert.equal(trips.size, 1);
  assert.equal((await tripRef.get()).data().lastLatitude, 14.4426);
  assert.equal((await db.doc('driverTrackingState/driver-a').get()).data().activeTripId, tripRef.id);
});

test('a GPS interruption resets start evidence but preserves the active trip without creating a duplicate', async () => {
  await seedDrivers();
  const tripRef = db.doc('trips/trip-survives-gap');
  await tripRef.set({ driverUid: 'driver-a', status: 'active' });
  await db.doc('driverTrackingState/driver-a').set({
    driverUid: 'driver-a', activeTripId: tripRef.id,
    movingSamples: 2, movingSinceMs: Date.now() - 60_000,
    lastMovingSampleAtMs: Date.now() - 181_000
  });
  const now = Date.now() - 90_000;
  const gapResult = await call(functions.submitDriverGps, {
    latitude: 14.4430, longitude: 79.9870, accuracy: 10,
    speedKmh: 18, heading: 90, locationTimestampMs: now
  }, driverAuth('driver-a'));
  assert.equal(gapResult.tripStarted, false);
  assert.equal((await db.doc('driverTrackingState/driver-a').get()).data().movingSamples, 1);
  const samples = [now + 30_000, now + 60_000, now + 90_000];
  for (const timestamp of samples) {
    await call(functions.submitDriverGps, {
      latitude: 14.4430, longitude: 79.9870, accuracy: 10,
      speedKmh: 18, heading: 90, locationTimestampMs: timestamp
    }, driverAuth('driver-a'));
  }
  const activeTrips = await db.collection('trips').where('driverUid', '==', 'driver-a').where('status', '==', 'active').get();
  assert.equal(activeTrips.size, 1);
  assert.equal(activeTrips.docs[0].id, tripRef.id);
  assert.equal((await db.doc('driverTrackingState/driver-a').get()).data().activeTripId, tripRef.id);
});

test('Owner completes an active trip, clears matching tracking state and notifies its Driver', async () => {
  await seedDrivers();
  const tripRef = db.doc('trips/trip-complete-1');
  await tripRef.set({ driverUid: 'driver-a', status: 'active' });
  await db.doc('driverTrackingState/driver-a').set({
    driverUid: 'driver-a', activeTripId: 'trip-complete-1',
    movingSamples: 3, movingSinceMs: Date.now() - 60_000,
    lastMovingSampleAtMs: Date.now()
  });

  await db.doc('gpsLocations/driver-a').set({
    driverUid: 'driver-a', latitude: 14.4455, longitude: 79.9899,
    accuracy: 9, locationTimestamp: Timestamp.fromMillis(Date.now() - 2_000)
  });
  const result = await call(functions.completeTrip, {
    tripId: 'trip-complete-1', completionNote: 'Delivery completed'
  }, ownerAuth);
  assert.equal(result.ok, true);
  const trip = (await tripRef.get()).data();
  assert.equal(trip.status, 'completed');
  assert.equal(trip.completedBy, 'owner-1');
  assert.equal(trip.completionNote, 'Delivery completed');
  assert.ok(trip.completedAt);
  assert.ok(trip.endedAt);
  assert.equal(trip.endLatitude, 14.4455);
  assert.equal(trip.endLongitude, 79.9899);
  const tracking = (await db.doc('driverTrackingState/driver-a').get()).data();
  assert.equal(tracking.activeTripId, null);
  assert.equal(tracking.movingSamples, 0);
  const notices = await db.collection('userNotifications').get();
  assert.equal(notices.size, 1);
  assert.equal(notices.docs[0].data().userUid, 'driver-a');
  assert.equal(notices.docs[0].data().type, 'trip_completed');
});

test('a completed trip cannot be completed a second time', async () => {
  await seedDrivers();
  await db.doc('trips/trip-already-done').set({ driverUid: 'driver-a', status: 'completed' });
  await expectCallableCode(call(functions.completeTrip, {
    tripId: 'trip-already-done'
  }, ownerAuth), 'failed-precondition');
  assert.equal((await db.collection('userNotifications').get()).size, 0);
});
