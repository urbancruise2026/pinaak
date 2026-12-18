// ivr.nightReport.js  (put it in the same folder as ivr.controller.js)
// Off-hours report: unique GAC + unique GAQ + unique missed calls, all in IST.

import { hrmsPool, pool } from "../../config/mySqlDB.js";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { syncIvrLogs } from "./ivr.service.js";
import { nowIST, todayIST } from "./ivr.utils.js";

// Default window for the day the report is generated (0 = Sunday, 1 = Monday).
// startOffset -1 = the window starts on the previous day. Change timings here.
const NORMAL_WINDOW = { startOffset: -1, start: "21:30", end: "10:00" };
const WINDOWS = {
  0: { startOffset: -1, start: "21:30", end: "10:30" }, // Sunday: Sat 9:30 PM -> Sun 10:30 AM
  1: { startOffset: -1, start: "18:30", end: "10:00" }, // Monday: Sun 6:30 PM -> Mon 10:00 AM
};

const MAX_RANGE_DAYS = 31;

const addDays = (date, n) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const defaultWindow = (date) => {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const w = WINDOWS[weekday] ?? NORMAL_WINDOW;
  return {
    from: `${addDays(date, w.startOffset)} ${w.start}:00`,
    to: `${date} ${w.end}:00`,
  };
};

// Accepts "YYYY-MM-DDTHH:mm" (datetime-local input) or "YYYY-MM-DD HH:mm". Always IST.
const parseIST = (value) => {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](([01]\d|2[0-3]):[0-5]\d)$/.exec(String(value));
  if (!m) return null;
  const d = new Date(`${m[1]}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1]) return null;
  return `${m[1]} ${m[2]}:00`;
};

const isDate = (v) => parseIST(`${v} 00:00`) !== null;

// Everything is counted by UNIQUE phone number (last 10 digits), so the same person
// submitting twice, or calling many times, counts once.
// Calls: only MISSED incoming calls (missed + voicemail) are the main number;
// "incoming" = all incoming calls (answered + missed), also unique numbers.
const KEY = (col) => `RIGHT(REGEXP_REPLACE(${col}, '[^0-9]', ''), 10) COLLATE utf8mb4_unicode_ci`;
const GAC_WHERE = `created_at >= ? AND created_at < ?`; // website_gac is IST
const GAQ_WHERE = `created_at >= DATE_SUB(?, INTERVAL 330 MINUTE) AND created_at < DATE_SUB(?, INTERVAL 330 MINUTE)`; // trip_bookings is UTC
const MISSED_WHERE = `call_time >= ? AND call_time < ? AND direction = 'incoming' AND response IN ('missed','voicemail')`;
const INCOMING_WHERE = `call_time >= ? AND call_time < ? AND direction = 'incoming'`;

const getCounts = async (from, to) => {
  const [[row]] = await pool.query(
    `SELECT
       (SELECT COUNT(DISTINCT ${KEY("phone")}) FROM website_gac WHERE ${GAC_WHERE}) AS gac,
       (SELECT COUNT(DISTINCT ${KEY("customerPhone")}) FROM trip_bookings WHERE ${GAQ_WHERE}) AS gaq,
       (SELECT COUNT(DISTINCT ${KEY("phone")}) FROM ivr_call_logs WHERE ${MISSED_WHERE}) AS calls,
       (SELECT COUNT(DISTINCT ${KEY("phone")}) FROM ivr_call_logs WHERE ${INCOMING_WHERE}) AS incoming,
       -- all total: one number counted once even if it is in GAC, GAQ and missed calls
       (SELECT COUNT(*) FROM (
          SELECT ${KEY("phone")} AS k FROM website_gac WHERE ${GAC_WHERE}
          UNION
          SELECT ${KEY("customerPhone")} FROM trip_bookings WHERE ${GAQ_WHERE}
          UNION
          SELECT ${KEY("phone")} FROM ivr_call_logs WHERE ${MISSED_WHERE}
        ) u WHERE u.k <> '') AS total`,
    [from, to, from, to, from, to, from, to, from, to, from, to, from, to],
  );

  return {
    gac: Number(row.gac),
    gaq: Number(row.gaq),
    calls: Number(row.calls), // unique missed calls
    incoming: Number(row.incoming), // unique incoming calls (small text)
    total: Number(row.total),
  };
};

// City-wise GAC and GAQ (calls have no city). "india" = Global (All India).
const CITY_ALIAS = { gurugram: "gurgaon" }; // same city, two spellings
const cityLabel = (key) =>
  key === "india" ? "Global (All India)" : key.replace(/\b\w/g, (ch) => ch.toUpperCase());

const getCityCounts = async (from, to) => {
  const [gacRows] = await pool.query(
    `SELECT LOWER(TRIM(city)) AS city, COUNT(DISTINCT ${KEY("phone")}) AS n FROM website_gac
      WHERE ${GAC_WHERE} GROUP BY LOWER(TRIM(city))`,
    [from, to],
  );
  const [gaqRows] = await pool.query(
    `SELECT LOWER(TRIM(city)) AS city, COUNT(DISTINCT ${KEY("customerPhone")}) AS n FROM trip_bookings
      WHERE ${GAQ_WHERE} GROUP BY LOWER(TRIM(city))`,
    [from, to],
  );

  const map = new Map();
  const add = (rows, field) => {
    for (const r of rows) {
      const raw = r.city || "india";
      const key = CITY_ALIAS[raw] ?? raw;
      const row = map.get(key) ?? { city: cityLabel(key), gac: 0, gaq: 0, total: 0, _key: key };
      row[field] += Number(r.n);
      row.total = row.gac + row.gaq;
      map.set(key, row);
    }
  };
  add(gacRows, "gac");
  add(gaqRows, "gaq");

  // biggest first, Global (All India) always last
  return [...map.values()]
    .sort((a, b) => (a._key === "india") - (b._key === "india") || b.total - a.total)
    .map(({ _key, ...r }) => r);
};

// ---- Calls by department (MyOperator "via" route name) ----
// The known departments are always shown, even with 0. MyOperator names are matched by
// their first words ("Delhi Noida Gurugram Gaziabad" -> Delhi). Any new department that
// appears in the data is added below them automatically. Edit this list if names change.
const DEPARTMENTS = [
  { label: "Delhi", test: (v) => v.startsWith("delhi") },
  { label: "Mumbai", test: (v) => v.startsWith("mumbai") },
  { label: "Pune", test: (v) => v.startsWith("pune") },
  { label: "Other City", test: (v) => v === "other cities" },
  { label: "Any other enquiry", test: (v) => v === "any other query" },
  { label: "No department", test: (v) => v === "" },
];

const getDepartmentCounts = async (from, to) => {
  const [rows] = await pool.query(
    `SELECT TRIM(COALESCE(via, '')) AS via, COUNT(DISTINCT ${KEY("phone")}) AS n
       FROM ivr_call_logs
      WHERE ${MISSED_WHERE}
      GROUP BY TRIM(COALESCE(via, ''))`,
    [from, to],
  );

  const fixed = DEPARTMENTS.map((d) => ({ department: d.label, calls: 0 }));
  const extra = new Map();
  for (const r of rows) {
    const name = String(r.via);
    const v = name.toLowerCase().replace(/\s+/g, " ");
    const i = DEPARTMENTS.findIndex((d) => d.test(v));
    if (i >= 0) fixed[i].calls += Number(r.n);
    else extra.set(name, (extra.get(name) ?? 0) + Number(r.n));
  }
  const others = [...extra].map(([department, calls]) => ({ department, calls }));
  others.sort((a, b) => b.calls - a.calls);
  return [...fixed, ...others];
};

// ---- Total leads by city ----
// leads.city_id -> HRMS city table. Cities of the same zone are added together
// (zone 1 = Delhi NCR, zones 4 + 5 = Mumbai, zone 6 = Pune). Every other city is shown
// by its own name. Change zone ids here if you group differently.
const LEAD_GROUPS = [
  { label: "Delhi NCR", zoneIds: [1] },
  { label: "Mumbai", zoneIds: [4, 5] },
  { label: "Pune", zoneIds: [6] },
];

const getLeadCounts = async (from, to) => {
  // enquiryTime is IST. If it is empty, created_at (UTC) + 330 minutes is used.
  const t = "COALESCE(enquiryTime, DATE_ADD(created_at, INTERVAL 330 MINUTE))";
  const [rows] = await pool.query(
    `SELECT city_id, COUNT(*) AS n FROM leads
      WHERE ${t} >= ? AND ${t} < ?
      GROUP BY city_id`,
    [from, to],
  );

  let cityRows = [];
  try {
    [cityRows] = await hrmsPool.query(`SELECT id, city_name, zone_id FROM city`);
  } catch (e) {
    console.error("night report city lookup failed:", e.message); // report still works
  }
  const byId = new Map(cityRows.map((c) => [Number(c.id), c]));

  const groups = LEAD_GROUPS.map((g) => ({ ...g, leads: 0, cities: [] }));
  const others = new Map();
  let total = 0;

  for (const r of rows) {
    const n = Number(r.n);
    total += n;
    const c = byId.get(Number(r.city_id));
    const name = c?.city_name ?? "Unknown city";
    const g = c ? groups.find((x) => x.zoneIds.includes(Number(c.zone_id))) : null;
    if (g) {
      g.leads += n;
      g.cities.push({ city: name, leads: n });
    } else {
      others.set(name, (others.get(name) ?? 0) + n);
    }
  }

  groups.forEach((g) => g.cities.sort((a, b) => b.leads - a.leads));
  const rest = [...others]
    .map(([label, leads]) => ({ label, leads, cities: [] }))
    .sort((a, b) => b.leads - a.leads);

  return {
    total,
    rows: [...groups.map(({ label, leads, cities }) => ({ label, leads, cities })), ...rest],
  };
};

// GET /night-report                      -> today's default window
// GET /night-report?date=YYYY-MM-DD      -> default window of that report day
// GET /night-report?from=...&to=...      -> custom window
// add &sync=true to pull the latest calls from MyOperator first
export const getNightReport = asyncHandler(async (req, res) => {
  const { date, from, to, sync } = req.query;
  let window;
  const custom = Boolean(from || to);

  if (custom) {
    window = { from: parseIST(from), to: parseIST(to) };
    if (!window.from || !window.to) {
      throw new ApiError(400, "Select both From and To date and time");
    }
  } else {
    if (date && !isDate(date)) throw new ApiError(400, "date must be YYYY-MM-DD");
    window = defaultWindow(date || todayIST());
  }

  if (window.from >= window.to) throw new ApiError(400, "From must be before To");

  const spanMs =
    Date.parse(`${window.to.replace(" ", "T")}Z`) - Date.parse(`${window.from.replace(" ", "T")}Z`);
  if (spanMs > MAX_RANGE_DAYS * 86400000) {
    throw new ApiError(400, `Select ${MAX_RANGE_DAYS} days or less`);
  }

  const now = nowIST();
  let warning = null;

  if (sync === "true" && window.from < now) {
    try {
      await syncIvrLogs({ from: window.from, to: window.to < now ? window.to : now });
    } catch (e) {
      console.error("night report IVR sync failed:", e.message);
      warning = "Could not fetch the latest calls from MyOperator. Showing saved data.";
    }
  }

  // Total leads: by default the whole of today (00:00 - 23:59 IST), NOT the night window.
  // When a custom From/To is selected, leads follow that selected range.
  const leadDay = date || todayIST();
  const leadsRange = custom
    ? { from: window.from, to: window.to, today: false }
    : { from: `${leadDay} 00:00:00`, to: `${addDays(leadDay, 1)} 00:00:00`, today: leadDay === todayIST() };

  const [counts, cities, departments, leads] = await Promise.all([
    getCounts(window.from, window.to),
    getCityCounts(window.from, window.to),
    getDepartmentCounts(window.from, window.to),
    getLeadCounts(leadsRange.from, leadsRange.to),
  ]);

  res.json(
    new ApiResponse(
      200,
      {
        ...window,
        custom,
        counts,
        cities,
        departments,
        leads,
        leadsRange,
        generatedAt: now,
        inProgress: window.from <= now && now < window.to,
        warning,
      },
      "Report generated",
    ),
  );
});