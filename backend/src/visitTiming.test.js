import assert from "node:assert/strict";
import test from "node:test";
import { inferVisitExit, isVisitInactive } from "./visitTiming.js";

test("visit is considered inactive only after the configured no-sighting timeout", () => {
  const lastSeen = "2026-11-23T10:00:00.000Z";
  assert.equal(isVisitInactive(lastSeen, "2026-11-23T10:01:59.999Z", 120000), false);
  assert.equal(isVisitInactive(lastSeen, "2026-11-23T10:02:00.000Z", 120000), true);
});

test("inferred exit uses the inactivity threshold and calculates duration from entry", () => {
  assert.deepEqual(inferVisitExit(
    "2026-11-23T10:00:00.000Z",
    "2026-11-23T10:01:00.000Z",
    120000,
  ), {
    exitTime: "2026-11-23T10:03:00.000Z",
    durationMinutes: 3,
  });
});

test("inferred duration never becomes negative for inconsistent timestamps", () => {
  assert.deepEqual(inferVisitExit(
    "2026-11-23T10:03:00.000Z",
    "2026-11-23T10:00:00.000Z",
    120000,
  ), {
    exitTime: "2026-11-23T10:03:00.000Z",
    durationMinutes: 0,
  });
});

test("invalid timestamps and timeout values are rejected", () => {
  assert.throws(() => inferVisitExit("bad", "2026-11-23T10:00:00.000Z", 120000), /Entry time/);
  assert.throws(() => isVisitInactive("2026-11-23T10:00:00.000Z", "2026-11-23T10:01:00.000Z", -1), /timeout/);
  assert.throws(() => inferVisitExit("2026-11-23T10:00:00.000Z", "2026-11-23T10:00:00.000Z", 0), /positive number/);
});
