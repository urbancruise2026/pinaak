// Pure helpers (no DB, no network) so they are easy to test.
import { SUNDAY_END, SUNDAY_START, WORK_END, WORK_START } from "./ivr.constants.js";

const IST_OFFSET_MIN = 330;
const pad = (n) => String(n).padStart(2, "0");

// Date -> "YYYY-MM-DD HH:mm:ss" in IST.
export const formatIST = (date) => {
  const d = new Date(date.getTime() + IST_OFFSET_MIN * 60000);
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
  );
};

export const nowIST = () => formatIST(new Date());
export const todayIST = () => nowIST().slice(0, 10);

// "YYYY-MM-DD HH:mm:ss" (IST) -> unix seconds.
export const istStringToUnix = (str) =>
  Math.floor(Date.parse(`${str.replace(" ", "T")}+05:30`) / 1000);

export const isValidDate = (s) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

// Accepts what MyOperator may send for a timestamp and returns IST string.
//   - unix seconds / milliseconds (number or numeric string)
//   - "DD-MM-YYYY HH:mm:ss"   (the panel export format, already IST)
//   - "YYYY-MM-DD HH:mm:ss"   (assumed IST)
export const parseCallTime = (value) => {
  if (value === null || value === undefined || value === "") return null;

  if (typeof value === "number" || /^\d{9,13}$/.test(String(value))) {
    let n = Number(value);
    if (n > 1e11) n = Math.floor(n / 1000); // milliseconds
    return formatIST(new Date(n * 1000));
  }

  const s = String(value).trim();
  let m = s.match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]} ${m[4]}:${m[5]}:${m[6] ?? "00"}`;

  m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] ?? "00"}`;

  return null;
};

// "+916395487329" -> "6395487329" style comparison key (last 10 digits).
export const normalizePhone = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
};

// "+919661522858" -> "91", "9661522858" -> null (no country code written).
// Matching never uses this - it only decides what is SHOWN next to the number.
export const countryCodeOf = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return digits.length > 10 ? digits.slice(0, digits.length - 10) : null;
};

// " Muskan,Mehak" -> ["Muskan", "Mehak"]
export const splitAgents = (value) =>
  String(value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

// 59 | "59" | "00:00:59" | "01:02:03" | "02:03" -> seconds
export const parseDuration = (value) => {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return Math.max(0, Math.round(value));
  const s = String(value).trim();
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(":").map((p) => Number(p));
  if (parts.length >= 2 && parts.every((n) => Number.isFinite(n))) {
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }
  return 0;
};

export const toInt = (value, fallback = 0) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};

// Is this IST "YYYY-MM-DD HH:mm:ss" inside working hours (Mon-Sat / Sunday window)?
export const isWorkingNow = (istStr) => {
  const day = new Date(`${istStr.slice(0, 10)}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const t = istStr.slice(11, 19);
  return day === 0 ? t >= SUNDAY_START && t <= SUNDAY_END : t >= WORK_START && t <= WORK_END;
};
