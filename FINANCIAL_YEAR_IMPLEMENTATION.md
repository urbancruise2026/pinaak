# Financial Year (FY) Implementation

Indian Financial Year: **1 April → 31 March**. FY 2026-27 = 2026-04-01 … 2027-03-31.
The FY utility is the **single source of truth**. Never write year logic inside a module.

## 1. Previous (Calendar Year) architecture

- Every report/list API took `year` as a calendar year and filtered with `YEAR(col) = ?`
  (and `MONTH(col) = ? AND YEAR(col) = ?` for month screens).
- Defaults were `new Date().getFullYear()` (backend + frontend); `EmployeeReport` hard-coded `"2026"`.
- The shared Region/Zone/City filter offered calendar years (`current-2 … current+5`).
- Several screens already displayed months Apr→Mar but computed weekdays / leap days with the
  *calendar* year, so Jan–Mar cells used the wrong year (e.g. Sunday highlighting, 29 Feb).
- `AnnualReport` returned months in Apr→Mar order but filtered `YEAR(enquiryTime) = year`,
  so Jan–Mar showed the *previous* FY's data.

## 2. New (Financial Year) architecture

| Layer | File |
|---|---|
| Backend utility | `backend/src/utils/financialYear.js` |
| Frontend utility | `frontend/src/lib/financialYear.ts` (mirror of the backend API) |
| Backend tests | `backend/tests/financialYear.test.js` (`npm test` in `backend/`) |
| Frontend tests | `frontend/tests/financialYear.test.mjs` (`npm test` in `frontend/`, also asserts frontend == backend) |

### Conventions
1. An FY is identified by its **start year** (number): `2026` ⇒ label `2026-27`.
2. API param **`year` = FY start year**. `fy=2026-27` is also accepted by backend controllers that use
   `getFinancialYearFromQuery` (and wins if both are sent). Missing ⇒ current FY (IST) unless the endpoint
   documents "all years".
3. Month numbers stay calendar numbers (1-12). Display order comes from `FY_MONTH_ORDER` (4…12,1,2,3).
4. Month screens send `month` (1-12) **and** FY `year`; the backend maps Jan–Mar to FY start year + 1.
5. SQL filters are half-open and keep the column bare (index friendly):
   `col >= '2026-04-01 00:00:00' AND col < '2027-04-01 00:00:00'`.
6. "Today" and the default month/FY are computed in **Asia/Kolkata**.

## 3. Calculation rules

- FY of a date: month ≥ 4 ⇒ year, else year − 1. (31 Mar 2027 → 2026, 1 Apr 2027 → 2027.)
- Calendar year of FY month: month ≥ 4 ⇒ FY start year, else start year + 1.
- FY range end is **exclusive** (`2027-04-01`); `lastDay` (`2027-03-31`) is for display only.
- Leap years: day counts come from `getFinancialYearMonthRange` / `getDaysInFyMonth`
  (FY 2027-28 ⇒ Feb 2028 has 29 days).
- UTC columns: DB sessions run in UTC (`mySqlDB.js`). Pass `{ utc: true }` to `fyWhere` /
  `getFinancialYearRange` so the FY still starts at midnight IST
  (`2026-03-31 18:30:00` → `2027-03-31 18:30:00`). Used for `leads.created_at` in the Aging report and
  `website_gac.created_at` in Website→Lead aging, which already convert +330 min for display.

## 4. Utility API (backend `financialYear.js`)

`getCurrentFinancialYear()`, `getFinancialYearOfDate(date)`, `formatFinancialYear(2026)`→`"2026-27"`,
`parseFinancialYear("2026-27"|2026)`, `getPreviousFinancialYear`, `getNextFinancialYear`,
`getFinancialYearRange(fy,{utc})`, `getFinancialYearMonthRange(fy, month)`, `getCalendarMonthRange(calYear, month)`,
`getFinancialYearMonths(fy)`, `FY_MONTH_ORDER`, `getFyMonthIndex(month)`, `listFinancialYears({count,includeNext})`,
`groupTotalsByFinancialYear(rows, dateKey, valueFn)`, `getFinancialYearFromQuery(query,{defaultToCurrent})`,
`resolveFinancialYear(value)`, `resolveFyMonth(month, fy)`, `fyWhere(col, fy, opts)`, `fyMonthWhere(col, fy, month)`,
`fyStartYearSql(col)`, `fyMonthIndexSql(col)`.
Frontend `financialYear.ts` has the same names plus `getDaysInFyMonth`, `getMonthName`, `sortByFinancialMonth`.

## 5. Backend changes

| Module | Change |
|---|---|
| AnnualReport | `YEAR()=?` → `fyWhere("enquiryTime", fy)`; months = `FY_MONTH_ORDER`; response adds `financialYear` |
| HoursReport | same |
| Reports | monthly enquiry, monthly report two, time enquiry, long weekend, aging, website→lead aging, lead-count-by-date: FY ranges. Month screens (`pre-sales assignment`, `status wise`, `date-wise status`) use `resolveFyMonth` + month ranges |
| Download | `month` + FY `year` → month range |
| Assign (list, swap list, monthly stats) | `year` = FY; month inside FY; monthly stats limited to the FY |
| Rate (rate-quotation list + monthly stats) | same |
| Leads list | `month` is resolved inside FY `year` |
| otherEnquiry | `month` is resolved inside FY `year` |

Response contract for month endpoints: `year` = FY start year, `calendarYear` = real year of that month,
`financialYear` = label.

## 6. Frontend changes

- Shared `AllRegionZoneCityFilter` year dropdown now lists FYs (`value` = start year, label `2026-27`),
  so every report using it switched at once.
- Defaults now `getCurrentFinancialYear()` / `getCurrentMonthIST()`: all report screens, leads slice,
  access slice (assigned leads), Download page.
- Month order Apr→Mar and weekday/leap-day computed with the correct calendar year:
  `mereReport`, `LongWeekendReport`, `TimeEnquiryReports`, `leadDistribution`, `EmployeeDateReport`, `MereReportTwo`.
- `TimeEnquiryReports` had no year control; an FY selector was added.
- Telesales/Swap year filters (hard-coded 2025-2028) → FY options; month counts matched by FY.
- Leads/team-leader client-side year filter → FY.
- Download: FY + month, file name `leads_April_FY2026-27.csv`.

## 7. Database

**No schema or data changes. No migration needed.** FY is derived from existing date columns.
Because filters are now plain ranges, existing indexes on `enquiryTime`, `pickupDateTime`, `created_at` can be used
(the old `YEAR(col)` filters could not).

## 8. API examples

```
GET /reports/monthly-enquiry?year=2026            -> 2026-04-01 .. 2027-03-31
GET /annual-report?fy=2026-27                     -> same
GET <month-wise report>?month=2&year=2026         -> February 2027 (FY 2026-27)
GET /download?type=leads&month=3&year=2026        -> March 2027
GET <assigned leads list>?year=2026&month=1       -> January 2027 (FY 2026-27)
```
**Behaviour change:** a client that still sends a calendar year (e.g. `year=2026`) now receives FY 2026-27.

## 9. Modified files

Backend: `utils/financialYear.js` (new), `tests/financialYear.test.js` (new), `package.json` (test script),
`module/{AnnualReport,HoursReport,Reports,Download,Assign,Rate,Leads,otherEnquiry}/…` (controllers/models listed above).
Frontend: `lib/financialYear.ts` (new), `tests/financialYear.test.mjs` (new), `package.json` (test script),
`components/ui/AllRegionZoneCityFilter.tsx`, `features/download/components/download.tsx`,
`features/leads/{leadSlice.ts,components/leadTable.tsx,types/LeadsTable/leadsearch.tsx}`,
`features/reports/{monthlyReportApi.ts, components/{AgingReport,EmployeeDateReport,EmployeeReport,LongWeekendReport,MereReportTwo,TimeEnquiryReports,leadDistribution,mereReport,vehiclesTracking}.tsx}`,
`features/team-leader/components/teamleaderleadtable.tsx`,
`features/telesales/components/{saleleadable.tsx,Swap/swapTable.tsx}`, `features/user/accessSlice.ts`.

## 10. Testing and validation

Run: `cd backend && npm test`, `cd frontend && npm test` — 16 + 6 tests pass. Covered: 31 Mar / 1 Apr, 31 Dec / 1 Jan,
IST boundary (`2027-03-31T18:30:00Z` is already FY 2027), leap day (29 Feb 2028 in FY 2027-28), current/previous/next FY,
Apr→Mar ordering, FY+month → calendar year, FY-wise totals, request parsing and SQL clause shape, frontend/backend parity.
`tsc --noEmit` on the frontend shows no new errors (existing errors: missing image assets in the zip, a few unrelated types).

**Not verified:** the SQL against a live MySQL database and the UI in a browser were not available here.
Please compare a few totals (dashboard vs export) on staging before release.

## 11. Audit: intentionally NOT converted

- Vehicle `reg_date` year filter, vehicle aging, vehicle availability calendar, model year: not business-year logic.
- Quotation number `QT-<calendar year>-NNNNN` (`RateQuotation.model.js`): numbering is a business decision; if
  you want `QT-2026-27-NNNNN`, use `formatFinancialYear(getCurrentFinancialYear())` there.
- Explicit date-range filters (website GAC/GAQ, IVR, shift, follow-ups): user-chosen dates, not year-based.
- Rules board rolling months, date formatters (`getFullYear()` used only to print a date).
- `AnnualReport` has no frontend screen in this repo; only the API was updated.
- Leads list ignores `year` unless `month` is sent (unchanged behaviour).
- Month-based screens that filter raw `created_at`/`enquiryTime` (Leads, Rate, Download, Assign) keep their existing
  time basis; only Aging/Website→Lead aging use the UTC-shifted bounds because they already convert to IST.

## 12. Rules for new development

1. Any year filter/selector/report uses the FY utility. No `new Date().getFullYear()`, no `YEAR(col) = ?`.
2. Backend: `const fy = getFinancialYearFromQuery(req.query); const f = fyWhere("l.created_at", fy);`
   `WHERE ${f.clause}` with `...f.params`. Month screens: `resolveFyMonth(req.query.month, req.query.year)`.
3. Frontend: `useState(String(getCurrentFinancialYear()))`, options from `listFinancialYears()`,
   month list from `FY_MONTH_ORDER`, label with `formatFinancialYear(year)`.
4. Only use calendar-year logic when a requirement explicitly says January–December.

```js
// backend example
import { getFinancialYearFromQuery, fyWhere, FY_MONTH_ORDER } from "../../utils/financialYear.js";
const fy = getFinancialYearFromQuery(req.query);
const f = fyWhere("enquiryTime", fy);
const [rows] = await pool.execute(
  `SELECT MONTH(enquiryTime) AS month, COUNT(*) AS total FROM leads WHERE ${f.clause} GROUP BY MONTH(enquiryTime)`,
  f.params);
const ordered = FY_MONTH_ORDER.map((m) => rows.find((r) => r.month === m)?.total ?? 0);
```
