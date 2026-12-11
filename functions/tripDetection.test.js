const test = require('node:test');
const assert = require('node:assert/strict');
const { validLocationTimestamp, validGpsSnapshot, evaluateMovement } = require('./tripDetection');

test('rejects stale and future GPS timestamps', () => {
  assert.equal(validLocationTimestamp(1_000, 121_001), false);
  assert.equal(validLocationTimestamp(200_000, 100_000), false);
  assert.equal(validLocationTimestamp(90_000, 100_000), true);
});

test('requires three accurate moving samples sustained for at least 45 seconds', () => {
  let state = {};
  state = evaluateMovement(state, 12, 8, 100_000);
  assert.equal(state.shouldStartTrip, false);
  state = evaluateMovement(state, 13, 8, 130_000);
  assert.equal(state.shouldStartTrip, false);
  state = evaluateMovement(state, 11, 8, 160_000);
  assert.equal(state.shouldStartTrip, true);
});

test('poor accuracy, slow speed, and gaps reset movement evidence', () => {
  let state = evaluateMovement({}, 12, 8, 100_000);
  state = evaluateMovement(state, 12, 180, 130_000);
  assert.equal(state.movingSamples, 0);
  state = evaluateMovement(state, 12, 8, 160_000);
  assert.equal(state.movingSamples, 1);
  state = evaluateMovement(state, 12, 8, 260_001);
  assert.equal(state.movingSamples, 1);
  state = evaluateMovement(state, 2, 8, 290_001);
  assert.equal(state.movingSamples, 0);
});

test('rapid duplicate samples do not count as separate evidence', () => {
  let state = evaluateMovement({}, 12, 8, 100_000);
  state = evaluateMovement(state, 12, 8, 105_000);
  assert.equal(state.movingSamples, 1);
});


test('current-location shares require a fresh, valid GPS snapshot', () => {
  const now = 200_000;
  const fresh = {
    latitude: 14.4426,
    longitude: 79.9865,
    accuracy: 12,
    locationTimestamp: 190_000
  };
  assert.equal(validGpsSnapshot(fresh, now), true);
  assert.equal(validGpsSnapshot({ ...fresh, locationTimestamp: 70_000 }, now), false);
  assert.equal(validGpsSnapshot({ ...fresh, latitude: 91 }, now), false);
  assert.equal(validGpsSnapshot({ ...fresh, longitude: '' }, now), false);
  assert.equal(validGpsSnapshot({ ...fresh, accuracy: -1 }, now), false);
  assert.equal(validGpsSnapshot({ ...fresh, locationTimestamp: undefined }, now), false);
});


test('movement evidence resets for invalid timestamps and negative accuracy', () => {
  const started = evaluateMovement({}, 12, 8, 100_000);
  const invalidTime = evaluateMovement(started, 12, 8, Number.NaN);
  assert.equal(invalidTime.movingSamples, 0);
  assert.equal(invalidTime.movingSinceMs, null);
  const invalidAccuracy = evaluateMovement(started, 12, -1, 130_000);
  assert.equal(invalidAccuracy.movingSamples, 0);
  assert.equal(invalidAccuracy.lastMovingSampleAtMs, null);
});

test('backwards GPS timestamps restart evidence instead of extending a trip', () => {
  const first = evaluateMovement({}, 12, 8, 160_000);
  const second = evaluateMovement(first, 12, 8, 190_000);
  const backwards = evaluateMovement(second, 12, 8, 180_000);
  assert.equal(backwards.movingSamples, 1);
  assert.equal(backwards.movingSinceMs, 180_000);
  assert.equal(backwards.shouldStartTrip, false);
});

test('samples exactly at the minimum interval and maximum gap are handled consistently', () => {
  const first = evaluateMovement({}, 12, 8, 100_000);
  const tooSoon = evaluateMovement(first, 12, 8, 119_999);
  assert.equal(tooSoon.movingSamples, 1);
  const atInterval = evaluateMovement(first, 12, 8, 120_000);
  assert.equal(atInterval.movingSamples, 2);
  const atMaximumGap = evaluateMovement(atInterval, 12, 8, 210_000);
  assert.equal(atMaximumGap.movingSamples, 3);
  assert.equal(atMaximumGap.shouldStartTrip, false);
  const beyondMaximumGap = evaluateMovement(atMaximumGap, 12, 8, 300_001);
  assert.equal(beyondMaximumGap.movingSamples, 1);
  assert.equal(beyondMaximumGap.shouldStartTrip, false);
});
