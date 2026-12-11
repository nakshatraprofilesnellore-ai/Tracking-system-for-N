const test = require('node:test');
const assert = require('node:assert/strict');
class HttpsError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const {
  requireOwnerUid,
  requireActiveDriverProfile,
  requireValidShareRequestId,
  validateLocationShareRequest,
  requirePendingShareRequest,
  requireRevocableShareGrant
} = require('./locationSharePolicy');

function expectCode(fn, code) {
  assert.throws(fn, error => error instanceof HttpsError && error.code === code);
}

test('only the Owner custom claim authorises approval and other Owner callables', () => {
  assert.equal(requireOwnerUid({ uid: 'owner-1', token: { owner: true } }, HttpsError), 'owner-1');
  expectCode(() => requireOwnerUid(null, HttpsError), 'permission-denied');
  expectCode(() => requireOwnerUid({ uid: 'driver-1', token: { role: 'driver' } }, HttpsError), 'permission-denied');
  expectCode(() => requireOwnerUid({ uid: 'user-1', token: { owner: 'true' } }, HttpsError), 'permission-denied');
  expectCode(() => requireOwnerUid({ uid: 'user-1', token: { owner: false } }, HttpsError), 'permission-denied');
});

test('only active Driver profiles pass the shared callable precondition', () => {
  const profile = { uid: 'driver-1', status: 'active' };
  assert.equal(requireActiveDriverProfile(profile, HttpsError), profile);
  expectCode(() => requireActiveDriverProfile(null, HttpsError), 'failed-precondition');
  expectCode(() => requireActiveDriverProfile({ status: 'pending' }, HttpsError), 'failed-precondition');
  expectCode(() => requireActiveDriverProfile({ status: 'disabled' }, HttpsError), 'failed-precondition');
});

test('location-share request validation accepts current and live with bounded duration', () => {
  assert.equal(validateLocationShareRequest({
    requesterUid: 'driver-a', recipientUid: 'driver-b', shareType: 'current', durationMinutes: 1
  }, HttpsError), true);
  assert.equal(validateLocationShareRequest({
    requesterUid: 'driver-a', recipientUid: 'driver-b', shareType: 'live', durationMinutes: 1440
  }, HttpsError), true);
});

test('location-share request validation rejects self-share, invalid type, identities and duration', () => {
  const base = { requesterUid: 'driver-a', recipientUid: 'driver-b', shareType: 'live', durationMinutes: 60 };
  for (const patch of [
    { requesterUid: 'driver-b' },
    { requesterUid: '' },
    { recipientUid: '' },
    { recipientUid: null },
    { shareType: 'continuous' },
    { durationMinutes: 0 },
    { durationMinutes: 1441 },
    { durationMinutes: 1.5 },
    { durationMinutes: '60' }
  ]) {
    expectCode(() => validateLocationShareRequest({ ...base, ...patch }, HttpsError), 'invalid-argument');
  }
});

test('only valid request IDs and pending requests can be decided', () => {
  assert.equal(requireValidShareRequestId('req-123', HttpsError), 'req-123');
  expectCode(() => requireValidShareRequestId('', HttpsError), 'invalid-argument');
  expectCode(() => requireValidShareRequestId('x'.repeat(201), HttpsError), 'invalid-argument');
  const pending = { status: 'pending', requesterUid: 'driver-a', recipientUid: 'driver-b' };
  assert.equal(requirePendingShareRequest(pending, HttpsError), pending);
  expectCode(() => requirePendingShareRequest(null, HttpsError), 'not-found');
  expectCode(() => requirePendingShareRequest({ status: 'approved' }, HttpsError), 'failed-precondition');
  expectCode(() => requirePendingShareRequest({ status: 'rejected' }, HttpsError), 'failed-precondition');
});

test('revocation only accepts an existing approved grant with two distinct Driver identities', () => {
  const grant = { status: 'approved', driverUid: 'driver-a', recipientUid: 'driver-b' };
  assert.equal(requireRevocableShareGrant(grant, HttpsError), grant);
  expectCode(() => requireRevocableShareGrant(null, HttpsError), 'not-found');
  expectCode(() => requireRevocableShareGrant({ ...grant, status: 'revoked' }, HttpsError), 'not-found');
  expectCode(() => requireRevocableShareGrant({ ...grant, recipientUid: 'driver-a' }, HttpsError), 'failed-precondition');
  expectCode(() => requireRevocableShareGrant({ ...grant, driverUid: '' }, HttpsError), 'failed-precondition');
});
