export function formatVisitTimestamp(value) {
  if (value === null || value === undefined || value === "") return "-";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "-";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).replace(/\b(am|pm)\b/i, (period) => period.toUpperCase());
}

export function formatVisitDuration(entry, exit, storedMinutes, now = Date.now()) {
  const start = Date.parse(entry || "");
  const end = exit ? Date.parse(exit) : now;
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    const minutes = Number(storedMinutes);
    return Number.isFinite(minutes) && minutes >= 0 ? `${minutes} min` : "-";
  }

  const totalSeconds = Math.max(0, Math.floor((end - start) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours) return `${hours} hr ${minutes} min`;
  if (minutes) return `${minutes} min ${seconds} sec`;
  return `${seconds} sec`;
}
