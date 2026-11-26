export function canViewDetection(scope, event) {
  if (scope.role === "ADMIN" || scope.role === "SERVICE") return true;
  if (scope.role !== "CUSTOMER") return false;

  const vehicleId = String(event?.vehicleId || event?.vehicle_id || "");
  return Boolean(vehicleId && scope.vehicleIds.has(vehicleId));
}
