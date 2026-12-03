// Explicit time zone so server render and client hydration produce identical strings.
const dateTimeFormatter = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jerusalem",
});

const numberFormatter = new Intl.NumberFormat("he-IL");

export function formatDateTime(isoDate: string): string {
  return dateTimeFormatter.format(new Date(isoDate));
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}
