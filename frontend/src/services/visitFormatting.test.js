import assert from "node:assert/strict";
import test from "node:test";
import { formatVisitDuration, formatVisitTimestamp } from "./visitFormatting.js";

test("open visits show an increasing elapsed duration instead of zero", () => {
  assert.equal(formatVisitDuration("2026-11-23T10:00:00.000Z", null, null, Date.parse("2026-11-23T10:01:05.000Z")), "1 min 5 sec");
  assert.equal(formatVisitDuration("2026-11-23T10:00:00.000Z", null, null, Date.parse("2026-11-23T10:00:45.000Z")), "45 sec");
});

test("closed visit duration uses entry and exit timestamps and never goes negative", () => {
  assert.equal(formatVisitDuration("2026-11-23T10:00:00.000Z", "2026-11-23T10:02:03.000Z", 0), "2 min 3 sec");
  assert.equal(formatVisitDuration("2026-11-23T10:02:00.000Z", "2026-11-23T10:00:00.000Z", 0), "0 sec");
});

test("visit timestamps show a date and AM/PM time; missing exits are a dash", () => {
  assert.match(formatVisitTimestamp("2026-11-23T10:00:00.000Z"), /\d{4}.*\b(?:AM|PM)\b/);
  assert.equal(formatVisitTimestamp(null), "-");
  assert.equal(formatVisitTimestamp("invalid"), "-");
});
