const MIN_MOVING_SPEED_KMH = 8;
const MAX_GPS_ACCURACY_METERS = 100;
const MIN_SAMPLE_INTERVAL_MS = 20_000;
const MAX_SAMPLE_GAP_MS = 90_000;
const REQUIRED_MOVING_SAMPLES = 3;
const REQUIRED_MOVING_DURATION_MS = 45_000;

function validLocationTimestamp(timestampMs, nowMs = Date.now()) {
  return Number.isFinite(timestampMs)
    && timestampMs <= nowMs + 30_000
    && nowMs - timestampMs <= 120_000;
}

function evaluateMovement(state = {}, speedKmh, accuracyMeters, timestampMs) {
  const previous = {
    movingSamples: Number.isInteger(state.movingSamples) ? state.movingSamples : 0,
    movingSinceMs: Number.isFinite(state.movingSinceMs) ? state.movingSinceMs : null,
    lastMovingSampleAtMs: Number.isFinite(state.lastMovingSampleAtMs) ? state.lastMovingSampleAtMs : null
  };
  if (!Number.isFinite(timestampMs)
    || !Number.isFinite(speedKmh) || speedKmh < MIN_MOVING_SPEED_KMH
    || !Number.isFinite(accuracyMeters) || accuracyMeters < 0
    || accuracyMeters > MAX_GPS_ACCURACY_METERS) {
    return { movingSamples: 0, movingSinceMs: null, lastMovingSampleAtMs: null, shouldStartTrip: false };
  }
  if (previous.lastMovingSampleAtMs === null
    || timestampMs - previous.lastMovingSampleAtMs > MAX_SAMPLE_GAP_MS
    || timestampMs < previous.lastMovingSampleAtMs) {
    return {
      movingSamples: 1, movingSinceMs: timestampMs, lastMovingSampleAtMs: timestampMs,
      shouldStartTrip: false
    };
  }
  if (timestampMs - previous.lastMovingSampleAtMs < MIN_SAMPLE_INTERVAL_MS) {
    return { ...previous, shouldStartTrip: false };
  }
  const movingSamples = previous.movingSamples + 1;
  const movingSinceMs = previous.movingSinceMs ?? previous.lastMovingSampleAtMs;
  return {
    movingSamples,
    movingSinceMs,
    lastMovingSampleAtMs: timestampMs,
    shouldStartTrip: movingSamples >= REQUIRED_MOVING_SAMPLES
      && timestampMs - movingSinceMs >= REQUIRED_MOVING_DURATION_MS
  };
}

function validGpsSnapshot(point, nowMs = Date.now()) {
  return !!point
    && Number.isFinite(point.latitude) && point.latitude >= -90 && point.latitude <= 90
    && Number.isFinite(point.longitude) && point.longitude >= -180 && point.longitude <= 180
    && Number.isFinite(point.accuracy) && point.accuracy >= 0 && point.accuracy <= 10_000
    && validLocationTimestamp(point.locationTimestamp?.toMillis
      ? point.locationTimestamp.toMillis()
      : point.locationTimestamp?.toDate
        ? point.locationTimestamp.toDate().getTime()
        : point.locationTimestamp, nowMs);
}

module.exports = { validLocationTimestamp, validGpsSnapshot, evaluateMovement };
