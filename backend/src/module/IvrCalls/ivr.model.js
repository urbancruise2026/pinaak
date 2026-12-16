import { hrmsPool, pool } from "../../config/mySqlDB.js";
import { countedMinutes, getShiftInfo, isShiftEndRow } from "./ivr.shiftinfo.js";
import { WORK_START, WORK_END, SUNDAY_START, SUNDAY_END } from "./ivr.constants.js";
import { normalizePhone, nowIST } from "./ivr.utils.js";

// All DATETIME columns are IST wall-clock. Never use NOW() for them (the DB
// session is forced to UTC) - pass IST strings from ivr.utils.js instead.
const FMT = "%Y-%m-%d %H:%i:%s";
const fmt = (col) => `DATE_FORMAT(${col}, '${FMT}')`;


let phoneKeyCol = null;
export const phoneKey = async () => {
  if (phoneKeyCol) return phoneKeyCol;
  try {
    const [r] = await pool.query(
      `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ivr_call_logs' AND COLUMN_NAME = 'phone_key'`,
    );
    phoneKeyCol = Number(r?.[0]?.n) > 0 ? "phone_key" : "phone";
  } catch {
    phoneKeyCol = "phone";
  }
  return phoneKeyCol;
};

// SUM()/COALESCE(SUM()) come back from mysql2 as DECIMAL strings ("5").
// Convert every numeric-looking value to a real number for the API.
const numberify = (row) =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) && /^-?\d+(\.\d+)?$/.test(v)
        ? Number(v)
        : v,
    ]),
  );

// SQL boolean: is this call inside working hours? Sunday (DAYOFWEEK = 1) has
// its own shorter window. Only trusted constants are inlined.
const workingSql = (col) =>
  `((DAYOFWEEK(${col}) = 1 AND TIME(${col}) BETWEEN '${SUNDAY_START}' AND '${SUNDAY_END}')
     OR (DAYOFWEEK(${col}) <> 1 AND TIME(${col}) BETWEEN '${WORK_START}' AND '${WORK_END}'))`;

const PRESALES_ROLE_SQL = `(
  LOWER(r.role_name) LIKE '%presale%'
  OR LOWER(r.role_name) LIKE '%pre-sale%'
  OR LOWER(r.role_name) LIKE '%pre sale%'
)`;

const addDaysStr = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

/* ------------------------------------------------------------------ */
/* Filters                                                            */
/* ------------------------------------------------------------------ */

// Shared WHERE builder for call_logs alias `c`.
const buildCallFilters = ({
  from,
  to,
  agent,
  direction,
  response,
  hours,
  search,
  timeFrom,
  timeTo,
  department,
}) => {
  // Overnight window (e.g. 21:30 -> 10:00): one night belongs to its START date.
  const overnight = Boolean(timeFrom && timeTo && timeFrom > timeTo);
  const lastNight = overnight ? (to > from ? addDaysStr(to, -1) : from) : null;
  const where = ["c.call_time BETWEEN ? AND ?"];
  const params = [`${from} 00:00:00`, `${overnight ? addDaysStr(lastNight, 1) : to} 23:59:59`];

  if (direction) {
    where.push("c.direction = ?");
    params.push(direction);
  }
  if (response) {
    where.push("c.response = ?");
    params.push(response);
  }
  if (hours === "working") {
    where.push(workingSql("c.call_time"));
  } else if (hours === "non_working") {
    where.push(`NOT ${workingSql("c.call_time")}`);
  }
  // custom time-of-day window (HH:MM, IST); from > to wraps past midnight
  if (timeFrom && timeTo) {
    if (timeFrom <= timeTo) {
      where.push("TIME(c.call_time) BETWEEN ? AND ?");
      params.push(`${timeFrom}:00`, `${timeTo}:59`);
    } else {
      where.push("(TIME(c.call_time) >= ? OR TIME(c.call_time) <= ?)");
      params.push(`${timeFrom}:00`, `${timeTo}:59`);
      // the night a call belongs to = its date, or the day before for the morning part
      where.push("DATE(IF(TIME(c.call_time) >= ?, c.call_time, DATE_SUB(c.call_time, INTERVAL 1 DAY))) BETWEEN ? AND ?");
      params.push(`${timeFrom}:00`, from, lastNight);
    }
  } else if (timeFrom) {
    where.push("TIME(c.call_time) >= ?");
    params.push(`${timeFrom}:00`);
  } else if (timeTo) {
    where.push("TIME(c.call_time) <= ?");
    params.push(`${timeTo}:59`);
  }
  if (department) {
    where.push("c.via = ?");
    params.push(department);
  }
  if (agent) {
    where.push(
      "EXISTS (SELECT 1 FROM ivr_call_agents a WHERE a.call_uid = c.uid AND a.agent_name = ?)",
    );
    params.push(agent);
  }
  const phone = normalizePhone(search);
  if (phone) {
    where.push("c.phone LIKE ?");
    params.push(`%${phone}%`);
  }

  return { where, params };
};

/* ------------------------------------------------------------------ */
/* Sync                                                               */
/* ------------------------------------------------------------------ */

export const getLatestCallTime = async () => {
  const [rows] = await pool.query(
    `SELECT ${fmt("MAX(call_time)")} AS latest FROM ivr_call_logs`,
  );
  return rows[0]?.latest || null;
};

// Bulk upsert one page of normalized calls + their agent rows.
export const upsertCalls = async (calls) => {
  if (!calls.length) return 0;

  const values = calls.map((c) => [
    c.uid,
    c.source,
    c.callType,
    c.phone,
    c.countryCode ?? null,
    c.callTime,
    c.via,
    c.direction,
    c.response,
    c.missedBy,
    c.receivedBy,
    c.transferredTo,
    c.durationSec,
    c.recordingFile,
    c.rawJson,
  ]);

  await pool.query(
    `INSERT INTO ivr_call_logs
       (uid, source, call_type, phone, country_code, call_time, via, direction, response,
        missed_by, received_by, transferred_to, duration_sec, recording_file, raw_json)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       phone = VALUES(phone),
       country_code = COALESCE(VALUES(country_code), country_code),
       call_time = VALUES(call_time),
       direction = VALUES(direction),
       source = VALUES(source),
       call_type = VALUES(call_type),
       response = VALUES(response),
       via = VALUES(via),
       missed_by = VALUES(missed_by),
       received_by = VALUES(received_by),
       transferred_to = VALUES(transferred_to),
       duration_sec = VALUES(duration_sec),
       recording_file = VALUES(recording_file),
       raw_json = VALUES(raw_json)`,
    [values],
  );

  // Agent rows are derived data: rebuild them for the uids in this page.
  const uids = calls.map((c) => c.uid);
  await pool.query(`DELETE FROM ivr_call_agents WHERE call_uid IN (?)`, [uids]);

  const agentRows = [];
  for (const c of calls) {
    for (const n of c.missedAgents) agentRows.push([c.uid, n, "missed"]);
    for (const n of c.receivedAgents) agentRows.push([c.uid, n, "received"]);
    for (const n of c.transferredAgents) agentRows.push([c.uid, n, "transferred"]);
  }
  if (agentRows.length) {
    await pool.query(
      `INSERT IGNORE INTO ivr_call_agents (call_uid, agent_name, role) VALUES ?`,
      [agentRows],
    );
  }

  return calls.length;
};

/* ------------------------------------------------------------------ */
/* Agents (MyOperator name -> HRMS staff)                              */
/* ------------------------------------------------------------------ */

// Presales staff from HRMS (used for the mapping dropdown).
export const getPresalesStaff = async () => {
  const [rows] = await hrmsPool.query(
    `SELECT
       u.id,
       TRIM(CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name)) AS name,
       u.alias_name AS aliasName,
       u.short_name AS shortName
     FROM uc_staff u
     LEFT JOIN roles r ON r.id = u.role_id
     WHERE u.is_active = 1 AND ${PRESALES_ROLE_SQL}
     ORDER BY name`,
  );
  return rows;
};

// Unique match on alias / short / first name (presales only), else null.
const autoMatchStaff = async (ivrName) => {
  const key = String(ivrName).trim().toLowerCase();
  const [rows] = await hrmsPool.query(
    `SELECT
       u.id,
       TRIM(CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name)) AS name
     FROM uc_staff u
     LEFT JOIN roles r ON r.id = u.role_id
     WHERE u.is_active = 1 AND ${PRESALES_ROLE_SQL}
       AND (LOWER(u.alias_name) = ? OR LOWER(u.short_name) = ? OR LOWER(u.first_name) = ?)`,
    [key, key, key],
  );
  return rows.length === 1 ? rows[0] : null;
};

// Register unseen MyOperator agent names; auto-link when the match is unique.
export const ensureAgents = async (names) => {
  const unique = [...new Set(names)].filter(Boolean);
  if (!unique.length) return;

  const [existing] = await pool.query(
    `SELECT ivr_name FROM ivr_agents WHERE ivr_name IN (?)`,
    [unique],
  );
  const known = new Set(existing.map((r) => r.ivr_name));

  for (const name of unique) {
    if (known.has(name)) continue;
    let staff = null;
    try {
      staff = await autoMatchStaff(name);
    } catch (err) {
      console.error("ivr autoMatchStaff error:", err.message);
    }
    const [ins] = await pool.query(
      `INSERT IGNORE INTO ivr_agents (ivr_name, staff_id, staff_name) VALUES (?, ?, ?)`,
      [name, staff?.id ?? null, staff?.name ?? null],
    );
    if (ins.insertId && staff?.id) await addLoginMap(staff.id, ins.insertId);
  }
};

export const listAgents = async () => {
  const [rows] = await pool.query(
    `SELECT id, ivr_name AS ivrName, staff_id AS staffId, staff_name AS staffName,
            is_active AS isActive, myoperator_uuid AS myoperatorUuid
       FROM ivr_agents ORDER BY ivr_name`,
  );
  return rows;
};

export const updateAgent = async (id, { staffId, staffName, isActive }) => {
  const [result] = await pool.query(
    `UPDATE ivr_agents
        SET staff_id = ?, staff_name = ?, is_active = COALESCE(?, is_active)
      WHERE id = ?`,
    [staffId ?? null, staffName ?? null, isActive === undefined ? null : isActive ? 1 : 0, id],
  );
  if (staffId && result.affectedRows > 0) await addLoginMap(staffId, id);
  return result.affectedRows > 0;
};

/* ------------------------------------------------------------------ */
/* Reports                                                            */
/* ------------------------------------------------------------------ */

/* ------------------- customer / lead matching ------------------- */

const last10 = (v) => String(v ?? "").replace(/\D/g, "").slice(-10);
const SQL_DIGITS = (col) => `RIGHT(REGEXP_REPLACE(IFNULL(${col}, ''), '[^0-9]', ''), 10)`;

// Match each row's phone with customers.customerPhone / alternatePhone (last 10
// digits) and attach the customer's name plus the latest lead's status,
// remarks and (when LOST) lost reason. Same database as the IVR tables.
// Adds `contact` = null | { customerId, name, leadId, leadStatus, remarks, lostReason, leadDate }.
export const attachContacts = async (rows) => {
  const keys = [...new Set(rows.map((r) => last10(r.phone)).filter((k) => k.length === 10))];
  if (keys.length === 0) return rows.map((r) => ({ ...r, contact: null }));

  const [custs] = await pool.query(
    `SELECT id, firstName, middleName, lastName,
            ${SQL_DIGITS("customerPhone")} AS p1,
            ${SQL_DIGITS("alternatePhone")} AS p2
       FROM customers
      WHERE ${SQL_DIGITS("customerPhone")} IN (?) OR ${SQL_DIGITS("alternatePhone")} IN (?)
      ORDER BY id`,
    [keys, keys],
  );

  // newest customer wins when a number is saved on more than one
  const byPhone = new Map();
  for (const c of custs) {
    if (c.p1) byPhone.set(c.p1, c);
    if (c.p2 && !byPhone.has(c.p2)) byPhone.set(c.p2, c);
  }

  const customerIds = [...new Set([...byPhone.values()].map((c) => c.id))];
  const leadByCustomer = new Map();
  if (customerIds.length) {
    const [leads] = await pool.query(
      `SELECT l.customer_id, l.id, l.status, l.remarks, l.lost_reason, l.lostReasonDetails, l.created_at
         FROM leads l
         JOIN (SELECT customer_id, MAX(id) AS mid FROM leads WHERE customer_id IN (?) GROUP BY customer_id) m
           ON m.mid = l.id`,
      [customerIds],
    );
    for (const l of leads) leadByCustomer.set(Number(l.customer_id), l);
  }

  // "Other enquiries" (job / vendor / company ... calls): newest per number.
  const enquiryByPhone = new Map();
  try {
    const [enq] = await pool.query(
      `SELECT first_name, last_name, call_type, call_type_other, purpose, action, action_other, remarks, created_at,
              ${SQL_DIGITS("phone")} AS p
         FROM other_enquiries
        WHERE ${SQL_DIGITS("phone")} IN (?)
        ORDER BY id`,
      [keys],
    );
    for (const e of enq) enquiryByPhone.set(e.p, e); // later (newer) rows overwrite
  } catch (e) {
    console.error("other_enquiries lookup failed:", e.message); // never breaks the report
  }

  return rows.map((r) => {
    const key = last10(r.phone);
    const c = byPhone.get(key);
    const e = enquiryByPhone.get(key);
    const enquiry = e
      ? {
          callType: e.call_type === "OTHER" && e.call_type_other ? e.call_type_other : e.call_type,
          purpose: e.purpose ?? null,
          action: e.action === "OTHER" && e.action_other ? e.action_other : e.action,
          remarks: e.remarks ?? null,
          date: e.created_at ? new Date(e.created_at).toISOString() : null,
        }
      : null;
    const eName = e ? [e.first_name, e.last_name].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ") : "";
    if (!c) {
      if (!enquiry) return { ...r, contact: null };
      return {
        ...r,
        contact: { customerId: null, name: eName || null, leadId: null, leadStatus: null, remarks: null, lostReason: null, leadDate: null, enquiry },
      };
    }
    const l = leadByCustomer.get(Number(c.id));
    const name = [c.firstName, c.middleName, c.lastName].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ");
    const isLost = String(l?.status ?? "").toUpperCase() === "LOST";
    return {
      ...r,
      contact: {
        enquiry,
        customerId: Number(c.id),
        name: name || null,
        leadId: l ? Number(l.id) : null,
        leadStatus: l?.status ?? null,
        remarks: l?.remarks ?? null,
        lostReason: isLost ? l.lost_reason || l.lostReasonDetails || null : null,
        leadDate: l?.created_at ? new Date(l.created_at).toISOString() : null,
      },
    };
  });
};

// phone (last 10 digits) -> status of the customer's latest lead, one row per phone.
const LEAD_BY_PHONE = `(
  SELECT k.p, SUBSTRING_INDEX(GROUP_CONCAT(l.status ORDER BY l.id DESC SEPARATOR ','), ',', 1) AS status
    FROM (
      SELECT id, ${SQL_DIGITS("customerPhone")} AS p FROM customers
      UNION ALL
      SELECT id, ${SQL_DIGITS("alternatePhone")} AS p FROM customers
    ) k
    JOIN leads l ON l.customer_id = k.id
   WHERE k.p <> ''
   GROUP BY k.p
) lm ON lm.p COLLATE utf8mb4_unicode_ci = RIGHT(c.phone, 10) COLLATE utf8mb4_unicode_ci`;

const CALL_SORT = {
  date: "c.call_time",
  direction: "c.direction",
  response: "c.response",
  department: "c.via",
  receivedBy: "c.received_by",
  missedBy: "c.missed_by",
  lead: "lm.status",
};

export const getCalls = async (filters, { page, limit, sort, order }) => {
  const { where, params } = buildCallFilters(filters);
  const offset = (page - 1) * limit;
  const w = where.join(" AND ");

  const col = CALL_SORT[sort] ?? CALL_SORT.date;
  const dir = String(order).toLowerCase() === "asc" ? "ASC" : "DESC";
  // empty values always last, newest first inside equal values
  const orderBy = col === "c.call_time" ? `c.call_time ${dir}` : `${col} IS NULL, ${col} = '', ${col} ${dir}, c.call_time DESC`;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM ivr_call_logs c WHERE ${w}`, params);

  // boxes above the table: all / pending / connected / with a lead (whole filtered set)
  const [statRows] = await pool.query(
    `SELECT lm.status AS leadStatus,
            COALESCE(SUM(c.response = 'connected'), 0) AS connected,
            COALESCE(SUM(c.response <> 'connected'), 0) AS pending
       FROM ivr_call_logs c
       LEFT JOIN ${LEAD_BY_PHONE}
      WHERE ${w}
      GROUP BY lm.status`,
    params,
  );
  const stats = { total: 0, pending: 0, connected: 0, withLead: 0, leadByStatus: [] };
  for (const r of statRows) {
    const conn = Number(r.connected);
    const pend = Number(r.pending);
    stats.connected += conn;
    stats.pending += pend;
    stats.total += conn + pend;
    if (r.leadStatus) {
      stats.withLead += conn + pend;
      stats.leadByStatus.push({ status: String(r.leadStatus).toUpperCase(), count: conn + pend });
    }
  }
  stats.leadByStatus.sort((x, y) => y.count - x.count);

  const [rows] = await pool.query(
    `SELECT
       c.uid,
       c.phone,
       COALESCE(c.country_code, '91') AS countryCode,
       ${fmt("c.call_time")} AS callTime,
       c.via,
       c.direction,
       c.response,
       c.missed_by AS missedBy,
       c.received_by AS receivedBy,
       c.transferred_to AS transferredTo,
       c.duration_sec AS durationSec,
       c.recording_file AS recordingFile,
       ${workingSql("c.call_time")} AS isWorkingHours
     FROM ivr_call_logs c
     ${col === "lm.status" ? `LEFT JOIN ${LEAD_BY_PHONE}` : ""}
     WHERE ${w}
     ORDER BY ${orderBy}
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params,
  );

  return { total, stats, rows: await attachContacts(rows) };
};

export const getSummary = async (filters) => {
  const K = await phoneKey();
  const { where, params } = buildCallFilters(filters);
  const w = where.join(" AND ");

  const [[totals]] = await pool.query(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(c.direction = 'incoming'), 0) AS incoming,
       COALESCE(SUM(c.direction = 'outgoing'), 0) AS outgoing,
       COALESCE(SUM(c.direction = 'incoming' AND c.response = 'connected'), 0) AS incomingConnected,
       COALESCE(SUM(c.direction = 'incoming' AND c.response = 'missed'
                    AND c.missed_by IS NOT NULL AND c.missed_by <> ''), 0) AS incomingMissedByAgent,
       COALESCE(SUM(c.direction = 'incoming' AND c.response = 'missed'
                    AND (c.missed_by IS NULL OR c.missed_by = '')), 0) AS droppedInIvr,
       COALESCE(SUM(c.direction = 'incoming' AND c.response = 'voicemail'), 0) AS voicemail,
       COALESCE(SUM(c.direction = 'outgoing' AND c.response = 'connected'), 0) AS outgoingConnected,
       COALESCE(SUM(c.direction = 'outgoing' AND c.response <> 'connected'), 0) AS outgoingNotConnected,
       COALESCE(SUM(CASE WHEN c.response = 'connected' THEN c.duration_sec ELSE 0 END), 0) AS talkSec,
       COALESCE(SUM(${workingSql("c.call_time")}), 0) AS workingHoursCalls,
       COALESCE(SUM(NOT ${workingSql("c.call_time")}), 0) AS nonWorkingHoursCalls
     FROM ivr_call_logs c
     WHERE ${w}`,
    params,
  );

  // Agent-wise: "received" row on an outgoing call = agent's outbound call
  // connected; "missed" row on an outgoing call = outbound attempt failed.
  const [agents] = await pool.query(
    `SELECT
       a.agent_name AS agentName,
       COALESCE(SUM(a.role = 'received' AND c.direction = 'incoming'), 0) AS incomingAnswered,
       -- the call rang this agent and nobody answered it (a call that rang
       -- several agents counts once for each of them)
       COALESCE(COUNT(DISTINCT CASE WHEN a.role = 'missed' AND c.direction = 'incoming'
                                     AND c.response <> 'connected' THEN c.uid END), 0) AS incomingUnanswered,
       COALESCE(SUM(a.role = 'received' AND c.direction = 'outgoing'), 0) AS outgoingConnected,
       COALESCE(SUM(a.role = 'missed'   AND c.direction = 'outgoing'), 0) AS outgoingNotConnected,
       COALESCE(SUM(CASE WHEN a.role = 'received' THEN c.duration_sec ELSE 0 END), 0) AS talkSec
     FROM ivr_call_agents a
     JOIN ivr_call_logs c ON c.uid = a.call_uid
     WHERE ${w} AND a.role IN ('missed','received')
     GROUP BY a.agent_name
     ORDER BY a.agent_name`,
    params,
  );

  // Calls that never reached any agent (dropped in IVR, voicemail, ...).
  // Together with the agent rows these make up the Total row.
  const [[unassigned]] = await pool.query(
    `SELECT
       COALESCE(SUM(c.direction = 'incoming' AND c.response = 'connected'), 0) AS incomingAnswered,
       COALESCE(SUM(c.direction = 'incoming' AND c.response <> 'connected'), 0) AS incomingUnanswered,
       COALESCE(SUM(c.direction = 'outgoing' AND c.response = 'connected'), 0) AS outgoingConnected,
       COALESCE(SUM(c.direction = 'outgoing' AND c.response <> 'connected'), 0) AS outgoingNotConnected,
       COALESCE(SUM(CASE WHEN c.response = 'connected' THEN c.duration_sec ELSE 0 END), 0) AS talkSec
     FROM ivr_call_logs c
     WHERE ${w}
       AND NOT EXISTS (SELECT 1 FROM ivr_call_agents a
                        WHERE a.call_uid = c.uid AND a.role IN ('missed','received'))`,
    params,
  );

  // Unanswered incoming calls: how many got connected later (same logic as
  // the Missed calls board) and how many are still pending.
  const [[fu]] = await pool.query(
    `SELECT
       COALESCE(SUM(t.resolved), 0) AS resolved,
       COALESCE(SUM(1 - t.resolved), 0) AS pending
     FROM (
       SELECT (
         COALESCE(f.status = 'connected', 0)
         OR EXISTS (SELECT 1 FROM ivr_call_logs x WHERE x.${K} = c.${K} AND x.direction = 'incoming'
                      AND x.response = 'connected' AND x.call_time > c.call_time)
         OR EXISTS (SELECT 1 FROM ivr_call_logs x WHERE x.${K} = c.${K} AND x.direction = 'outgoing'
                      AND x.response = 'connected' AND x.call_time > c.call_time)
       ) AS resolved
       FROM ivr_call_logs c
       LEFT JOIN ivr_missed_followups f ON f.call_uid = c.uid
       WHERE ${w} AND c.direction = 'incoming' AND c.response IN ('missed','voicemail')
     ) t`,
    params,
  );

  // Calls per hour of day (0-23) and direction for the charts:
  // total and not-connected (= missed / voicemail / outgoing not connected).
  const [hourRows] = await pool.query(
    `SELECT HOUR(c.call_time) AS h, c.direction AS direction, COUNT(*) AS total,
            COALESCE(SUM(c.response <> 'connected'), 0) AS notConnected
       FROM ivr_call_logs c
      WHERE ${w} AND c.direction IN ('incoming', 'outgoing')
      GROUP BY HOUR(c.call_time), c.direction`,
    params,
  );
  // Unanswered incoming calls per department (IVR route): dropped in IVR,
  // missed by agent, voicemail.
  const [deptRows] = await pool.query(
    `SELECT
       COALESCE(NULLIF(c.via, ''), 'No department') AS department,
       COUNT(*) AS total,
       COALESCE(SUM(c.response = 'missed' AND (c.missed_by IS NULL OR c.missed_by = '')), 0) AS droppedInIvr,
       COALESCE(SUM(c.response = 'missed' AND c.missed_by IS NOT NULL AND c.missed_by <> ''), 0) AS missedByAgent,
       COALESCE(SUM(c.response = 'voicemail'), 0) AS voicemail
     FROM ivr_call_logs c
     WHERE ${w} AND c.direction = 'incoming' AND c.response <> 'connected'
     GROUP BY department
     ORDER BY total DESC`,
    params,
  );

  const zero = () => Array.from({ length: 24 }, () => 0);
  const hourly = { incoming: { total: zero(), missed: zero() }, outgoing: { total: zero(), missed: zero() } };
  for (const r of hourRows) {
    const d = hourly[r.direction];
    if (!d) continue;
    d.total[Number(r.h)] = Number(r.total);
    d.missed[Number(r.h)] = Number(r.notConnected);
  }
  const unansweredByHour = hourly.incoming.missed;

  const t = numberify(totals);
  return {
    totals: {
      ...t,
      unansweredResolved: Number(fu.resolved),
      unansweredPending: Number(fu.pending),
    },
    unansweredByHour,
    hourly,
    unassigned: numberify(unassigned),
    unansweredByDepartment: deptRows.map(({ department, ...rest }) => ({ department, ...numberify(rest) })),
    agents: agents.map(({ agentName, ...rest }) => ({ agentName, ...numberify(rest) })),
  };
};

// Incoming missed / voicemail calls with AUTOMATIC follow-up tracking.
// For every missed call we look at later calls to/from the same number:
//   customerCalls/customerConnected = the customer called us again (from this call on)
//   ourAttempts/ourConnected        = our agents called the customer back
// Effective status: green if any later call to/from the number connected (or
// someone marked it connected), orange if we tried (or a manual attempt/trying),
// else red. Manual "connected" still overrides.
export const getMissedCalls = async (
  { from, to, agent, hours, search, timeFrom, timeTo, department, status, droppedInIvr },
  { page, limit },
  nowStr,
) => {
  const K = await phoneKey();
  const base = buildCallFilters({ from, to, agent, hours, search, timeFrom, timeTo, department });
  const where = [
    ...base.where,
    "c.direction = 'incoming'",
    "c.response IN ('missed','voicemail')",
  ];
  const params = [...base.params];
  if (droppedInIvr === true) where.push("(c.missed_by IS NULL OR c.missed_by = '')");
  if (droppedInIvr === false) where.push("(c.missed_by IS NOT NULL AND c.missed_by <> '')");

  const later = (dir, connectedOnly) =>
    `FROM ivr_call_logs x WHERE x.${K} = c.${K} AND x.direction = '${dir}'
       AND x.call_time ${dir === "incoming" && !connectedOnly ? ">=" : ">"} c.call_time
       ${connectedOnly ? "AND x.response = 'connected'" : ""}`;

  const cte = `
    WITH base AS (
      SELECT
        c.uid, c.phone, c.${K} AS phoneKey, COALESCE(c.country_code, '91') AS countryCode, c.call_time AS ct,
        ${fmt("c.call_time")} AS callTime,
        c.via, c.response, c.missed_by AS missedBy, c.duration_sec AS durationSec,
        (c.missed_by IS NULL OR c.missed_by = '') AS droppedInIvr,
        f.status AS manualStatus, f.note, f.updated_by_name AS updatedByName,
        ${fmt("f.updated_at")} AS updatedAt,
        (SELECT COUNT(*) FROM ivr_followup_attempts t WHERE t.call_uid = c.uid) AS manualAttempts,
        (SELECT COUNT(*) ${later("incoming", false)}) AS customerCalls,
        (SELECT COUNT(*) ${later("incoming", true)}) AS customerConnected,
        (SELECT ${fmt("MIN(x.call_time)")} ${later("incoming", true)}) AS customerConnectedAt,
        (SELECT COUNT(*) ${later("outgoing", false)}) AS ourAttempts,
        (SELECT COUNT(*) ${later("outgoing", true)}) AS ourConnected,
        (SELECT ${fmt("MIN(x.call_time)")} ${later("outgoing", true)}) AS ourConnectedAt
      FROM ivr_call_logs c
      LEFT JOIN ivr_missed_followups f ON f.call_uid = c.uid
      WHERE ${where.join(" AND ")}
    ),
    eff0 AS (
      SELECT base.*,
        CASE
          WHEN manualStatus = 'connected' OR customerConnected > 0 OR ourConnected > 0 THEN 'connected'
          WHEN ourAttempts > 0 OR manualAttempts > 0 OR manualStatus = 'trying' THEN 'trying'
          ELSE 'missed'
        END AS followupStatus
      FROM base
    ),
    -- one row per number: its latest missed call + how many times it called (Nx)
    eff AS (
      SELECT t.* FROM (
        SELECT eff0.*,
               COUNT(*) OVER (PARTITION BY phoneKey) AS repeatCount,
               ${fmt("MIN(ct) OVER (PARTITION BY phoneKey)")} AS firstCallTime,
               ROW_NUMBER() OVER (PARTITION BY phoneKey ORDER BY ct DESC, uid DESC) AS rn
          FROM eff0
      ) t WHERE t.rn = 1
    )`;

  const [[counts]] = await pool.query(
    `${cte}
     SELECT
       COALESCE(SUM(followupStatus = 'missed'), 0)    AS missed,
       COALESCE(SUM(followupStatus = 'trying'), 0)    AS trying,
       COALESCE(SUM(followupStatus = 'connected'), 0) AS connected
     FROM eff`,
    params,
  );
  // converted = missed calls whose number belongs to a customer who has a lead
  const [leadRows] = await pool.query(
    `${cte}
     SELECT lm.status AS leadStatus, COUNT(*) AS n
       FROM eff c
       JOIN ${LEAD_BY_PHONE}
      GROUP BY lm.status`,
    params,
  );
  const leadByStatus = leadRows
    .map((r) => ({ status: String(r.leadStatus ?? "").toUpperCase(), count: Number(r.n) }))
    .filter((r) => r.status)
    .sort((a, b) => b.count - a.count);
  const numCounts = numberify(counts);
  numCounts.converted = leadByStatus.reduce((a, r) => a + r.count, 0);
  numCounts.leadByStatus = leadByStatus;
  // "pending" = missed + trying, "connected" = completed
  const pendingCount = numCounts.missed + numCounts.trying;
  numCounts.pending = pendingCount;
  const total = status === "pending" ? pendingCount : status ? numCounts[status] : pendingCount + numCounts.connected;

  const offset = (page - 1) * limit;
  const [rows] = await pool.query(
    `${cte}
     SELECT eff.* FROM eff
     ${status === "pending" ? "WHERE followupStatus IN ('missed','trying')" : status ? "WHERE followupStatus = ?" : ""}
     ORDER BY ct DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    status && status !== "pending" ? [...params, status] : params,
  );

  // Per missed agent: were they on a break, or on another call, at that moment?
  const states = {};
  const uids = rows.filter((r) => r.missedBy).map((r) => r.uid);
  if (uids.length) {
    const [busy] = await pool.query(
      `SELECT m.call_uid AS callUid, m.agent_name AS agent, o.direction,
              ${fmt("o.call_time")} AS startedAt, o.duration_sec AS durationSec
         FROM ivr_call_agents m
         JOIN ivr_call_logs c ON c.uid = m.call_uid
         JOIN ivr_call_agents oa ON oa.agent_name = m.agent_name AND oa.role = 'received'
         JOIN ivr_call_logs o ON o.uid = oa.call_uid AND o.uid <> c.uid
              AND o.response = 'connected' AND o.call_time <= c.call_time
              AND DATE_ADD(o.call_time, INTERVAL o.duration_sec SECOND) >= c.call_time
        WHERE m.call_uid IN (?) AND m.role = 'missed'`,
      [uids],
    );
    const [brk] = await pool.query(
      `SELECT m.call_uid AS callUid, m.agent_name AS agent,
              ${fmt("b.started_at")} AS startedAt, ${fmt("b.ended_at")} AS endedAt
         FROM ivr_call_agents m
         JOIN ivr_call_logs c ON c.uid = m.call_uid
         JOIN ivr_agents ag ON ag.ivr_name = m.agent_name
         JOIN ivr_breaks b ON (b.agent_id = ag.id OR (b.agent_id IS NULL AND b.staff_id = ag.staff_id))
              AND b.started_at <= c.call_time AND COALESCE(b.ended_at, ?) >= c.call_time
        WHERE m.call_uid IN (?) AND m.role = 'missed'`,
      [nowStr, uids],
    );
    const key = (u, a) => `${u}|${a.toLowerCase()}`;
    const busyMap = new Map(busy.map((r) => [key(r.callUid, r.agent), r]));
    const brkMap = new Map(brk.map((r) => [key(r.callUid, r.agent), r]));
    for (const r of rows) {
      if (!r.missedBy) continue;
      states[r.uid] = String(r.missedBy)
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean)
        .map((agentName) => {
          const b = brkMap.get(key(r.uid, agentName));
          if (b) {
            return {
              agent: agentName,
              state: "break",
              detail: `On break ${b.startedAt.slice(11, 16)}-${b.endedAt ? b.endedAt.slice(11, 16) : "running"}`,
            };
          }
          const o = busyMap.get(key(r.uid, agentName));
          if (o) {
            return {
              agent: agentName,
              state: "busy",
              detail: `On another ${o.direction} call (${o.startedAt.slice(11, 16)}, ${Math.round(o.durationSec / 60 * 10) / 10} min)`,
            };
          }
          return { agent: agentName, state: "available", detail: "Free - did not pick up" };
        });
    }
  }

  const shaped = rows.map(({ ct, rn, ...r }) => ({
      ...r,
      repeatCount: Number(r.repeatCount),
      // "customer called Nx" = all the missed repeats + any later call that got through
      customerCalls: Number(r.repeatCount) + Math.max(0, Number(r.customerCalls) - 1),
      droppedInIvr: Number(r.droppedInIvr),
      manualAttempts: Number(r.manualAttempts),
      customerConnected: Number(r.customerConnected),
      ourAttempts: Number(r.ourAttempts),
      ourConnected: Number(r.ourConnected),
      durationSec: Number(r.durationSec),
      agentStates: states[r.uid] || [],
    }));

  return { total, counts: numCounts, rows: await attachContacts(shaped) };
};

export const callExists = async (uid) => {
  const [rows] = await pool.query(`SELECT uid FROM ivr_call_logs WHERE uid = ? LIMIT 1`, [uid]);
  return rows.length > 0;
};

export const setFollowupStatus = async ({ uid, status, note, staffId, staffName, nowStr }) => {
  await pool.query(
    `INSERT INTO ivr_missed_followups
       (call_uid, status, note, updated_by_staff_id, updated_by_name, connected_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       note = COALESCE(VALUES(note), note),
       updated_by_staff_id = VALUES(updated_by_staff_id),
       updated_by_name = VALUES(updated_by_name),
       connected_at = IF(VALUES(status) = 'connected', VALUES(connected_at), NULL)`,
    [uid, status, note ?? null, staffId, staffName, status === "connected" ? nowStr : null],
  );
};

// Log one callback attempt; flips status to "trying" unless already connected.
export const addAttempt = async ({ uid, note, staffId, staffName, nowStr }) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO ivr_followup_attempts (call_uid, staff_id, staff_name, note, attempted_at)
       VALUES (?, ?, ?, ?, ?)`,
      [uid, staffId, staffName, note ?? null, nowStr],
    );

    await conn.query(
      `INSERT INTO ivr_missed_followups
         (call_uid, status, updated_by_staff_id, updated_by_name)
       VALUES (?, 'trying', ?, ?)
       ON DUPLICATE KEY UPDATE
         status = IF(status = 'connected', status, 'trying'),
         updated_by_staff_id = VALUES(updated_by_staff_id),
         updated_by_name = VALUES(updated_by_name)`,
      [uid, staffId, staffName],
    );

    const [[row]] = await conn.query(
      `SELECT COUNT(*) AS attemptCount FROM ivr_followup_attempts WHERE call_uid = ?`,
      [uid],
    );
    const [[f]] = await conn.query(
      `SELECT status FROM ivr_missed_followups WHERE call_uid = ?`,
      [uid],
    );

    await conn.commit();
    return { attemptCount: row.attemptCount, status: f.status };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export const getAttempts = async (uid) => {
  const [rows] = await pool.query(
    `SELECT id, staff_id AS staffId, staff_name AS staffName, note,
            ${fmt("attempted_at")} AS attemptedAt
       FROM ivr_followup_attempts WHERE call_uid = ? ORDER BY attempted_at DESC`,
    [uid],
  );
  return rows;
};

/* ------------------------------------------------------------------ */
/* Agents <-> Pinaak logins                                            */
/* ------------------------------------------------------------------ */

export const addLoginMap = async (staffId, agentId) => {
  await pool.query(`INSERT IGNORE INTO ivr_login_map (staff_id, agent_id) VALUES (?, ?)`, [
    staffId,
    agentId,
  ]);
};

// MyOperator agents this Pinaak login may control (admin-managed).
export const getAgentsForLogin = async (staffId) => {
  const [rows] = await pool.query(
    `SELECT a.id, a.ivr_name AS ivrName, a.myoperator_uuid AS uuid
       FROM ivr_login_map m JOIN ivr_agents a ON a.id = m.agent_id
      WHERE m.staff_id = ? AND a.is_active = 1
      ORDER BY a.ivr_name`,
    [staffId],
  );
  return rows;
};

export const getAgentById = async (id) => {
  const [rows] = await pool.query(
    `SELECT id, ivr_name AS ivrName, staff_id AS staffId, myoperator_uuid AS uuid
       FROM ivr_agents WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
};

export const getAgentByStaffId = async (staffId) => {
  const [rows] = await pool.query(
    `SELECT id, ivr_name AS ivrName, staff_id AS staffId, myoperator_uuid AS uuid
       FROM ivr_agents WHERE staff_id = ? AND is_active = 1 LIMIT 1`,
    [staffId],
  );
  return rows[0] || null;
};

export const setAgentUuidByName = async (ivrName, uuid) => {
  const [r] = await pool.query(
    `UPDATE ivr_agents SET myoperator_uuid = ? WHERE LOWER(ivr_name) = LOWER(?)`,
    [uuid, ivrName],
  );
  return r.affectedRows;
};

// Admin screen: every agent with the logins allowed to control it.
export const getAccessMap = async () => {
  const [agents] = await pool.query(
    `SELECT id, ivr_name AS ivrName, (myoperator_uuid IS NOT NULL) AS hasUuid, is_active AS isActive
       FROM ivr_agents ORDER BY ivr_name`,
  );
  const [maps] = await pool.query(`SELECT agent_id AS agentId, staff_id AS staffId FROM ivr_login_map`);
  const names = await getStaffByIds([...new Set(maps.map((m) => m.staffId))]);
  const byId = new Map(names.map((n) => [n.id, n]));
  return agents.map((a) => ({
    ...a,
    hasUuid: Number(a.hasUuid),
    isActive: Number(a.isActive),
    logins: maps
      .filter((m) => m.agentId === a.id)
      .map((m) => ({
        staffId: m.staffId,
        name: byId.get(m.staffId)?.name || `Staff ${m.staffId}`,
        roleName: byId.get(m.staffId)?.roleName || null,
      })),
  }));
};

export const replaceAgentLogins = async (agentId, staffIds) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(`DELETE FROM ivr_login_map WHERE agent_id = ?`, [agentId]);
    if (staffIds.length) {
      await conn.query(`INSERT IGNORE INTO ivr_login_map (staff_id, agent_id) VALUES ?`, [
        staffIds.map((sid) => [sid, agentId]),
      ]);
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export const getStaffByIds = async (ids) => {
  if (!ids.length) return [];
  const [rows] = await hrmsPool.query(
    `SELECT u.id, TRIM(CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name)) AS name,
            r.role_name AS roleName
       FROM uc_staff u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id IN (?)`,
    [ids],
  );
  return rows;
};

// Any active HRMS employee (admins pick the Pinaak login to map).
export const searchStaff = async (q) => {
  const like = `%${String(q).trim()}%`;
  const [rows] = await hrmsPool.query(
    `SELECT u.id, TRIM(CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name)) AS name,
            r.role_name AS roleName
       FROM uc_staff u LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.is_active = 1
        AND (CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name) LIKE ?
             OR u.alias_name LIKE ? OR u.short_name LIKE ?)
      ORDER BY name LIMIT 20`,
    [like, like, like],
  );
  return rows;
};

/* ------------------------------------------------------------------ */
/* Breaks (per MyOperator agent)                                       */
/* ------------------------------------------------------------------ */

const OPEN_BREAK_COLS = `b.id, b.agent_id AS agentId, b.staff_id AS staffId, b.staff_name AS staffName,
  ${fmt("b.started_at")} AS startedAt, b.reason, b.mo_state AS moState`;

export const getOpenBreakForAgent = async (agentId) => {
  const [rows] = await pool.query(
    `SELECT ${OPEN_BREAK_COLS} FROM ivr_breaks b
      WHERE b.agent_id = ? AND b.ended_at IS NULL ORDER BY b.id DESC LIMIT 1`,
    [agentId],
  );
  return rows[0] || null;
};

// Everyone on break right now (all agents).
export const getAllOpenBreaks = async () => {
  const [rows] = await pool.query(
    `SELECT ${OPEN_BREAK_COLS}, b.agent_name AS agentName FROM ivr_breaks b WHERE b.ended_at IS NULL ORDER BY b.started_at`,
  );
  return rows;
};

// Scheduled breaks from the Shift module: agentId -> [{label,start,end}].
export const getShiftSlots = async (agentIds) => {
  const out = new Map();
  if (!agentIds.length) return out;
  try {
    const [rows] = await pool.query(
      `SELECT agent_id AS agentId,
              TIME_FORMAT(break1_start, '%H:%i') AS b1s, TIME_FORMAT(break1_end, '%H:%i') AS b1e,
              TIME_FORMAT(break2_start, '%H:%i') AS b2s, TIME_FORMAT(break2_end, '%H:%i') AS b2e
         FROM shift_agent_settings WHERE agent_id IN (?)`,
      [agentIds],
    );
    for (const r of rows) {
      const slots = [];
      if (r.b1s && r.b1e) slots.push({ label: "Break", start: r.b1s, end: r.b1e });
      if (r.b2s && r.b2e) slots.push({ label: "Tea break", start: r.b2s, end: r.b2e });
      out.set(r.agentId, slots);
    }
  } catch (e) {
    console.error("shift_agent_settings lookup failed:", e.message); // breaks still work without a schedule
  }
  return out;
};

export const getOpenBreaksForAgents = async (agentIds) => {
  if (!agentIds.length) return [];
  const [rows] = await pool.query(
    `SELECT ${OPEN_BREAK_COLS} FROM ivr_breaks b WHERE b.agent_id IN (?) AND b.ended_at IS NULL`,
    [agentIds],
  );
  return rows;
};

export const startBreak = async ({
  agentId,
  agentName,
  staffId,
  staffName,
  reason,
  nowStr,
  moState = null,
  moError = null,
}) => {
  const [result] = await pool.query(
    `INSERT INTO ivr_breaks
       (agent_id, agent_name, staff_id, staff_name, started_at, reason, mo_state, mo_error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [agentId, agentName, staffId, staffName, nowStr, reason ?? null, moState, moError],
  );
  return result.insertId;
};

export const endBreakById = async (id, nowStr) => {
  await pool.query(`UPDATE ivr_breaks SET ended_at = ? WHERE id = ? AND ended_at IS NULL`, [nowStr, id]);
};

export const updateBreakMo = async (id, moState, moError = null) => {
  await pool.query(`UPDATE ivr_breaks SET mo_state = ?, mo_error = ? WHERE id = ?`, [
    moState,
    moError ? String(moError).slice(0, 255) : null,
    id,
  ]);
};

// Other linked agents who would still receive calls if this one goes on break.
export const countOtherAvailableAgents = async (agentId) => {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM ivr_agents a
      WHERE a.is_active = 1 AND a.myoperator_uuid IS NOT NULL AND a.id <> ?
        AND NOT EXISTS (SELECT 1 FROM ivr_breaks b WHERE b.agent_id = a.id AND b.ended_at IS NULL)`,
    [agentId],
  );
  return Number(row.n);
};

export const getOpenBreaksStartedBefore = async (cutoffStr) => {
  const [rows] = await pool.query(
    `SELECT id, agent_id AS agentId, staff_id AS staffId, mo_state AS moState
       FROM ivr_breaks WHERE ended_at IS NULL AND started_at < ?`,
    [cutoffStr],
  );
  return rows;
};

export const getBreaksPendingRestore = async () => {
  const [rows] = await pool.query(
    `SELECT id, agent_id AS agentId, staff_id AS staffId FROM ivr_breaks
      WHERE mo_state = 'restore_failed' AND ended_at IS NOT NULL`,
  );
  return rows;
};

// Breaks with duration and how many incoming calls the agent missed during it.
export const getBreaks = async ({ from, to, agentId }, nowStr) => {
  const params = [nowStr, nowStr, `${from} 00:00:00`, `${to} 23:59:59`];
  let agentClause = "";
  if (agentId) {
    agentClause = "AND b.agent_id = ?";
    params.push(agentId);
  }

  const [rows] = await pool.query(
    `SELECT
       b.id,
       b.agent_id AS agentId,
       COALESCE(b.agent_name, b.staff_name) AS agentName,
       b.staff_name AS pressedBy,
       ${fmt("b.started_at")} AS startedAt,
       ${fmt("b.ended_at")} AS endedAt,
       (b.ended_at IS NULL) AS isOpen,
       b.reason,
       b.mo_state AS moState,
       b.mo_error AS moError,
       TIMESTAMPDIFF(MINUTE, b.started_at, COALESCE(b.ended_at, ?)) AS durationMin,
       (SELECT COUNT(DISTINCT c.uid)
          FROM ivr_call_logs c
          JOIN ivr_call_agents a ON a.call_uid = c.uid AND a.role = 'missed'
           AND a.agent_name = COALESCE(b.agent_name,
                 (SELECT ivr_name FROM ivr_agents WHERE staff_id = b.staff_id ORDER BY id LIMIT 1))
         WHERE c.direction = 'incoming'
           AND c.call_time BETWEEN b.started_at AND COALESCE(b.ended_at, ?)) AS missedDuringBreak
     FROM ivr_breaks b
     WHERE b.started_at BETWEEN ? AND ? ${agentClause}
     ORDER BY b.started_at DESC`,
    params,
  );
  // Only time inside the agent's shift counts (shift start + 10 min grace .. shift end).
  // A break that is entirely off-shift (e.g. started after shift end, ended on return) is not shown.
  const info = await getShiftInfo([...new Set(rows.map((r) => r.agentId).filter(Boolean))]);
  const out = [];
  for (const r of rows) {
    if (isShiftEndRow(r)) continue; // End shift presses are not breaks
    const raw = Number(r.durationMin);
    const counted = countedMinutes(info.get(r.agentId), r.startedAt, r.endedAt || nowStr);
    if (raw > 0 && counted === 0) continue;
    out.push({
      ...r,
      isOpen: Number(r.isOpen),
      durationMin: counted,
      missedDuringBreak: Number(r.missedDuringBreak),
    });
  }
  return out;
};

// Departments = the IVR route / department name MyOperator reports per call.
export const listDepartments = async () => {
  const [rows] = await pool.query(
    `SELECT DISTINCT via FROM ivr_call_logs WHERE via IS NOT NULL AND via <> '' ORDER BY via`,
  );
  return rows.map((r) => r.via);
};

/* ------------------- ring pop-up helpers ------------------- */

// Learn an agent's phone from a call.summary event (agent.uuid / name / contact).
export const setAgentPhone = async ({ uuid, name, phone }) => {
  const p = last10(phone);
  if (p.length !== 10) return 0;
  const [r] = await pool.query(
    `UPDATE ivr_agents SET phone = ?
      WHERE (? <> '' AND myoperator_uuid = ?) OR LOWER(ivr_name) = LOWER(?)`,
    [p, uuid || "", uuid || "", name || ""],
  );
  return r.affectedRows;
};

export const getAgentByPhone = async (phone) => {
  const p = last10(phone);
  if (p.length !== 10) return null;
  const [rows] = await pool.query(
    `SELECT id, ivr_name AS ivrName FROM ivr_agents WHERE phone = ? AND is_active = 1 LIMIT 1`,
    [p],
  );
  return rows[0] || null;
};

// Every Pinaak login that controls this agent (login map + the agent's own staff id).
export const getLoginStaffIds = async (agentId) => {
  const [rows] = await pool.query(
    `SELECT staff_id FROM ivr_login_map WHERE agent_id = ?
     UNION
     SELECT staff_id FROM ivr_agents WHERE id = ? AND staff_id IS NOT NULL`,
    [agentId, agentId],
  );
  return rows.map((r) => Number(r.staff_id));
};

// Name + latest lead for one number (same matching as the call tables).
export const findContactByPhone = async (phone) => {
  const [row] = await attachContacts([{ phone: last10(phone) }]);
  return row.contact;
};

// Re-read stored webhook payloads (call.summary) to fill ivr_agents.phone.
export const learnAgentPhonesFromStoredEvents = async () => {
  const [rows] = await pool.query(
    `SELECT body_json FROM ivr_webhook_events WHERE body_json LIKE '%call.summary%' ORDER BY id DESC LIMIT 500`,
  );
  const seen = new Map();
  for (const r of rows) {
    try {
      const b = JSON.parse(r.body_json);
      for (const leg of b?.payload?.legs ?? []) {
        if (leg?.agent?.contact) seen.set(leg.agent.contact, leg.agent);
      }
    } catch {
      /* skip bad row */
    }
  }
  let linked = 0;
  const unmatched = [];
  for (const [contact, a] of seen) {
    const n = await setAgentPhone({ uuid: a.uuid, name: a.name, phone: contact });
    if (n > 0) linked += 1;
    else unmatched.push({ name: a.name, phone: contact });
  }
  return { agentsSeen: seen.size, linked, unmatched };
};

/* ------------------- webhook: instant call log + click-to-call audit ------------------- */

// call.end webhook -> a row right away. INSERT IGNORE: if the API sync already
// saved this call (authoritative data) nothing is overwritten; the next sync
// also corrects phone/time/agents of rows created here.
export const insertCallFromWebhook = async (c) => {
  const [r] = await pool.query(
    `INSERT IGNORE INTO ivr_call_logs
       (uid, source, call_type, phone, country_code, call_time, via, direction, response,
        missed_by, received_by, transferred_to, duration_sec, recording_file, raw_json)
     VALUES (?, 'webhook', NULL, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    [
      c.uid, c.phone, c.countryCode ?? null, c.callTime, c.via, c.direction, c.response,
      c.missedAgents.join(", ") || null, c.receivedAgents.join(", ") || null,
      c.durationSec, c.recordingFile, c.rawJson,
    ],
  );
  if (r.affectedRows > 0) {
    const agentRows = [
      ...c.missedAgents.map((n) => [c.uid, n, "missed"]),
      ...c.receivedAgents.map((n) => [c.uid, n, "received"]),
    ];
    if (agentRows.length) {
      await pool.query(`INSERT IGNORE INTO ivr_call_agents (call_uid, agent_name, role) VALUES ?`, [agentRows]);
    }
  }
  return r.affectedRows;
};

// call.summary arrives right after call.end and carries the department name.
export const setCallVia = async (uid, via) => {
  const [r] = await pool.query(
    `UPDATE ivr_call_logs SET via = ? WHERE uid = ? AND (via IS NULL OR via = '')`,
    [via, uid],
  );
  return r.affectedRows;
};

export const logClickCall = async ({ staffId, agentId, phone, referenceId, ok, response }) => {
  try {
    await pool.query(
      `INSERT INTO ivr_click_calls (staff_id, agent_id, phone, reference_id, ok, response_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [staffId, agentId, phone, referenceId, ok ? 1 : 0, String(response ?? "").slice(0, 2000), nowIST()],
    );
  } catch (e) {
    console.error("IVR click-call log failed:", e.message);
  }
};

// ---- agent renamed in MyOperator ------------------------------------------------
// The agent is the same person (same MyOperator uuid), only the name changed. Keep ONE agent
// row (phone, logins, breaks, shift settings stay) and rewrite the old name in the history.
const replaceInList = (col) => {
  const wrapped = `CONCAT(', ', ${col}, ', ')`;
  const swapped = `REPLACE(${wrapped}, CONCAT(', ', ?, ', '), CONCAT(', ', ?, ', '))`;
  return `SUBSTRING(${swapped}, 3, CHAR_LENGTH(${swapped}) - 4)`;
};

export const renameAgentByUuid = async (uuid, newName) => {
  const name = String(newName ?? "").trim();
  if (!uuid || !name) return null;

  const [found] = await pool.query(
    `SELECT id, ivr_name AS ivrName FROM ivr_agents WHERE myoperator_uuid = ? LIMIT 1`,
    [uuid],
  );
  const agent = found[0];
  if (!agent || agent.ivrName === name) return null; // unknown agent or nothing changed
  const oldName = agent.ivrName;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // A row with the new name may already exist (created from the first call the new name took).
    const [dups] = await conn.query(
      `SELECT id, myoperator_uuid AS uuid FROM ivr_agents WHERE LOWER(ivr_name) = LOWER(?) AND id <> ?`,
      [name, agent.id],
    );
    for (const d of dups) {
      if (d.uuid && d.uuid !== uuid) throw new Error(`"${name}" already belongs to another MyOperator user`);
      await conn.query(`UPDATE IGNORE ivr_login_map SET agent_id = ? WHERE agent_id = ?`, [agent.id, d.id]);
      await conn.query(`DELETE FROM ivr_login_map WHERE agent_id = ?`, [d.id]);
      await conn.query(`UPDATE ivr_breaks SET agent_id = ? WHERE agent_id = ?`, [agent.id, d.id]);
      try {
        await conn.query(`UPDATE ivr_click_calls SET agent_id = ? WHERE agent_id = ?`, [agent.id, d.id]);
      } catch (e) {
        if (e.code !== "ER_NO_SUCH_TABLE") throw e; // click-to-call log not created yet
      }
      await conn.query(`DELETE FROM ivr_agents WHERE id = ?`, [d.id]);
    }

    await conn.query(`UPDATE ivr_agents SET ivr_name = ? WHERE id = ?`, [name, agent.id]);
    await conn.query(`UPDATE ivr_breaks SET agent_name = ? WHERE agent_id = ?`, [name, agent.id]);

    // per-call agent rows (unique per call/name/role)
    await conn.query(`UPDATE IGNORE ivr_call_agents SET agent_name = ? WHERE agent_name = ?`, [name, oldName]);
    await conn.query(`DELETE FROM ivr_call_agents WHERE agent_name = ?`, [oldName]);

    // "Missed by / Received by / Transferred to" are ", "-separated name lists on each call
    for (const col of ["missed_by", "received_by", "transferred_to"]) {
      await conn.query(
        `UPDATE ivr_call_logs
            SET ${col} = ${replaceInList(col)}
          WHERE LOCATE(CONCAT(', ', ?, ', '), CONCAT(', ', ${col}, ', ')) > 0`,
        [oldName, name, oldName, name, oldName],
      );
    }

    await conn.commit();
    return { id: agent.id, from: oldName, to: name };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};
