import assert from "node:assert/strict";
import test from "node:test";
import { evaluateAccessSync } from "./localStorageService.js";

test("an empty plate is unknown and is not reported as unregistered", () => {
  const result = evaluateAccessSync("");

  assert.equal(result.status, "UNKNOWN");
  assert.equal(result.decision, "UNKNOWN");
  assert.match(result.reason, /No readable plate/);
});
