/**
 * Date helpers anchored to IST (Asia/Kolkata) so delivery dates, payment promises,
 * and dated memory entries stay consistent for Kolkata shopkeepers.
 */

export function getTodayIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatShortDateIST(isoOrDate?: string | Date): string {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
