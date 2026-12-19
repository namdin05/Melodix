// Display formatting shared by web and mobile. English, like the rest of the UI.

/**
 * How long ago something happened: "just now", "5 minutes ago", "yesterday", "last week",
 * "3 months ago". Written out by hand because React Native does not always ship
 * Intl.RelativeTimeFormat. Times in the future (clock skew) read as "just now".
 */
export function formatRelativeTime(value: string | Date, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(value).getTime()) / 60_000);
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  if (minutes < 60) return count(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return count(hours, "hour");
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return count(days, "day");
  if (days < 30) return days < 14 ? "last week" : count(Math.floor(days / 7), "week");
  if (days < 365) return days < 60 ? "last month" : count(Math.floor(days / 30), "month");
  return days < 730 ? "last year" : count(Math.floor(days / 365), "year");
}
