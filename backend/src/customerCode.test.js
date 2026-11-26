import assert from "node:assert/strict";
import test from "node:test";
import { customerRegistryIdentityKey, isCustomerCodeUniqueViolation, mapVehicleCustomerFields } from "./customerCode.js";

test("only customer-code unique violations are eligible for a retry", () => {
  assert.equal(isCustomerCodeUniqueViolation({ code: "23505", message: "duplicate key value violates customers_customer_code_key" }), true);
  assert.equal(isCustomerCodeUniqueViolation({ code: "23505", message: "duplicate key value violates vehicles_plate_number_key" }), false);
  assert.equal(isCustomerCodeUniqueViolation({ code: "23503", message: "foreign key violation" }), false);
});

test("customer registry identity keys group the same account or contact consistently", () => {
  assert.equal(customerRegistryIdentityKey({ email: " Owner@Example.com " }), customerRegistryIdentityKey({ email: "owner@example.com" }));
  assert.equal(
    customerRegistryIdentityKey({ displayName: "Demo Owner", phone: "0000000000" }),
    customerRegistryIdentityKey({ displayName: " DEMO OWNER ", phone: "0000000000" }),
  );
  assert.equal(customerRegistryIdentityKey({ authUserId: "user-1", email: "owner@example.com" }), "auth:user-1");
  assert.equal(customerRegistryIdentityKey({ plateNumber: "AP 12 JA 1234" }), "vehicle:AP12JA1234");
});

test("vehicle customer fields prefer linked customer data and fall back to vehicle values", () => {
  const vehicle = {
    id: "vehicle-1",
    plate_number: "AP12JA1234",
    vehicle_type: "Car",
    owner_name: "Demo Owner",
    house_no: null,
    customer_code: "CUST-00001",
    registry_customer_id: "registry-1",
    vehicle_code: "VEH-00001",
  };
  assert.deepEqual(
    mapVehicleCustomerFields(vehicle, { id: "registry-1", customer_code: "CUST-00008", house_no: "A-204" }),
    {
      ...vehicle,
      plateNumber: "AP12JA1234",
      vehicleType: "Car",
      ownerName: "Demo Owner",
      houseNo: "A-204",
      customerCode: "CUST-00008",
      registryCustomerId: "registry-1",
      vehicleCode: "VEH-00001",
    },
  );
  assert.equal(mapVehicleCustomerFields({ ...vehicle, house_no: "A-205" }, { house_no: "A-204" }).houseNo, "A-205");
});
