import test from "node:test";
import assert from "node:assert/strict";
import * as fy from "../src/lib/financialYear.ts";
import * as be from "../../backend/src/utils/financialYear.js";

test("boundaries", () => {
  assert.equal(fy.getFinancialYearOfDate("2027-03-31"), 2026);
  assert.equal(fy.getFinancialYearOfDate("2027-04-01"), 2027);
  assert.equal(fy.getFinancialYearOfDate("2026-12-31"), 2026);
  assert.equal(fy.getFinancialYearOfDate("2027-01-01"), 2026);
  assert.equal(fy.getFinancialYearOfDate(new Date("2027-03-31T18:29:59Z")), 2026);
  assert.equal(fy.getFinancialYearOfDate(new Date("2027-03-31T18:30:00Z")), 2027);
});
test("leap year", () => {
  assert.equal(fy.getDaysInFyMonth(2027, 2), 29);
  assert.equal(fy.getDaysInFyMonth(2026, 2), 28);
  assert.equal(fy.getFinancialYearOfDate("2028-02-29"), 2027);
});
test("labels, parsing, listing", () => {
  assert.equal(fy.formatFinancialYear(2026), "2026-27");
  assert.equal(fy.parseFinancialYear("2026-27"), 2026);
  assert.equal(fy.parseFinancialYear("2026-28"), null);
  assert.deepEqual(fy.listFinancialYears({ count: 3, from: 2026 }).map((o) => o.label), ["2026-27", "2025-26", "2024-25"]);
  assert.equal(fy.getPreviousFinancialYear(2026), 2025);
  assert.equal(fy.getNextFinancialYear(2026), 2027);
});
test("month order Apr..Mar", () => {
  const m = fy.getFinancialYearMonths(2026);
  assert.deepEqual(m.map((x) => x.name), ["April","May","June","July","August","September","October","November","December","January","February","March"]);
  assert.equal(m[9].calendarYear, 2027);
  const sorted = fy.sortByFinancialMonth([{ m: 1 }, { m: 4 }, { m: 12 }, { m: 3 }], (r) => r.m).map((r) => r.m);
  assert.deepEqual(sorted, [4, 12, 1, 3]);
});
test("totals", () => {
  const rows = [{ d: "2026-03-31", v: 1 }, { d: "2026-04-01", v: 2 }, { d: "2027-03-31", v: 3 }];
  assert.deepEqual(fy.groupTotalsByFinancialYear(rows, (r) => r.d, (r) => r.v), { 2025: 1, 2026: 5 });
});
test("frontend and backend utilities agree", () => {
  for (const d of ["2024-02-29","2025-03-31","2025-04-01","2026-12-31","2027-01-01","2027-03-31","2027-04-01"]) {
    assert.equal(fy.getFinancialYearOfDate(d), be.getFinancialYearOfDate(d));
  }
  for (const y of [1999, 2008, 2026, 2099]) assert.equal(fy.formatFinancialYear(y), be.formatFinancialYear(y));
  for (let m = 1; m <= 12; m++) {
    assert.equal(fy.getCalendarYearForFyMonth(2026, m), be.getCalendarYearForFyMonth(2026, m));
    assert.equal(fy.getFyMonthIndex(m), be.getFyMonthIndex(m));
  }
  assert.deepEqual(fy.getFinancialYearRange(2026).end, be.getFinancialYearRange(2026).end);
});
