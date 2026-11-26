import assert from "node:assert/strict";
import test from "node:test";
import { classifyCustomerAuthCreationError, normalizeCustomerAuthEmail } from "./customerAuth.js";

test("customer account emails are trimmed and normalized", () => {
  assert.equal(normalizeCustomerAuthEmail("  Customer@Example.com "), "customer@example.com");
});

test("duplicate customer email cannot be reported as a successful new registration", () => {
  assert.deepEqual(classifyCustomerAuthCreationError({ message: "User already registered" }), {
    status: 409,
    message: "An account already exists for this email. Select the existing customer to add another vehicle; the existing password will remain unchanged.",
  });
});

test("other customer account creation errors remain explicit", () => {
  assert.deepEqual(classifyCustomerAuthCreationError({ message: "Password is too weak" }), {
    status: 400,
    message: "Password is too weak",
  });
  assert.equal(classifyCustomerAuthCreationError(null), null);
});
