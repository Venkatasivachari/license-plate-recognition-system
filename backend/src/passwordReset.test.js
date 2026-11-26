import assert from "node:assert/strict";
import test from "node:test";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  matchesPasswordResetAccount,
  resolvePasswordResetCustomerId,
  validateNewPasswordConfirmation,
  validatePasswordResetApproval,
  validatePasswordResetResolution,
} from "./passwordReset.js";

test("linked vehicle customer is used when the registered owner matches", () => {
  assert.equal(resolvePasswordResetCustomerId(
    { customer_id: "customer-1", owner_name: "Demo Owner" },
    "  DEMO OWNER ",
  ), "customer-1");
});

test("legacy unlinked vehicles resolve a unique matching customer or profile", () => {
  const vehicle = { owner_name: "Demo Owner" };
  assert.equal(resolvePasswordResetCustomerId(vehicle, "Demo Owner", [{ id: "customer-1", display_name: "Demo Owner" }]), "customer-1");
  assert.equal(resolvePasswordResetCustomerId(vehicle, "Demo Owner", [], [{ id: "profile-1", display_name: "Demo Owner" }]), "profile-1");
});

test("reset requests fail closed when owner or account linkage is ambiguous", () => {
  const vehicle = { owner_name: "Demo Owner" };
  assert.equal(resolvePasswordResetCustomerId(vehicle, "Different Owner", [{ id: "customer-1", display_name: "Demo Owner" }]), null);
  assert.equal(resolvePasswordResetCustomerId(vehicle, "Demo Owner", [
    { id: "customer-1", display_name: "Demo Owner" },
    { id: "customer-2", display_name: "Demo Owner" },
  ]), null);
});

test("recovery tokens are random, fixed-length, and stored only as hashes", () => {
  const first = createPasswordResetToken();
  const second = createPasswordResetToken();
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
  assert.equal(hashPasswordResetToken(first), hashPasswordResetToken(first));
  assert.notEqual(hashPasswordResetToken(first), first);
  assert.equal(hashPasswordResetToken("not-a-token"), null);
});

test("admin approval requires the same normalized plate, registered owner, and linked account", () => {
  const request = { customer_id: "customer-1", plate_number: "AP12JA1234", owner_name: "Demo Owner" };
  assert.equal(matchesPasswordResetAccount(request, {
    customer_id: "customer-1",
    normalized_plate: "AP12JA1234",
    owner_name: "Demo Owner",
  }), true);
  assert.equal(matchesPasswordResetAccount(request, {
    customer_id: "customer-2",
    normalized_plate: "AP12JA1234",
    owner_name: "Demo Owner",
  }), false);
  assert.equal(matchesPasswordResetAccount(request, {
    customer_id: "customer-1",
    normalized_plate: "AP12JA1234",
    owner_name: "Different Owner",
  }), false);
});

test("password completion rejects missing or mismatched confirmation", () => {
  assert.equal(validateNewPasswordConfirmation("", ""), "A new password is required");
  assert.equal(validateNewPasswordConfirmation("new-secret", "different-secret"), "New password and confirmation must match");
  assert.equal(validateNewPasswordConfirmation("new-secret", "new-secret"), null);
});

test("legacy password-reset requests cannot be approved without an in-app token", () => {
  assert.equal(validatePasswordResetApproval({ request_token_hash: "token-hash" }), null);
  assert.match(validatePasswordResetApproval({ request_token_hash: null }), /submit a new request/);
  assert.match(validatePasswordResetApproval(null), /submit a new request/);
});

test("admin rejection requires a bounded reason", () => {
  assert.equal(validatePasswordResetResolution("REJECTED", " "), "A rejection reason is required");
  assert.equal(validatePasswordResetResolution("REJECTED", "Owner details do not match."), null);
  assert.equal(validatePasswordResetResolution("REJECTED", "x".repeat(1001)), "The rejection reason must be 1,000 characters or fewer");
  assert.equal(validatePasswordResetResolution("UNKNOWN", ""), "action must be APPROVED or REJECTED");
});
