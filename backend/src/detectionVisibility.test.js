import assert from "node:assert/strict";
import test from "node:test";
import { canViewDetection } from "./detectionVisibility.js";

test("customers receive detections only when an owned vehicle ID is present", () => {
  const scope = {
    role: "CUSTOMER",
    vehicleIds: new Set(["vehicle-1"]),
  };

  assert.equal(canViewDetection(scope, { vehicle_id: "vehicle-1" }), true);
  assert.equal(canViewDetection(scope, { vehicle_id: "vehicle-2", plate_number: "KA01AB1234" }), false);
  assert.equal(canViewDetection(scope, { plate_number: "AP09NX2048" }), false);
});

test("only admins and service clients can receive unscoped detections", () => {
  const event = { vehicle_id: "vehicle-2" };
  assert.equal(canViewDetection({ role: "ADMIN", vehicleIds: new Set() }, event), true);
  assert.equal(canViewDetection({ role: "SERVICE", vehicleIds: new Set() }, event), true);
  assert.equal(canViewDetection({ role: "OTHER", vehicleIds: new Set() }, event), false);
});
