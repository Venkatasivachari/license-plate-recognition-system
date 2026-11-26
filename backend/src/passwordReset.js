import { createHash, randomBytes } from "node:crypto";

const normalizeName = (value) => String(value || "").trim().toLowerCase();
const normalizePlate = (value) => String(value || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();

export function createPasswordResetToken() {
  return randomBytes(32).toString("hex");
}

export function hashPasswordResetToken(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) return null;
  return createHash("sha256").update(token).digest("hex");
}

export function resolvePasswordResetCustomerId(vehicle, ownerName, customerMatches = [], profileMatches = []) {
  const normalizedOwnerName = normalizeName(ownerName);
  if (!vehicle || !normalizedOwnerName || normalizeName(vehicle.owner_name) !== normalizedOwnerName) return null;
  if (vehicle.customer_id) return vehicle.customer_id;

  for (const candidates of [customerMatches, profileMatches]) {
    const ids = [...new Set(candidates
      .filter((candidate) => candidate.id && normalizeName(candidate.display_name) === normalizedOwnerName)
      .map((candidate) => candidate.id))];
    if (ids.length === 1) return ids[0];
  }
  return null;
}

export function matchesPasswordResetAccount(request, vehicle, customerMatches = [], profileMatches = []) {
  if (!request || !vehicle || normalizePlate(request.plate_number) !== normalizePlate(vehicle.normalized_plate || vehicle.plate_number)) {
    return false;
  }
  return resolvePasswordResetCustomerId(vehicle, request.owner_name, customerMatches, profileMatches) === request.customer_id;
}

export function validateNewPasswordConfirmation(password, confirmPassword) {
  if (typeof password !== "string" || !password) return "A new password is required";
  if (password !== confirmPassword) return "New password and confirmation must match";
  return null;
}

export function validatePasswordResetApproval(request) {
  if (!request?.request_token_hash) {
    return "This request predates in-app recovery. Ask the customer to submit a new request before approving.";
  }
  return null;
}

export function validatePasswordResetResolution(action, adminResponse = "") {
  if (!["APPROVED", "REJECTED"].includes(action)) return "action must be APPROVED or REJECTED";
  if (action === "REJECTED" && !String(adminResponse || "").trim()) return "A rejection reason is required";
  if (String(adminResponse || "").trim().length > 1000) return "The rejection reason must be 1,000 characters or fewer";
  return null;
}
