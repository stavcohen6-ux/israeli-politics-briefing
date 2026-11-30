/** Asia/Jerusalem calendar helpers (no deps). */

const WEEKDAYS_HE = [
  "יום ראשון",
  "יום שני",
  "יום שלישי",
  "יום רביעי",
  "יום חמישי",
  "יום שישי",
  "יום שבת",
];

export function jerusalemParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    weekdayShort: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export function jerusalemYmd(date = new Date()) {
  return jerusalemParts(date).ymd;
}

export function weekdayHeFromYmd(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  // Asia/Jerusalem civil date → weekday via noon UTC of that Y-M-D
  // (safe: Israel never crosses date line; noon UTC is still same civil day)
  const dt = new Date(Date.UTC(y, m - 1, d, 10, 0, 0));
  return WEEKDAYS_HE[dt.getUTCDay()];
}

export function hoursAgoIso(hours, now = new Date()) {
  return new Date(now.getTime() - hours * 3600_000).toISOString();
}
