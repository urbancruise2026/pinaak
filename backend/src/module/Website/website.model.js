// models/websiteGac.model.js

import { pool } from "../../config/mySqlDB.js";
import { buildAllowedCities } from "./website.service.js";

/** @typedef {import("./websiteGac.types.js").GacStats} GacStats */
/** @typedef {import("./websiteGac.types.js").GacStatKey} GacStatKey */

// ================= CITY HELPERS =================

// "global" leads are visible to everyone.
// "india" is kept only so old rows still work until the migration is run:
//   UPDATE website_gac   SET city='global' WHERE LOWER(TRIM(city))='india';
//   UPDATE trip_bookings SET city='global' WHERE LOWER(TRIM(city))='india';
const GLOBAL_CITIES = ["global", "india"];

// Value that gets saved in the DB: "India" -> "global", everything else untouched
// (not the same as normalizeCity in website.service.js, which maps gurugram -> gurgaon)
export const toStoredCity = (c) => {
  const v = String(c ?? "").trim();
  return v.toLowerCase() === "india" ? "global" : v;
};

/**
 * Builds the city WHERE clause.
 *  - returns null            => user has no access to the requested city
 *  - returns { sql: null }   => no restriction (admin + "all")
 *  - returns { sql, params } => "LOWER(TRIM(col)) IN (?, ?)"
 * Admin sees every city + global. Non-admin sees assigned cities + global.
 */
const buildCityScope = ({
  city,
  userCities = [],
  isAdmin = false,
  column = "city",
}) => {
  const wantsAll = !city || String(city).toLowerCase() === "all";

  if (isAdmin && wantsAll) return { sql: null, params: [] };

  const assigned = isAdmin
    ? []
    : buildAllowedCities(
        Array.isArray(userCities)
          ? userCities.filter((c) => typeof c === "string" && c.trim())
          : [],
      );
  const allowed = [...new Set([...assigned, ...GLOBAL_CITIES])];

  let list = allowed;

  if (!wantsAll) {
    const key = String(city).toLowerCase().trim();
    const selected = GLOBAL_CITIES.includes(key)
      ? GLOBAL_CITIES
      : buildAllowedCities([city]);

    // admin can open any city, normal user only their own
    list = isAdmin ? selected : selected.filter((c) => allowed.includes(c));
    if (list.length === 0) return null;
  }

  return {
    sql: `LOWER(TRIM(${column})) IN (${list.map(() => "?").join(", ")})`,
    params: list,
  };
};

// ================= CREATE WEBSITE GAC =================

export const createWebsiteGac = async ({ name, country_code, phone, city }) => {
  try {
    const storedCity = toStoredCity(city);

    const [result] = await pool.execute(
      `INSERT INTO website_gac
      (name, country_code, phone, city)
      VALUES (?, ?, ?, ?)`,
      [name, country_code, phone, storedCity],
    );

    return {
      id: result.insertId,
      name,
      country_code,
      phone,
      city: storedCity,
    };
  } catch (error) {
    throw new Error(`createWebsiteGac failed: ${error.message}`);
  }
};

// ================= GET ALL WEBSITE GAC (city + date filter) =================

// website_gac.created_at aur ivr_call_logs.call_time dono IST me hain -> koi timezone offset nahi.
// Enquiry se kitni der PEHLE ki IVR call ko bhi count karna hai (minutes).
// 0 = sirf enquiry ke baad ki calls.
const IVR_LOOKBACK_MIN = 10;

export const getAllWebsiteGac = async (
  city,
  userCities = [],
  date,
  isAdmin = false,
) => {
  try {
    const scope = buildCityScope({
      city,
      userCities,
      isAdmin,
      column: "g.city",
    });
    if (!scope) return [];

    // GAC phone  -> customers.customerPhone (last 10 digit match)
    // customer   -> leads (latest lead ka status)
    // GAC phone  -> ivr_call_logs.phone_key (last 10 digit) => agent/customer call counts
    let query = `
      SELECT
        g.id,
        g.name,
        g.country_code,
        g.phone,
        g.city,
        g.action,
        g.created_at,
        g.is_read,
        c.id AS customer_id,
        NULLIF(TRIM(CONCAT_WS(' ', c.firstName, c.middleName, c.lastName)), '') AS customer_name,
        l.id AS lead_id,
        l.status AS lead_status,
        CAST(COALESCE(ivr.agent_calls, 0) AS UNSIGNED)     AS agent_calls,
        CAST(COALESCE(ivr.agent_connected, 0) AS UNSIGNED) AS agent_connected,
        CAST(COALESCE(ivr.customer_calls, 0) AS UNSIGNED)  AS customer_calls,
        DATE_FORMAT(ivr.last_call_time, '%Y-%m-%dT%H:%i:%s') AS last_call_time
      FROM website_gac g

      -- har phone (last 10 digit) ka ek hi customer (latest id)
      LEFT JOIN (
        SELECT
          RIGHT(REPLACE(REPLACE(customerPhone, ' ', ''), '-', ''), 10) AS phone10,
          MAX(id) AS customer_id
        FROM customers
        WHERE customerPhone IS NOT NULL AND customerPhone <> ''
        GROUP BY phone10
      ) cm
        ON cm.phone10 = RIGHT(REPLACE(REPLACE(g.phone, ' ', ''), '-', ''), 10)
      LEFT JOIN customers c ON c.id = cm.customer_id

      -- us customer ki latest lead
      LEFT JOIN (
        SELECT customer_id, MAX(id) AS lead_id
        FROM leads
        GROUP BY customer_id
      ) lm ON lm.customer_id = c.id
      LEFT JOIN leads l ON l.id = lm.lead_id

      -- IVR calls (enquiry ke baad / lookback window ke andar)
      LEFT JOIN LATERAL (
        SELECT
          SUM(i.direction = 'outgoing')                              AS agent_calls,
          SUM(i.direction = 'outgoing' AND i.response = 'connected') AS agent_connected,
          SUM(i.direction = 'incoming')                              AS customer_calls,
          MAX(i.call_time)                                           AS last_call_time
        FROM ivr_call_logs i
        WHERE i.phone_key = RIGHT(REGEXP_REPLACE(g.phone, '[^0-9]', ''), 10) COLLATE utf8mb4_0900_ai_ci
          AND i.call_time >= DATE_SUB(g.created_at, INTERVAL ${IVR_LOOKBACK_MIN} MINUTE)
      ) ivr ON TRUE
    `;

    const conditions = [];
    const params = [];

    // ── City filter (admin: sab / user: assigned + global) ──
    if (scope.sql) {
      conditions.push(scope.sql);
      params.push(...scope.params);
    }

    // ── Date filter (YYYY-MM-DD) — "all" ya empty ho to koi date filter nahi ──
    if (date && date.toLowerCase() !== "all") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new Error("Invalid date format, use YYYY-MM-DD");
      }

      conditions.push(
        `g.created_at >= ? AND g.created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
      );
      params.push(date, date);
    }

    query += `${conditions.length ? ` WHERE ${conditions.join(" AND ")}` : ""} ORDER BY g.id DESC`;

    const [rows] = await pool.execute(query, params);

    return rows;
  } catch (error) {
    throw new Error(`getAllWebsiteGac failed: ${error.message}`);
  }
};

export const syncGacReadFromIvr = async () => {
  try {
    const [result] = await pool.execute(`
      UPDATE website_gac g
      SET g.is_read = 1
      WHERE (g.is_read = 0 OR g.is_read IS NULL)
        AND EXISTS (
          SELECT 1
          FROM ivr_call_logs i
          WHERE i.phone_key = RIGHT(REGEXP_REPLACE(g.phone, '[^0-9]', ''), 10) COLLATE utf8mb4_0900_ai_ci
            AND i.call_time >= DATE_SUB(g.created_at, INTERVAL ${IVR_LOOKBACK_MIN} MINUTE)
            AND (
              i.direction = 'incoming'
              OR (i.direction = 'outgoing' AND i.response = 'connected')
            )
        )
    `);
    return result.affectedRows;
  } catch (error) {
    throw new Error(`syncGacReadFromIvr failed: ${error.message}`);
  }
};

// ================= WEBSITE GAC STATS (last N days) =================

/** @type {GacStatKey[]} */
const STAT_KEYS = [
  "total",
  "read",
  "unread",
  "RFQ",
  "Lost",
  "Ringing",
  "Call back",
  "Other",
];

/**
 * UTC-safe date add: ("2026-12-08", -1) => "2026-12-07"
 * @param {string} dateStr
 * @param {number} n
 */
const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Aaj ki date IST me (server UTC ho tab bhi sahi din aaye)
const istToday = () =>
  new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

export const getWebsiteGacStats = async (
  userCities = [],
  date,
  days = 7,
  isAdmin = false,
) => {
  try {
    const span = Math.min(Math.max(Number(days) || 7, 2), 31);

    const anchor = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : istToday();

    const dates = Array.from({ length: span }, (_, i) =>
      addDays(anchor, i - (span - 1)),
    );

    const series = /** @type {GacStats["series"]} */ (
      Object.fromEntries(STAT_KEYS.map((k) => [k, new Array(span).fill(0)]))
    );

    // admin: sab cities, user: assigned + global
    const scope = buildCityScope({
      city: "all",
      userCities,
      isAdmin,
      column: "city",
    });
    if (!scope) return { dates, series };

    const query = `
      SELECT
        DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
        COUNT(*) AS total,
        SUM(CASE WHEN is_read = 1 THEN 1 ELSE 0 END) AS read_count,
        SUM(CASE WHEN is_read = 1 THEN 0 ELSE 1 END) AS unread_count,
        SUM(CASE WHEN action = 'RFQ' THEN 1 ELSE 0 END) AS rfq,
        SUM(CASE WHEN action = 'Lost' THEN 1 ELSE 0 END) AS lost,
        SUM(CASE WHEN action = 'Ringing' THEN 1 ELSE 0 END) AS ringing,
        SUM(CASE WHEN action = 'Call back' THEN 1 ELSE 0 END) AS call_back,
        SUM(CASE WHEN action = 'Other' THEN 1 ELSE 0 END) AS other
      FROM website_gac
      WHERE created_at >= ?
        AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
        ${scope.sql ? `AND ${scope.sql}` : ""}
      GROUP BY day
      ORDER BY day ASC
    `;

    const [rows] = await pool.execute(query, [
      dates[0],
      anchor,
      ...scope.params,
    ]);

    rows.forEach((r) => {
      const idx = dates.indexOf(r.day);
      if (idx === -1) return;

      series.total[idx] = Number(r.total);
      series.read[idx] = Number(r.read_count);
      series.unread[idx] = Number(r.unread_count);
      series.RFQ[idx] = Number(r.rfq);
      series.Lost[idx] = Number(r.lost);
      series.Ringing[idx] = Number(r.ringing);
      series["Call back"][idx] = Number(r.call_back);
      series.Other[idx] = Number(r.other);
    });

    return { dates, series };
  } catch (error) {
    throw new Error(`getWebsiteGacStats failed: ${error.message}`);
  }
};

// ================= PENDING (UNREAD) ENQUIRIES — reminder popup =================


// ================= PENDING (UNREAD) ENQUIRIES — reminder popup =================
// Sirf AAJ (IST) ki unread enquiries.
// website_gac.created_at IST me hai; trip_bookings.created_at UTC me hai (+330 min karna padta hai).

const pendingFor = async (table, cols, dateExpr, scope) => {
  const today = istToday();

  const where = [
    "(is_read = 0 OR is_read IS NULL)",
    `${dateExpr} >= ? AND ${dateExpr} < DATE_ADD(?, INTERVAL 1 DAY)`,
    ...(scope.sql ? [scope.sql] : []),
  ].join(" AND ");

  const params = [today, today, ...scope.params];

  const [[{ n }]] = await pool.execute(
    `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`,
    params,
  );

  const [items] = await pool.execute(
    `SELECT ${cols} FROM ${table} WHERE ${where} ORDER BY id DESC LIMIT 5`,
    params,
  );

  return { count: Number(n), items };
};

export const getPendingEnquiries = async (userCities = [], isAdmin = false) => {
  try {
    const scope = buildCityScope({
      city: "all",
      userCities,
      isAdmin,
      column: "city",
    });

    if (!scope) {
      return {
        gac: { count: 0, items: [] },
        gaq: { count: 0, items: [] },
      };
    }

    const [gac, gaq] = await Promise.all([
      pendingFor(
        "website_gac",
        "id, name, country_code, phone, city, created_at",
        "created_at",
        scope,
      ),
      pendingFor(
        "trip_bookings",
        "id, CONCAT_WS(' ', firstName, lastName) AS name, country_code, customerPhone AS phone, city, DATE_ADD(created_at, INTERVAL 330 MINUTE) AS created_at",
        "DATE_ADD(created_at, INTERVAL 330 MINUTE)",
        scope,
      ),
    ]);

    return { gac, gaq };
  } catch (error) {
    throw new Error(`getPendingEnquiries failed: ${error.message}`);
  }
};

// ================= HELPERS FOR TRIP BOOKING INSERT =================
// trip_bookings columns (from SHOW COLUMNS):
//   firstName varchar(100) NOT NULL, middleName varchar(100) NULL,
//   lastName varchar(100) NOT NULL (no default), customerPhone varchar(20) NOT NULL,
//   pickup_date / drop_date DATE NOT NULL, passengerTotal / baggageTotal INT NOT NULL

// mysql2 execute() throws on `undefined` -> always send null instead
const toText = (v, maxLen = null) => {
  if (v === undefined || v === null) return null;
  let out;
  if (Array.isArray(v))
    out = v.filter(Boolean).join(", "); // multi-select checkboxes
  else if (typeof v === "object") out = JSON.stringify(v);
  else out = String(v).trim();
  if (out === "") return null;
  if (maxLen && out.length > maxLen) out = out.slice(0, maxLen);
  return out;
};

// "Aman Kumar Singh" -> { firstName: "Aman", lastName: "Kumar Singh" }
// "Aman"             -> { firstName: "Aman", lastName: "" }
const splitFullName = (fullName) => {
  const parts = (toText(fullName) || "").split(/\s+/).filter(Boolean);
  const firstName = (parts.shift() || "").slice(0, 100);
  const lastName = parts.join(" ").slice(0, 100);
  return { firstName, lastName };
};

// DATE column -> "YYYY-MM-DD"
const toMySQLDate = (v) => {
  if (!v) return null;
  const str = String(v).trim();

  // Already "YYYY-MM-DD..." -> take the date part as-is (no timezone shift)
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // "DD-MM-YYYY" or "DD/MM/YYYY" (common Indian format)
  const dmy = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }

  // Anything else -> let JS parse it, format in IST
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
};

// INT NOT NULL column -> number ("10+", "5 bags", "" -> 10, 5, 0)
const toInt = (v) => {
  if (v === undefined || v === null) return 0;
  const n = parseInt(String(v).replace(/[^0-9]/g, ""), 10);
  return Number.isNaN(n) ? 0 : n;
};

export const createTripBookingModel = async (data) => {
  const { firstName, lastName } = splitFullName(data.full_name);

  const params = [
    firstName, // firstName  NOT NULL
    lastName, // lastName   NOT NULL ("" if single word)
    toText(data.phone, 20) ?? "", // customerPhone varchar(20) NOT NULL
    toText(data.country_code, 10) ?? "+91", // country_code
    toText(data.email, 200), // customerEmail (nullable)
    toText(data.trip_message), // message (nullable)
    toText(data.pickup_address) ?? "", // pickupAddress NOT NULL
    toMySQLDate(data.pickup_date), // pickup_date DATE NOT NULL
    toText(data.drop_address) ?? "", // dropAddress NOT NULL
    toMySQLDate(data.drop_date), // drop_date DATE NOT NULL
    toText(data.travel_itinerary), // itinerary (nullable)
    toInt(data.passengers), // passengerTotal INT NOT NULL
    toInt(data.baggages), // baggageTotal INT NOT NULL
    toText(data.vehicle_category, 50), // vehicle_category varchar(50)
    toText(data.vehicle_model, 100), // vehicle_model varchar(100)
    toStoredCity(toText(data.city, 100) ?? "global"), // city ("India" -> "global")
  ];

  try {
    const [result] = await pool.execute(
      `INSERT INTO trip_bookings
      (
        firstName,
        lastName,
        customerPhone,
        country_code,
        customerEmail,
        message,
        pickupAddress,
        pickup_date,
        dropAddress,
        drop_date,
        itinerary,
        passengerTotal,
        baggageTotal,
        vehicle_category,
        vehicle_model,
        city
      )
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      params,
    );

    return result.insertId;
  } catch (error) {
    // Log the real reason (Unknown column / Incorrect date / Data too long ...)
    console.error(
      "❌ createTripBookingModel failed:",
      error.code,
      error.sqlMessage || error.message,
      "| params:",
      JSON.stringify(params),
    );
    throw new Error(
      `createTripBookingModel failed: ${error.sqlMessage || error.message}`,
    );
  }
};

// ================= GET ALL TRIP BOOKINGS =================

export const getAllTripBookings = async (
  city,
  userCities = [],
  date,
  isAdmin = false,
) => {
  try {
    const scope = buildCityScope({ city, userCities, isAdmin, column: "city" });
    if (!scope) return [];

    let query = `
      SELECT
        id,
        firstName,
        middleName,
        lastName,
        customerPhone,
        country_code,
        customerEmail,
        message,
        pickupAddress,
        pickup_date,
        dropAddress,
        drop_date,
        itinerary,
        passengerTotal,
        baggageTotal,
        vehicle_category,
        vehicle_model,
        city,
        DATE_ADD(created_at, INTERVAL 330 MINUTE) AS created_at,
        is_read
      FROM trip_bookings
    `;

    const conditions = [];
    const params = [];

    // ── City filter (admin: sab / user: assigned + global) ──
    if (scope.sql) {
      conditions.push(scope.sql);
      params.push(...scope.params);
    }

    // ── Date filter (YYYY-MM-DD) — "all" ya empty ho to koi date filter nahi ──
    // created_at UTC me hai, display me +330 min (IST) kiya hai,
    // isliye filter bhi IST wali value par lagaya hai.
    if (date && date.toLowerCase() !== "all") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new Error("Invalid date format, use YYYY-MM-DD");
      }

      conditions.push(
        `DATE_ADD(created_at, INTERVAL 330 MINUTE) >= ?
         AND DATE_ADD(created_at, INTERVAL 330 MINUTE) < DATE_ADD(?, INTERVAL 1 DAY)`,
      );
      params.push(date, date);
    }

    query += `${conditions.length ? ` WHERE ${conditions.join(" AND ")}` : ""} ORDER BY id DESC`;

    const [rows] = await pool.execute(query, params);

    return rows;
  } catch (error) {
    throw new Error(`getAllTripBookings failed: ${error.message}`);
  }
};

// (GAC ka manual read ab use nahi hota — IVR se auto hota hai.
//  Export isliye rakha hai ki service file ka import na toote.)
export const markWebsiteGacAsRead = async (id) => {
  try {
    const [result] = await pool.execute(
      `
      UPDATE website_gac
      SET is_read = 1
      WHERE id = ?
      `,
      [id],
    );

    return result;
  } catch (error) {
    throw new Error(`markWebsiteGacAsRead failed: ${error.message}`);
  }
};

export const markTripBookingAsRead = async (id) => {
  try {
    const [result] = await pool.execute(
      `
      UPDATE trip_bookings
      SET is_read = 1
      WHERE id = ?
      `,
      [id],
    );

    return result;
  } catch (error) {
    throw new Error(`markTripBookingAsRead failed: ${error.message}`);
  }
};

const ALLOWED_ACTIONS = ["RFQ", "Lost", "Ringing", "Call back", "Other"];

export const updateWebsiteGacAction = async (
  id,
  action,
  userCities = [],
  isAdmin = false,
) => {
  try {
    if (!ALLOWED_ACTIONS.includes(action)) {
      throw new Error(
        `Invalid action. Allowed values: ${ALLOWED_ACTIONS.join(", ")}`,
      );
    }

    const scope = buildCityScope({
      city: "all",
      userCities,
      isAdmin,
      column: "g.city",
    });

    // Action always changes.
    // is_read becomes 1 ONLY if this enquiry's customer (phone match, latest customer)
    // has a lead with a status. Otherwise is_read is left as it is (IVR decides).
    const [result] = await pool.execute(
      `
      UPDATE website_gac g
      SET
        g.action = ?,
        g.is_read = IF(
          EXISTS (
            SELECT 1
            FROM leads l
            WHERE l.customer_id = (
                SELECT MAX(c.id)
                FROM customers c
                WHERE c.customerPhone IS NOT NULL AND c.customerPhone <> ''
                  AND RIGHT(REPLACE(REPLACE(c.customerPhone, ' ', ''), '-', ''), 10)
                    = RIGHT(REPLACE(REPLACE(g.phone, ' ', ''), '-', ''), 10)
              )
              AND l.status IS NOT NULL AND l.status <> ''
          ),
          1,
          g.is_read
        )
      WHERE g.id = ?
        ${scope.sql ? `AND ${scope.sql}` : ""}
      `,
      [action, id, ...scope.params],
    );

    // is_read after the update, so the UI can show the right status right away
    let is_read = null;
    if (result.affectedRows > 0) {
      const [[row]] = await pool.execute(
        `SELECT is_read FROM website_gac WHERE id = ?`,
        [id],
      );
      is_read = row ? Number(row.is_read) : null;
    }

    return { ...result, is_read };
  } catch (error) {
    throw new Error(`updateWebsiteGacAction failed: ${error.message}`);
  }
};