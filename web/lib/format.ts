const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Deterministic server-side rendering (no locale/timezone drift to hydrate). */
export function formatTimestamp(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/**
 * 2012-forum date: "15 Aug 2012 12:53 AM" — day month-name year, 12-hour,
 * NO comma, NO timezone suffix. Matches the archive capture string-for-string.
 * Computed in the same US-Eastern tz the seed was parsed with.
 */
export function formatArchiveTimestamp(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const month = MONTHS[Number(get("month")) - 1];
  const hr = Number(get("hour")) % 12 || 12;
  const ampm = get("dayPeriod").toUpperCase();
  return `${get("day")} ${month} ${get("year")} ${String(hr).padStart(2, "0")}:${get("minute")} ${ampm}`;
}

export function isoAttribute(iso: string): string {
  return new Date(iso).toISOString();
}
