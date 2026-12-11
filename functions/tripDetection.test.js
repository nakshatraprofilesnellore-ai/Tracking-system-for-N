const test = require('node:test');
const assert = require('node:assert/strict');
const { validLocationTimestamp, evaluateMovement } = require('./tripDetection');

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
