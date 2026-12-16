/**
 * Financial Year (FY) utility - SINGLE SOURCE OF TRUTH for the backend.
 *
 * Indian Financial Year: 1 April -> 31 March.
 *   FY 2026-27 = 2026-04-01 .. 2027-03-31
 *
 * Conventions used across the whole project
 * -----------------------------------------
 *  - An FY is identified by its START YEAR (number), e.g. 2026 => "2026-27".
 *  - The API query param `year` always means "FY start year".
 *    `fy` ("2026-27") is accepted as an alternative and wins if both are sent.
 *  - Calendar month numbers (1-12) are kept in API payloads; use
 *    FY_MONTH_ORDER / getFinancialYearMonths() to display them Apr -> Mar.
 *  - SQL filters are half-open: col >= fyStart AND col < nextFyStart.
 *
 * Do NOT re-implement any of this in a module. Import from here.
 */
import { ApiError } from "./ApiError.js";

export const FY_START_MONTH = 4; // April
export const APP_TIME_ZONE = "Asia/Kolkata";
export const IST_OFFSET_MINUTES = 330;

/** Month numbers in financial-year order: Apr .. Mar */
export const FY_MONTH_ORDER = Object.freeze([4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]);

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const MIN_FY = 2000;
const MAX_FY = 2100;

const pad = (n) => String(n).padStart(2, "0");

/* ------------------------------------------------------------------ */
/* Date helpers (all "today" logic is done in Asia/Kolkata)           */
/* ------------------------------------------------------------------ */

/**
 * Returns { year, month, day } of `input` as seen in Asia/Kolkata.
 * `input` may be a Date, a timestamp, or a "YYYY-MM-DD[ ...]" string
 * (plain date strings are treated as already being calendar dates).
 */
export const getDateParts = (input = new Date()) => {
  if (typeof input === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
    if (m) return { year: +m[1], month: +m[2], day: +m[3] };
    input = new Date(input);
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, "Invalid date");

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return { year: get("year"), month: get("month"), day: get("day") };
};

/* ------------------------------------------------------------------ */
/* Core FY calculations                                               */
/* ------------------------------------------------------------------ */

/** FY start year for a given date. 2027-03-31 -> 2026, 2027-04-01 -> 2027 */
export const getFinancialYearOfDate = (date = new Date()) => {
  const { year, month } = getDateParts(date);
  return month >= FY_START_MONTH ? year : year - 1;
};

/** FY start year of "today" in IST. */
export const getCurrentFinancialYear = () => getFinancialYearOfDate(new Date());

/** 2026 -> "2026-27", 1999 -> "1999-00" */
export const formatFinancialYear = (startYear) => {
  const y = Number(startYear);
  return `${y}-${pad((y + 1) % 100)}`;
};

/**
 * Parses "2026-27" | "2026" | 2026 -> 2026 (start year). Returns null if invalid.
 * "2026-28" is invalid (end must be start + 1).
 */
export const parseFinancialYear = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const str = String(value).trim();

  let m = /^(\d{4})-(\d{2}|\d{4})$/.exec(str);
  if (m) {
    const start = Number(m[1]);
    const endRaw = m[2];
    const end = endRaw.length === 2 ? Number(endRaw) : Number(endRaw) % 100;
    if (endRaw.length === 4 && Number(endRaw) !== start + 1) return null;
    if (end !== (start + 1) % 100) return null;
    return start >= MIN_FY && start <= MAX_FY ? start : null;
  }

  m = /^(\d{4})$/.exec(str);
  if (m) {
    const start = Number(m[1]);
    return start >= MIN_FY && start <= MAX_FY ? start : null;
  }
  return null;
};

export const getPreviousFinancialYear = (startYear) => Number(startYear) - 1;
export const getNextFinancialYear = (startYear) => Number(startYear) + 1;

/** Calendar year in which `month` (1-12) falls for FY `startYear`. */
export const getCalendarYearForFyMonth = (startYear, month) =>
  Number(month) >= FY_START_MONTH ? Number(startYear) : Number(startYear) + 1;

/** Position of a calendar month inside the FY: Apr=0 ... Mar=11 */
export const getFyMonthIndex = (month) => (Number(month) + 8) % 12;

/**
 * Date range of an FY. `end` is EXCLUSIVE (= start of next FY).
 *   start      "2026-04-01"
 *   end        "2027-04-01"   (exclusive)
 *   lastDay    "2027-03-31"   (inclusive, for display)
 *   startTime  "2026-04-01 00:00:00", endTime "2027-04-01 00:00:00"
 *
 * Pass { utc: true } for columns stored in UTC (DB session is UTC): bounds are
 * then shifted back by 5h30m, i.e. 2026-03-31 18:30:00 -> 2027-03-31 18:30:00,
 * so the FY still starts at midnight IST.
 */
export const getFinancialYearRange = (startYear, { utc = false } = {}) => {
  const y = Number(startYear);
  const start = `${y}-${pad(FY_START_MONTH)}-01`;
  const end = `${y + 1}-${pad(FY_START_MONTH)}-01`;
  const lastDay = `${y + 1}-${pad(FY_START_MONTH - 1)}-31`;

  let startTime = `${start} 00:00:00`;
  let endTime = `${end} 00:00:00`;
  if (utc) {
    startTime = `${y}-03-31 18:30:00`;
    endTime = `${y + 1}-03-31 18:30:00`;
  }
  return {
    startYear: y,
    label: formatFinancialYear(y),
    start,
    end,
    lastDay,
    startTime,
    endTime,
  };
};

/**
 * Range of one calendar month that belongs to FY `startYear`.
 * getFinancialYearMonthRange(2026, 2) -> Feb 2027.
 */
export const getFinancialYearMonthRange = (startYear, month) => {
  const m = Number(month);
  if (!Number.isInteger(m) || m < 1 || m > 12) {
    throw new ApiError(400, "Invalid month parameter");
  }
  const y = getCalendarYearForFyMonth(startYear, m);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const start = `${y}-${pad(m)}-01`;
  const end = `${ny}-${pad(nm)}-01`;
  const lastDayNum = new Date(Date.UTC(y, m, 0)).getUTCDate(); // leap-year safe
  return {
    calendarYear: y,
    month: m,
    start,
    end,
    startTime: `${start} 00:00:00`,
    endTime: `${end} 00:00:00`,
    daysInMonth: lastDayNum,
  };
};

/** FY start year that contains calendar month `month` of `calendarYear`. */
export const getFinancialYearForCalendarMonth = (calendarYear, month) =>
  Number(month) >= FY_START_MONTH ? Number(calendarYear) : Number(calendarYear) - 1;

/** Range of a plain calendar month (year + month already resolved). */
export const getCalendarMonthRange = (calendarYear, month) =>
  getFinancialYearMonthRange(getFinancialYearForCalendarMonth(calendarYear, month), month);

/** Current month number (1-12) in IST. */
export const getCurrentMonthIST = () => getDateParts(new Date()).month;

/**
 * For "FY + month" report screens.
 * Input: month (1-12, optional -> current IST month) and FY (optional -> current FY).
 * Output: { financialYear, month, calendarYear } where calendarYear is the real
 * calendar year of that month (Jan-Mar fall in FY start year + 1).
 */
export const resolveFyMonth = (monthValue, fyValue) => {
  const fy =
    fyValue === undefined || fyValue === null || fyValue === ""
      ? getCurrentFinancialYear()
      : parseFinancialYear(fyValue);
  if (fy === null) throw new ApiError(400, "Invalid financial year parameter");

  const month =
    monthValue === undefined || monthValue === null || monthValue === ""
      ? getCurrentMonthIST()
      : Number(monthValue);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new ApiError(400, "Invalid month parameter");
  }
  return { financialYear: fy, month, calendarYear: getCalendarYearForFyMonth(fy, month) };
};

/** Months of an FY in order, with the calendar year each one falls in. */
export const getFinancialYearMonths = (startYear) =>
  FY_MONTH_ORDER.map((month, index) => ({
    index,
    month,
    calendarYear: getCalendarYearForFyMonth(startYear, month),
    name: MONTH_NAMES[month - 1],
    shortName: MONTH_NAMES[month - 1].slice(0, 3),
  }));

/**
 * List of selectable FYs, newest first.
 * Includes the current FY and `count - 1` earlier ones (default 10).
 * Optionally pass `includeNext: true` to also offer the upcoming FY.
 */
export const listFinancialYears = ({ count = 10, includeNext = false, from } = {}) => {
  const latest = (from ?? getCurrentFinancialYear()) + (includeNext ? 1 : 0);
  return Array.from({ length: count }, (_, i) => {
    const startYear = latest - i;
    return { startYear, label: formatFinancialYear(startYear), value: startYear };
  });
};

/**
 * Year-wise totals from rows that carry a date.
 *   groupTotalsByFinancialYear(rows, "created_at", (r) => r.amount)
 *   -> { 2025: 120, 2026: 340 }  (keys are FY start years)
 */
export const groupTotalsByFinancialYear = (rows, dateKey, valueFn = () => 1) => {
  const totals = {};
  for (const row of rows || []) {
    if (!row?.[dateKey]) continue;
    const fy = getFinancialYearOfDate(row[dateKey]);
    totals[fy] = (totals[fy] || 0) + Number(valueFn(row) || 0);
  }
  return totals;
};

/* ------------------------------------------------------------------ */
/* Request parsing                                                     */
/* ------------------------------------------------------------------ */

/**
 * Reads the FY from req.query.
 *   - `fy=2026-27` or `year=2026` (FY start year)
 *   - nothing sent -> current FY, or `null` when { required: false, defaultToCurrent: false }
 * Throws ApiError(400) when the value is present but invalid.
 */
export const getFinancialYearFromQuery = (
  query = {},
  { defaultToCurrent = true } = {},
) => {
  const raw = query.fy ?? query.financialYear ?? query.year;
  if (raw === undefined || raw === null || raw === "") {
    return defaultToCurrent ? getCurrentFinancialYear() : null;
  }
  const parsed = parseFinancialYear(raw);
  if (parsed === null) {
    throw new ApiError(400, "Invalid financial year parameter (use 2026-27 or 2026)");
  }
  return parsed;
};

/**
 * Normalises a value already extracted from a request (controller passes
 * `req.query.year` straight to a model). Returns FY start year; falls back to
 * the current FY when empty.
 */
export const resolveFinancialYear = (value, { defaultToCurrent = true } = {}) => {
  if (value === undefined || value === null || value === "") {
    return defaultToCurrent ? getCurrentFinancialYear() : null;
  }
  const parsed = parseFinancialYear(value);
  if (parsed === null) throw new ApiError(400, "Invalid financial year parameter");
  return parsed;
};

/* ------------------------------------------------------------------ */
/* SQL helpers                                                         */
/* ------------------------------------------------------------------ */

/**
 * Half-open FY filter for a column.
 *   const f = fyWhere("l.enquiryTime", 2026);
 *   `WHERE ${f.clause}`  -> "l.enquiryTime >= ? AND l.enquiryTime < ?"
 *   values.push(...f.params)
 * Keeps the column bare so indexes can be used (never wrap it in YEAR()).
 */
export const fyWhere = (column, startYear, options = {}) => {
  const r = getFinancialYearRange(startYear, options);
  return { clause: `${column} >= ? AND ${column} < ?`, params: [r.startTime, r.endTime] };
};

/** FY filter for a single month: col >= monthStart AND col < nextMonthStart */
export const fyMonthWhere = (column, startYear, month) => {
  const r = getFinancialYearMonthRange(startYear, month);
  return { clause: `${column} >= ? AND ${column} < ?`, params: [r.startTime, r.endTime] };
};

/** SQL expression: FY start year of a date column (Apr..Mar => same value). */
export const fyStartYearSql = (column) => `YEAR(DATE_SUB(${column}, INTERVAL 3 MONTH))`;

/** SQL expression: month position in FY (Apr=0 .. Mar=11) - use in ORDER BY. */
export const fyMonthIndexSql = (column) => `MOD(MONTH(${column}) + 8, 12)`;
