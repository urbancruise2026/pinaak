/**
 * Financial Year (FY) utility - SINGLE SOURCE OF TRUTH for the frontend.
 *
 * Indian Financial Year: 1 April -> 31 March.  FY 2026-27 = 2026-04-01 .. 2027-03-31
 *
 * Conventions (identical to backend/src/utils/financialYear.js):
 *  - An FY is identified by its START YEAR (number): 2026 => "2026-27".
 *  - The API query param `year` always carries the FY start year.
 *  - Month numbers stay 1-12 (Jan = 1); display them Apr -> Mar via FY_MONTH_ORDER.
 *
 * Never use `new Date().getFullYear()` for a report/year filter. Use this file.
 * Keep it in sync with the backend file - both are covered by the same test cases.
 */

export const FY_START_MONTH = 4; // April
export const APP_TIME_ZONE = "Asia/Kolkata";

/** Month numbers (1-12) in financial-year order: Apr .. Mar */
export const FY_MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3] as const;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const MIN_FY = 2000;
const MAX_FY = 2100;

const pad = (n: number) => String(n).padStart(2, "0");

export interface FinancialYearOption {
  /** FY start year - send this to the API as `year` */
  value: number;
  startYear: number;
  /** "2026-27" */
  label: string;
}

export interface FinancialYearMonth {
  /** 0 (Apr) .. 11 (Mar) */
  index: number;
  /** 1-12 calendar month number */
  month: number;
  /** real calendar year this month falls in */
  calendarYear: number;
  name: string;
  shortName: string;
}

export interface FinancialYearRange {
  startYear: number;
  label: string;
  /** "2026-04-01" */
  start: string;
  /** "2027-04-01" (EXCLUSIVE) */
  end: string;
  /** "2027-03-31" (inclusive, for display) */
  lastDay: string;
}

/* ---------------------------- date helpers ---------------------------- */

/** { year, month, day } of a date as seen in Asia/Kolkata. */
export const getDateParts = (
  input: Date | string | number = new Date(),
): { year: number; month: number; day: number } => {
  if (typeof input === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.trim());
    if (m) return { year: +m[1], month: +m[2], day: +m[3] };
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { year: get("year"), month: get("month"), day: get("day") };
};

/* ------------------------------ core ---------------------------------- */

/** FY start year of a date. 2027-03-31 -> 2026, 2027-04-01 -> 2027 */
export const getFinancialYearOfDate = (
  date: Date | string | number = new Date(),
): number => {
  const { year, month } = getDateParts(date);
  return month >= FY_START_MONTH ? year : year - 1;
};

/** FY start year of "today" (IST). Use as the default of every FY selector. */
export const getCurrentFinancialYear = (): number =>
  getFinancialYearOfDate(new Date());

/** Current month number 1-12 in IST. */
export const getCurrentMonthIST = (): number => getDateParts(new Date()).month;

/** 2026 -> "2026-27" */
export const formatFinancialYear = (startYear: number | string): string => {
  const y = Number(startYear);
  return `${y}-${pad((y + 1) % 100)}`;
};

/** "2026-27" | "2026" | 2026 -> 2026, invalid -> null */
export const parseFinancialYear = (value: unknown): number | null => {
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

export const getPreviousFinancialYear = (startYear: number): number =>
  Number(startYear) - 1;
export const getNextFinancialYear = (startYear: number): number =>
  Number(startYear) + 1;

/** Calendar year in which month (1-12) falls for FY startYear. */
export const getCalendarYearForFyMonth = (
  startYear: number,
  month: number,
): number => (Number(month) >= FY_START_MONTH ? Number(startYear) : Number(startYear) + 1);

/** Apr = 0 ... Mar = 11 */
export const getFyMonthIndex = (month: number): number => (Number(month) + 8) % 12;

export const getFinancialYearRange = (startYear: number): FinancialYearRange => {
  const y = Number(startYear);
  return {
    startYear: y,
    label: formatFinancialYear(y),
    start: `${y}-${pad(FY_START_MONTH)}-01`,
    end: `${y + 1}-${pad(FY_START_MONTH)}-01`,
    lastDay: `${y + 1}-${pad(FY_START_MONTH - 1)}-31`,
  };
};

/** Days in a month of an FY (leap-year safe). getDaysInFyMonth(2027, 2) -> 29 */
export const getDaysInFyMonth = (startYear: number, month: number): number =>
  new Date(getCalendarYearForFyMonth(startYear, month), Number(month), 0).getDate();

/** Months of an FY in Apr -> Mar order with their calendar year. */
export const getFinancialYearMonths = (startYear: number): FinancialYearMonth[] =>
  FY_MONTH_ORDER.map((month, index) => ({
    index,
    month,
    calendarYear: getCalendarYearForFyMonth(startYear, month),
    name: MONTH_NAMES[month - 1],
    shortName: MONTH_NAMES[month - 1].slice(0, 3),
  }));

/** Name of a month number, e.g. getMonthName(4) -> "April" */
export const getMonthName = (month: number): string => MONTH_NAMES[Number(month) - 1] ?? "";

/** Selectable FYs, newest first (default: current FY + 9 earlier). */
export const listFinancialYears = ({
  count = 10,
  includeNext = false,
  from,
}: { count?: number; includeNext?: boolean; from?: number } = {}): FinancialYearOption[] => {
  const latest = (from ?? getCurrentFinancialYear()) + (includeNext ? 1 : 0);
  return Array.from({ length: count }, (_, i) => {
    const startYear = latest - i;
    return { value: startYear, startYear, label: formatFinancialYear(startYear) };
  });
};

/**
 * Re-orders items that carry a calendar month number so they run Apr -> Mar.
 *   sortByFinancialMonth(rows, (r) => r.month)
 */
export const sortByFinancialMonth = <T>(
  items: readonly T[],
  getMonth: (item: T) => number,
): T[] => [...items].sort((a, b) => getFyMonthIndex(getMonth(a)) - getFyMonthIndex(getMonth(b)));

/** FY-wise totals: { 2025: 120, 2026: 340 } (keys = FY start year) */
export const groupTotalsByFinancialYear = <T>(
  rows: readonly T[],
  getDate: (row: T) => string | Date | null | undefined,
  getValue: (row: T) => number = () => 1,
): Record<number, number> => {
  const totals: Record<number, number> = {};
  for (const row of rows ?? []) {
    const d = getDate(row);
    if (!d) continue;
    const fy = getFinancialYearOfDate(d);
    totals[fy] = (totals[fy] ?? 0) + Number(getValue(row) || 0);
  }
  return totals;
};
