const test = require('node:test');
const assert = require('node:assert/strict');
const { sendPushBestEffort } = require('./notificationDelivery');

const quietLogger = { warn() {} };

test('does not attempt push delivery when there are no registered tokens', async () => {
  let called = false;
  const result = await sendPushBestEffort({
    tokens: [], send: async () => { called = true; }, logger: quietLogger
  });
  assert.deepEqual(result, { attempted: 0, sent: 0, failed: 0 });
  assert.equal(called, false);
});

test('FCM transport failure is contained and reported as best-effort failure', async () => {
  const result = await sendPushBestEffort({
    tokens: ['valid-token-value-123456789'],
    send: async () => { throw Object.assign(new Error('FCM unavailable'), { code: 'messaging/unavailable' }); },
    logger: quietLogger
  });
  assert.equal(result.attempted, 1);
  assert.equal(result.sent, 0);
  assert.equal(result.failed, 1);
  assert.equal(result.error, 'messaging/unavailable');
});

test('individual push failures do not prevent successful deliveries or invalid-token cleanup', async () => {
  const tokens = ['valid-token-value-123456789', 'invalid-token-value-123456789'];
  let removed = [];
  const result = await sendPushBestEffort({
    tokens,
    send: async () => ({
      responses: [
        { success: true },
        { success: false, error: { code: 'messaging/registration-token-not-registered' } }
      ]
    }),
    removeInvalidTokens: async values => { removed = values; },
    logger: quietLogger
  });
  assert.deepEqual(result, { attempted: 2, sent: 1, failed: 1 });
  assert.deepEqual(removed, ['invalid-token-value-123456789']);
});

test('invalid-token cleanup failure cannot undo notification persistence or fail the caller', async () => {
  const result = await sendPushBestEffort({
    tokens: ['invalid-token-value-123456789'],
    send: async () => ({
      responses: [{ success: false, error: { code: 'messaging/invalid-registration-token' } }]
    }),
    removeInvalidTokens: async () => { throw new Error('Firestore cleanup unavailable'); },
    logger: quietLogger
  });
  assert.deepEqual(result, { attempted: 1, sent: 0, failed: 1 });
});
