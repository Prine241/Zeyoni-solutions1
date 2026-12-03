import { DateTime } from "luxon";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

// Convert a UTC ISO string to the business's local time for display
export function toBusinessTime(isoUtc, timezone = DEFAULT_TIMEZONE) {
  return DateTime.fromISO(isoUtc, { zone: "utc" }).setZone(timezone);
}

export function formatTime(isoUtc, timezone = DEFAULT_TIMEZONE) {
  return toBusinessTime(isoUtc, timezone).toFormat("h:mm a");
}

export function formatDate(isoUtc, timezone = DEFAULT_TIMEZONE) {
  return toBusinessTime(isoUtc, timezone).toFormat("ccc, dd LLL yyyy");
}