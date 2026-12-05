import { pool, hrmsPool } from "../../config/mySqlDB.js";

/* ---------- parsers for HRMS text values ---------- */

const DAY_IDX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

/** "Sunday" / "Sat, Sun" / "Monday & Tuesday" -> [0] / [0,6] / [1,2]. null = unreadable. */
export const parseWeeklyOff = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const days = new Set();
  for (const part of text.split(/[,/&;+]|\band\b/i)) {
    const key = part.trim().toLowerCase().slice(0, 3);
    if (key in DAY_IDX) days.add(DAY_IDX[key]);
  }
  if (days.size === 0) return /^(none|na|n\/a|no|-)$/i.test(text) ? [] : null;
  return [...days].sort((a, b) => a - b);
};

const TIME = "(\\d{1,2})(?::(\\d{2}))?\\s*([ap])?\\.?(?:m\\.?)?";
const RANGE = new RegExp(`${TIME}\\s*(?:-|–|—|to)\\s*${TIME}`, "i");

const to24 = (h, m, p) => {
  const hour = Number(h);
  const min = Number(m ?? 0);
  if (hour > 23 || min > 59) return null;
  if (!p) return hour * 60 + min;
  if (hour < 1 || hour > 12) return null;
  return (hour % 12) * 60 + (p === "p" ? 12 * 60 : 0) + min;
};

const hhmm = (mins) =>
  `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/** "9:00 am - 5:30 pm" / "09:30-18:30" -> { start: "09:00", end: "17:30" }. null = unreadable. */
export const parseShiftTiming = (value) => {
  const m = String(value ?? "").match(RANGE);
  if (!m) return null;
  const [, h1, m1, p1raw, h2, m2, p2raw] = m;
  let p1 = p1raw?.toLowerCase();
  let p2 = p2raw?.toLowerCase();
  const flip = (p) => (p === "a" ? "p" : "a");

  let start;
  let end;
  if (p1 && p2) {
    start = to24(h1, m1, p1);
    end = to24(h2, m2, p2);
  } else if (!p1 && p2) {
    end = to24(h2, m2, p2);
    start = to24(h1, m1, p2);
    if (start !== null && end !== null && start >= end) start = to24(h1, m1, flip(p2));
  } else if (p1 && !p2) {
    start = to24(h1, m1, p1);
    end = to24(h2, m2, p1);
    if (start !== null && end !== null && end <= start) end = to24(h2, m2, flip(p1));
  } else {
    start = to24(h1, m1, null);
    end = to24(h2, m2, null);
  }
  if (start === null || end === null || end <= start) return null;
  return { start: hhmm(start), end: hhmm(end) };
};

/* ---------- HRMS lookups ---------- */

const NAME_SQL = "TRIM(CONCAT_WS(' ', s.first_name, s.middle_name, s.last_name))";

const shapeStaff = (r) => {
  const timing = parseShiftTiming(r.shiftTiming);
  return {
    id: r.id,
    employeeId: r.employeeId,
    name: r.name,
    workShift: r.workShift,
    shiftTiming: r.shiftTiming,
    weeklyOff: r.weeklyOff,
    parsed: {
      start: timing?.start ?? null,
      end: timing?.end ?? null,
      weekOff: parseWeeklyOff(r.weeklyOff),
    },
  };
};

const STAFF_COLS = `
  s.id,
  s.employee_id AS employeeId,
  ${NAME_SQL} AS name,
  e.work_shift  AS workShift,
  e.shift_timing AS shiftTiming,
  e.weekly_off  AS weeklyOff`;

export const searchStaff = async (q) => {
  const like = `%${q}%`;
  const [rows] = await hrmsPool.query(
    `SELECT ${STAFF_COLS}
     FROM uc_staff s
     LEFT JOIN uc_staff_employment e ON e.staff_id = s.id
     WHERE s.is_active = 1
       AND (${NAME_SQL} LIKE ? OR s.alias_name LIKE ? OR s.employee_id LIKE ? OR s.emp_code LIKE ?)
     ORDER BY name ASC
     LIMIT 20`,
    [like, like, like, like],
  );
  return rows.map(shapeStaff);
};

export const getStaffById = async (id) => {
  const [rows] = await hrmsPool.query(
    `SELECT ${STAFF_COLS}
     FROM uc_staff s
     LEFT JOIN uc_staff_employment e ON e.staff_id = s.id
     WHERE s.id = ?`,
    [id],
  );
  return rows[0] ? shapeStaff(rows[0]) : null;
};

export const getStaffNames = async (ids) => {
  if (ids.length === 0) return new Map();
  const [rows] = await hrmsPool.query(
    `SELECT s.id, ${NAME_SQL} AS name FROM uc_staff s WHERE s.id IN (?)`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id, r.name]));
};

/**
 * Link (or unlink with staffId = null) an agent to an HRMS staff member.
 * When sync is true, HRMS shift timing and weekly off are copied into the
 * agent's settings; admin can still change them afterwards.
 */
export const linkAgent = async (agentId, staffId, sync, updatedBy) => {
  let staff = null;
  if (staffId !== null) {
    staff = await getStaffById(staffId);
    if (!staff) return { notFound: true };
  }

  await pool.query(
    `INSERT INTO shift_agent_settings (agent_id, hrms_staff_id, updated_by)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       hrms_staff_id = VALUES(hrms_staff_id),
       updated_by    = VALUES(updated_by)`,
    [agentId, staffId, updatedBy ?? null],
  );

  const synced = { timing: false, weekOff: false };
  if (staff && sync) {
    const sets = [];
    const vals = [];
    if (staff.parsed.start && staff.parsed.end) {
      sets.push("shift_start = ?", "shift_end = ?");
      vals.push(staff.parsed.start, staff.parsed.end);
      synced.timing = true;
    }
    const wo = staff.parsed.weekOff;
    if (wo && wo.length < 7) {
      sets.push("week_off = ?");
      vals.push(wo.join(","));
      synced.weekOff = true;
    }
    if (sets.length) {
      await pool.query(
        `UPDATE shift_agent_settings SET ${sets.join(", ")} WHERE agent_id = ?`,
        [...vals, agentId],
      );
    }
  }
  return { staff, synced };
};

/* ---------- Leave + duty roster absences ---------- */

const eachDate = (from, to) => {
  const out = [];
  let d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d = new Date(d.getTime() + 86400000);
  }
  return out;
};

/**
 * For linked agents: dates in [from, to] where the agent is on approved leave
 * or marked Absent in the duty roster.
 * Returns [{ agentId, date, kind: "leave" | "absent", leaveType, half }]
 */
export const getAbsences = async (from, to) => {
  const [links] = await pool.query(
    "SELECT agent_id AS agentId, hrms_staff_id AS staffId FROM shift_agent_settings WHERE hrms_staff_id IS NOT NULL",
  );
  if (links.length === 0) return [];

  const agentByStaff = new Map(links.map((l) => [l.staffId, l.agentId]));
  const staffIds = [...agentByStaff.keys()];

  const [leaves] = await hrmsPool.query(
    `SELECT employee_id AS staffId, leave_type AS leaveType,
            DATE_FORMAT(from_date, '%Y-%m-%d') AS fromDate,
            DATE_FORMAT(to_date,   '%Y-%m-%d') AS toDate,
            total_days AS totalDays
     FROM leaves
     WHERE status = 'Approved' AND employee_id IN (?)
       AND from_date <= ? AND to_date >= ?`,
    [staffIds, to, from],
  );

  const [duty] = await hrmsPool.query(
    `SELECT employee_id AS staffId, DATE_FORMAT(duty_date, '%Y-%m-%d') AS d
     FROM duty_roster
     WHERE is_active = 1 AND status = 'Absent' AND employee_id IN (?)
       AND duty_date BETWEEN ? AND ?`,
    [staffIds, from, to],
  );

  const map = new Map();
  for (const l of leaves) {
    const agentId = agentByStaff.get(l.staffId);
    const half = Number(l.totalDays) < 1;
    const a = l.fromDate > from ? l.fromDate : from;
    const b = l.toDate < to ? l.toDate : to;
    for (const date of eachDate(a, b)) {
      map.set(`${agentId}|${date}`, {
        agentId,
        date,
        kind: "leave",
        leaveType: l.leaveType,
        half,
      });
    }
  }
  for (const d of duty) {
    const agentId = agentByStaff.get(d.staffId);
    const key = `${agentId}|${d.d}`;
    const existing = map.get(key);
    if (!existing || existing.half) {
      map.set(key, { agentId, date: d.d, kind: "absent", leaveType: "", half: false });
    }
  }
  return [...map.values()];
};