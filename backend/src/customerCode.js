import { createHash } from "node:crypto";

export function customerRegistryIdentityKey({ authUserId, email, phone, displayName, plateNumber } = {}) {
  if (authUserId) return `auth:${authUserId}`;
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (normalizedEmail) {
    return `email:${createHash("sha256").update(`email|${normalizedEmail}`).digest("hex")}`;
  }
  const normalizedName = String(displayName || "").trim().toLowerCase();
  const normalizedPhone = String(phone || "").replace(/\D/g, "");
  if (normalizedName && normalizedPhone) {
    return `contact:${createHash("sha256").update(`contact|${normalizedName}|${normalizedPhone}`).digest("hex")}`;
  }
  const normalizedPlate = String(plateNumber || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (normalizedPlate) return `vehicle:${normalizedPlate}`;
  throw new Error("A customer identity or vehicle plate is required for registry mapping.");
}

export function isCustomerCodeUniqueViolation(error) {
  return error?.code === "23505" && /customer_code/i.test(String(error.message || ""));
}

export function mapVehicleCustomerFields(vehicle, customer) {
  return {
    ...vehicle,
    plateNumber: vehicle.plate_number,
    vehicleType: vehicle.vehicle_type,
    ownerName: vehicle.owner_name,
    houseNo: vehicle.house_no || customer?.house_no || null,
    customerCode: customer?.customer_code || vehicle.customer_code || null,
    registryCustomerId: vehicle.registry_customer_id || vehicle.registryCustomerId || null,
    vehicleCode: vehicle.vehicle_code || vehicle.vehicleCode || null,
  };
}
