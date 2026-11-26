function toTimestamp(value, label) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) throw new TypeError(`${label} must be a valid timestamp`);
  return timestamp;
}

function validateTimeout(timeoutMs) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("Visit close timeout must be a positive number");
  }
}

export function isVisitInactive(lastSeenAt, now, timeoutMs) {
  validateTimeout(timeoutMs);
  return toTimestamp(now, "Current time") - toTimestamp(lastSeenAt, "Last seen time") >= timeoutMs;
}

export function inferVisitExit(entryTime, lastSeenAt, timeoutMs) {
  validateTimeout(timeoutMs);
  const entryTimestamp = toTimestamp(entryTime, "Entry time");
  const lastSeenTimestamp = toTimestamp(lastSeenAt, "Last seen time");
  const exitTimestamp = Math.max(entryTimestamp, lastSeenTimestamp + timeoutMs);

  return {
    exitTime: new Date(exitTimestamp).toISOString(),
    durationMinutes: Math.max(0, Math.round((exitTimestamp - entryTimestamp) / 60000)),
  };
}
