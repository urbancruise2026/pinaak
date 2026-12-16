import test from "node:test";
import assert from "node:assert/strict";
import {
  getFinancialYearOfDate, formatFinancialYear, parseFinancialYear,
  getFinancialYearRange, getFinancialYearMonthRange, getFinancialYearMonths,
  getCalendarYearForFyMonth, getFyMonthIndex, listFinancialYears,
  groupTotalsByFinancialYear, getFinancialYearFromQuery, fyWhere,
  getCurrentFinancialYear, getPreviousFinancialYear, getNextFinancialYear,
} from "../src/utils/financialYear.js";

test("31 March belongs to the FY that started the previous April", () => {
  assert.equal(getFinancialYearOfDate("2027-03-31"), 2026);
  assert.equal(getFinancialYearOfDate("2026-03-31"), 2025);
});
test("1 April starts a new FY", () => {
  assert.equal(getFinancialYearOfDate("2026-04-01"), 2026);
});
test("31 Dec and 1 Jan are in the same FY", () => {
  assert.equal(getFinancialYearOfDate("2026-12-31"), 2026);
  assert.equal(getFinancialYearOfDate("2027-01-01"), 2026);
});
test("IST boundary: 31 Mar 18:30 UTC is already 1 April in IST", () => {
  assert.equal(getFinancialYearOfDate(new Date("2027-03-31T18:29:59Z")), 2026);
  assert.equal(getFinancialYearOfDate(new Date("2027-03-31T18:30:00Z")), 2027);
});
test("leap years", () => {
  assert.equal(getFinancialYearOfDate("2028-02-29"), 2027);
  const r = getFinancialYearMonthRange(2027, 2);
  assert.equal(r.calendarYear, 2028);
  assert.equal(r.daysInMonth, 29);
  assert.equal(r.end, "2028-03-01");
  assert.equal(getFinancialYearMonthRange(2026, 2).daysInMonth, 28);
});
test("labels", () => {
  assert.equal(formatFinancialYear(2026), "2026-27");
  assert.equal(formatFinancialYear(2099), "2099-00");
  assert.equal(formatFinancialYear(2008), "2008-09");
});
test("parse", () => {
  assert.equal(parseFinancialYear("2026-27"), 2026);
  assert.equal(parseFinancialYear("2026"), 2026);
  assert.equal(parseFinancialYear(2026), 2026);
  assert.equal(parseFinancialYear("2026-2027"), 2026);
  assert.equal(parseFinancialYear("2026-28"), null);
  assert.equal(parseFinancialYear("abc"), null);
  assert.equal(parseFinancialYear("1800"), null);
  assert.equal(parseFinancialYear(""), null);
});
test("range is half-open Apr..Apr", () => {
  const r = getFinancialYearRange(2026);
  assert.deepEqual([r.start, r.end, r.lastDay], ["2026-04-01", "2027-04-01", "2027-03-31"]);
  const u = getFinancialYearRange(2026, { utc: true });
  assert.equal(u.startTime, "2026-03-31 18:30:00");
  assert.equal(u.endTime, "2027-03-31 18:30:00");
});
test("month order Apr..Mar with calendar years", () => {
  const m = getFinancialYearMonths(2026);
  assert.deepEqual(m.map((x) => x.month), [4,5,6,7,8,9,10,11,12,1,2,3]);
  assert.equal(m[0].name, "April");
  assert.equal(m[11].name, "March");
  assert.equal(m[8].calendarYear, 2026);
  assert.equal(m[9].calendarYear, 2027);
  assert.equal(getCalendarYearForFyMonth(2026, 3), 2027);
  assert.equal(getFyMonthIndex(4), 0);
  assert.equal(getFyMonthIndex(3), 11);
  assert.equal(getFyMonthIndex(1), 9);
});
test("december month range rolls into next calendar year", () => {
  const r = getFinancialYearMonthRange(2026, 12);
  assert.equal(r.end, "2027-01-01");
});
test("navigation + list", () => {
  assert.equal(getPreviousFinancialYear(2026), 2025);
  assert.equal(getNextFinancialYear(2026), 2027);
  const l = listFinancialYears({ count: 3, from: 2026 });
  assert.deepEqual(l.map((x) => x.label), ["2026-27", "2025-26", "2024-25"]);
  assert.equal(listFinancialYears({ count: 2, from: 2026, includeNext: true })[0].label, "2027-28");
});
test("current FY is consistent with date helper", () => {
  assert.equal(getCurrentFinancialYear(), getFinancialYearOfDate(new Date()));
});
test("FY-wise totals", () => {
  const rows = [
    { d: "2026-03-31", v: 1 }, { d: "2026-04-01", v: 2 },
    { d: "2027-03-31", v: 3 }, { d: "2027-04-01", v: 4 },
  ];
  assert.deepEqual(groupTotalsByFinancialYear(rows, "d", (r) => r.v), { 2025: 1, 2026: 5, 2027: 4 });
});
test("query parsing", () => {
  assert.equal(getFinancialYearFromQuery({ fy: "2025-26" }), 2025);
  assert.equal(getFinancialYearFromQuery({ year: "2025" }), 2025);
  assert.equal(getFinancialYearFromQuery({}), getCurrentFinancialYear());
  assert.equal(getFinancialYearFromQuery({}, { defaultToCurrent: false }), null);
  assert.throws(() => getFinancialYearFromQuery({ year: "20x6" }), { statusCode: 400 });
});
test("fyWhere keeps column bare and half-open", () => {
  const f = fyWhere("l.enquiryTime", 2026);
  assert.equal(f.clause, "l.enquiryTime >= ? AND l.enquiryTime < ?");
  assert.deepEqual(f.params, ["2026-04-01 00:00:00", "2027-04-01 00:00:00"]);
});

import { resolveFyMonth, getCalendarMonthRange, getFinancialYearForCalendarMonth } from "../src/utils/financialYear.js";
test("FY + month resolves to the right calendar year", () => {
  assert.deepEqual(resolveFyMonth(3, "2026-27"), { financialYear: 2026, month: 3, calendarYear: 2027 });
  assert.deepEqual(resolveFyMonth("4", 2026), { financialYear: 2026, month: 4, calendarYear: 2026 });
  assert.deepEqual(resolveFyMonth(1, 2026), { financialYear: 2026, month: 1, calendarYear: 2027 });
  assert.throws(() => resolveFyMonth(13, 2026), { statusCode: 400 });
  assert.equal(getFinancialYearForCalendarMonth(2027, 3), 2026);
  assert.equal(getCalendarMonthRange(2027, 3).end, "2027-04-01");
  assert.equal(getCalendarMonthRange(2026, 12).end, "2027-01-01");
});
