export const CURRENT_YEAR = new Date().getFullYear();

export function getTodayDisplayDate() {
  return formatDisplayDate(new Date());
}

export function formatDisplayDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatShortDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function getFirstName(fullName = "Alex") {
  if (!fullName || typeof fullName !== "string") return "Alex";
  return fullName.trim().split(/\s+/)[0] || "Alex";
}

export function getInitials(fullName = "Alex Morgan") {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
