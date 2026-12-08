import { pool } from "../../config/mySqlDB.js";
import { getStaffNames } from "./shift.hrms.js";

export const DEFAULT_SUNDAY_START = "10:30";
export const DEFAULT_SUNDAY_END = "18:30";

/* ---------- Agents + settings ---------- */

export const listAgentsWithSettings = async () => {
  const [agents] = await pool.query(`
    SELECT
      a.id,
      a.ivr_name   AS ivrName,
      a.staff_name AS staffName,
      a.is_active  AS isActive,
      s.hrms_staff_id AS hrmsStaffId,
      COALESCE(s.paused = 1 AND (s.paused_until IS NULL
        OR s.paused_until >= DATE(DATE_ADD(NOW(), INTERVAL 330 MINUTE))), 0) AS isPaused,
      COALESCE(DATE_FORMAT(s.paused_until, '%Y-%m-%d'), '') AS pausedUntil,
      COALESCE(s.paused_reason, '') AS pausedReason,
      COALESCE(TIME_FORMAT(s.shift_start,  '%H:%i'), '')       AS shiftStart,
      COALESCE(TIME_FORMAT(s.shift_end,    '%H:%i'), '')       AS shiftEnd,
      COALESCE(TIME_FORMAT(s.sunday_start, '%H:%i'), '${DEFAULT_SUNDAY_START}') AS sundayStart,
      COALESCE(TIME_FORMAT(s.sunday_end,   '%H:%i'), '${DEFAULT_SUNDAY_END}')   AS sundayEnd,
      COALESCE(s.week_off, '')                                  AS weekOff,
      COALESCE(TIME_FORMAT(s.break1_start, '%H:%i'), '')       AS break1Start,
      COALESCE(TIME_FORMAT(s.break1_end,   '%H:%i'), '')       AS break1End,
      COALESCE(TIME_FORMAT(s.break2_start, '%H:%i'), '')       AS break2Start,
      COALESCE(TIME_FORMAT(s.break2_end,   '%H:%i'), '')       AS break2End
    FROM ivr_agents a
    LEFT JOIN shift_agent_settings s ON s.agent_id = a.id
    ORDER BY a.is_active DESC,
             (s.shift_start IS NULL) ASC,
             s.shift_start ASC,
             s.shift_end ASC,
             a.ivr_name ASC
  `);

  const [prios] = await pool.query(`
    SELECT agent_id AS agentId, city_id AS cityId
    FROM shift_agent_city_priority
    ORDER BY agent_id, priority
  `);

  const [wins] = await pool.query(`
    SELECT
      agent_id AS agentId,
      call_type AS type,
      COALESCE(purpose, '') AS purpose,
      TIME_FORMAT(start_time, '%H:%i') AS start,
      TIME_FORMAT(end_time,   '%H:%i') AS end
    FROM shift_agent_call_windows
    ORDER BY agent_id, start_time
  `);

  const cityByAgent = new Map();
  for (const p of prios) {
    if (!cityByAgent.has(p.agentId)) cityByAgent.set(p.agentId, []);
    cityByAgent.get(p.agentId).push(p.cityId);
  }

  const winByAgent = new Map();
  for (const w of wins) {
    if (!winByAgent.has(w.agentId)) winByAgent.set(w.agentId, []);
    winByAgent
      .get(w.agentId)
      .push({ type: w.type, purpose: w.purpose, start: w.start, end: w.end });
  }

  // Names of linked HRMS staff. If HRMS is down the list still loads.
  let staffNames = new Map();
  try {
    const ids = [...new Set(agents.map((a) => a.hrmsStaffId).filter(Boolean))];
    staffNames = await getStaffNames(ids);
  } catch (e) {
    console.error("Shift: could not read HRMS staff names:", e.message);
  }

  return agents.map((a) => ({
    ...a,
    hrmsStaffName: a.hrmsStaffId ? (staffNames.get(a.hrmsStaffId) ?? null) : null,
    isActive: !!a.isActive,
    isPaused: !!Number(a.isPaused),
    weekOff: String(a.weekOff)
      .split(",")
      .filter((x) => x !== "")
      .map(Number),
    callWindows: winByAgent.get(a.id) ?? [],
    cityIds: cityByAgent.get(a.id) ?? [],
  }));
};

export const agentExists = async (agentId) => {
  const [rows] = await pool.query("SELECT id FROM ivr_agents WHERE id = ?", [
    agentId,
  ]);
  return rows.length > 0;
};

/**
 * Saves everything for one agent in a single transaction:
 * office timing, week off, breaks, call duty windows and city priority.
 */
export const saveAgentSettings = async (agentId, data, updatedBy) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO shift_agent_settings
         (agent_id, shift_start, shift_end, sunday_start, sunday_end, week_off,
          break1_start, break1_end, break2_start, break2_end, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         shift_start  = VALUES(shift_start),
         shift_end    = VALUES(shift_end),
         sunday_start = VALUES(sunday_start),
         sunday_end   = VALUES(sunday_end),
         week_off     = VALUES(week_off),
         break1_start = VALUES(break1_start),
         break1_end   = VALUES(break1_end),
         break2_start = VALUES(break2_start),
         break2_end   = VALUES(break2_end),
         updated_by   = VALUES(updated_by)`,
      [
        agentId,
        data.shiftStart,
        data.shiftEnd,
        data.sundayStart,
        data.sundayEnd,
        [...data.weekOff].sort((a, b) => a - b).join(","),
        data.break1Start,
        data.break1End,
        data.break2Start,
        data.break2End,
        updatedBy ?? null,
      ],
    );

    await conn.query(
      "DELETE FROM shift_agent_call_windows WHERE agent_id = ?",
      [agentId],
    );
    if (data.callWindows.length > 0) {
      const rows = data.callWindows.map((w) => [
        agentId,
        w.type,
        w.purpose ?? null,
        w.start,
        w.end,
      ]);
      await conn.query(
        "INSERT INTO shift_agent_call_windows (agent_id, call_type, purpose, start_time, end_time) VALUES ?",
        [rows],
      );
    }

    await conn.query(
      "DELETE FROM shift_agent_city_priority WHERE agent_id = ?",
      [agentId],
    );
    if (data.cityIds.length > 0) {
      const rows = data.cityIds.map((cityId, i) => [agentId, cityId, i + 1]);
      await conn.query(
        "INSERT INTO shift_agent_city_priority (agent_id, city_id, priority) VALUES ?",
        [rows],
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/* ---------- Cities ---------- */

export const listCities = async () => {
  const [rows] = await pool.query(
    "SELECT id, name, is_active AS isActive FROM shift_cities ORDER BY is_active DESC, name ASC",
  );
  return rows.map((r) => ({ ...r, isActive: !!r.isActive }));
};

export const countCitiesByIds = async (ids) => {
  if (ids.length === 0) return 0;
  const [rows] = await pool.query(
    "SELECT COUNT(*) AS c FROM shift_cities WHERE id IN (?)",
    [ids],
  );
  return rows[0].c;
};

export const setAgentPaused = async (
  agentId,
  { paused, until, reason },
  updatedBy,
) => {
  await pool.query(
    `INSERT INTO shift_agent_settings (agent_id, paused, paused_until, paused_reason, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       paused        = VALUES(paused),
       paused_until  = VALUES(paused_until),
       paused_reason = VALUES(paused_reason),
       updated_by    = VALUES(updated_by)`,
    [agentId, paused ? 1 : 0, paused ? until : null, paused ? reason : null, updatedBy ?? null],
  );
};

export const createAgent = async ({ ivrName, staffName }) => {
  const [result] = await pool.query(
    "INSERT INTO ivr_agents (ivr_name, staff_name, is_active) VALUES (?, ?, 1)",
    [ivrName, staffName || null],
  );
  return result.insertId;
};

export const createCity = async (name) => {
  const [result] = await pool.query(
    "INSERT INTO shift_cities (name) VALUES (?)",
    [name],
  );
  return result.insertId;
};

export const updateCity = async (id, { name, isActive }) => {
  const [result] = await pool.query(
    "UPDATE shift_cities SET name = COALESCE(?, name), is_active = COALESCE(?, is_active) WHERE id = ?",
    [name ?? null, isActive === undefined ? null : isActive ? 1 : 0, id],
  );
  return result.affectedRows > 0;
};