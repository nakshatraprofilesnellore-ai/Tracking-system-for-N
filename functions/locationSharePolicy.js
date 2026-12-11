function fail(HttpsError, code, message) {
  throw new HttpsError(code, message);
}

function requireOwnerUid(auth, HttpsError) {
  if (!auth || !auth.uid || auth.token?.owner !== true) {
    fail(HttpsError, 'permission-denied', 'Only the authorised Owner can perform this action.');
  }
  return auth.uid;
}

function requireActiveDriverProfile(profile, HttpsError) {
  if (!profile || profile.status !== 'active') {
    fail(HttpsError, 'failed-precondition', 'The driver account is not active.');
  }
  return profile;
}

function requireValidShareRequestId(requestId, HttpsError) {
  if (typeof requestId !== 'string' || !requestId.trim() || requestId.length > 200) {
    fail(HttpsError, 'invalid-argument', 'A valid requestId is required.');
  }
  return requestId.trim();
}

function validateLocationShareRequest({ requesterUid, recipientUid, shareType, durationMinutes }, HttpsError) {
  if (typeof requesterUid !== 'string' || !requesterUid.trim()
    || typeof recipientUid !== 'string' || !recipientUid.trim()
    || requesterUid === recipientUid) {
    fail(HttpsError, 'invalid-argument', 'Choose two different valid Driver accounts.');
  }
  if (!['current', 'live'].includes(shareType)) {
    fail(HttpsError, 'invalid-argument', 'Choose current or live location sharing.');
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    fail(HttpsError, 'invalid-argument', 'Duration must be between 1 and 1440 minutes.');
  }
  return true;
}

function requirePendingShareRequest(requestData, HttpsError) {
  if (!requestData) fail(HttpsError, 'not-found', 'Share request not found.');
  if (requestData.status !== 'pending') {
    fail(HttpsError, 'failed-precondition', 'This request has already been decided.');
  }
  return requestData;
}

function requireRevocableShareGrant(grantData, HttpsError) {
  if (!grantData || grantData.status !== 'approved') {
    fail(HttpsError, 'not-found', 'No active approved share grant exists.');
  }
  if (typeof grantData.driverUid !== 'string' || typeof grantData.recipientUid !== 'string'
    || !grantData.driverUid || !grantData.recipientUid
    || grantData.driverUid === grantData.recipientUid) {
    fail(HttpsError, 'failed-precondition', 'The share grant has invalid Driver identities.');
  }
  return grantData;
}

module.exports = {
  requireOwnerUid,
  requireActiveDriverProfile,
  requireValidShareRequestId,
  validateLocationShareRequest,
  requirePendingShareRequest,
  requireRevocableShareGrant
};
