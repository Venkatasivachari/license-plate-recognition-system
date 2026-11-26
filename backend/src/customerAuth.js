export function normalizeCustomerAuthEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function classifyCustomerAuthCreationError(error) {
  if (!error) return null;
  const message = String(error.message || "Customer account could not be created.");
  if (/already|exists/i.test(message)) {
    return {
      status: 409,
      message: "An account already exists for this email. Select the existing customer to add another vehicle; the existing password will remain unchanged.",
    };
  }
  return { status: 400, message };
}
