/**
 * Exchange trading hours. Times are local to the exchange. Holidays and
 * midday breaks (Tokyo, Hong Kong, Shanghai) are not modelled: on those
 * occasions an exchange shows as open while it is not trading.
 * `days` uses 1 = Monday … 7 = Sunday.
 */
export const EXCHANGES: Record<string, { name: string; tz: string; open: string; close: string; days: number[] }> = {
  US: { name: "New York", tz: "America/New_York", open: "09:30", close: "16:00", days: [1, 2, 3, 4, 5] },
  LSE: { name: "London", tz: "Europe/London", open: "08:00", close: "16:30", days: [1, 2, 3, 4, 5] },
  XETRA: { name: "Frankfurt", tz: "Europe/Berlin", open: "09:00", close: "17:30", days: [1, 2, 3, 4, 5] },
  EURONEXT: { name: "Paris", tz: "Europe/Paris", open: "09:00", close: "17:30", days: [1, 2, 3, 4, 5] },
  TSE: { name: "Tokyo", tz: "Asia/Tokyo", open: "09:00", close: "15:30", days: [1, 2, 3, 4, 5] },
  HKEX: { name: "Hong Kong", tz: "Asia/Hong_Kong", open: "09:30", close: "16:00", days: [1, 2, 3, 4, 5] },
  SSE: { name: "Shanghai", tz: "Asia/Shanghai", open: "09:30", close: "15:00", days: [1, 2, 3, 4, 5] },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const formatters = new Map<string, Intl.DateTimeFormat>();

/** Wall-clock fields of an instant in a time zone. */
function localParts(at: Date, tz: string) {
  let formatter = formatters.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", weekday: "short",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    });
    formatters.set(tz, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(at).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAYS.indexOf(parts.weekday) + 1,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** The instant at which the wall clock in `tz` shows the given date and minute of day. */
function instantOf(year: number, month: number, day: number, minutes: number, tz: string): Date {
  const wanted = Date.UTC(year, month - 1, day, 0, minutes);
  let guess = wanted;
  // Two passes settle the offset, including across a daylight-saving change.
  for (let pass = 0; pass < 2; pass += 1) {
    const local = localParts(new Date(guess), tz);
    const shown = Date.UTC(local.year, local.month - 1, local.day, 0, local.minutes);
    guess += wanted - shown;
  }
  return new Date(guess);
}

/** Whether an exchange is in its regular session. A null or unknown exchange counts as open. */
export function isOpen(exchange: string | null, now: Date): boolean {
  const hours = exchange === null ? undefined : EXCHANGES[exchange];
  if (!hours) return true;
  const local = localParts(now, hours.tz);
  return hours.days.includes(local.weekday) && local.minutes >= toMinutes(hours.open) && local.minutes < toMinutes(hours.close);
}

/** The most recent regular close at or before `now`. */
export function lastClose(exchange: string, now: Date): Date {
  const hours = EXCHANGES[exchange];
  if (!hours) return new Date(0);
  for (let back = 0; back <= 7; back += 1) {
    const local = localParts(new Date(now.getTime() - back * 86_400_000), hours.tz);
    if (!hours.days.includes(local.weekday)) continue;
    const close = instantOf(local.year, local.month, local.day, toMinutes(hours.close), hours.tz);
    if (close <= now) return close;
  }
  return new Date(0);
}

export function getStatuses(now: Date): { exchange: string; name: string; open: boolean }[] {
  return Object.entries(EXCHANGES).map(([exchange, { name }]) => ({ exchange, name, open: isOpen(exchange, now) }));
}
