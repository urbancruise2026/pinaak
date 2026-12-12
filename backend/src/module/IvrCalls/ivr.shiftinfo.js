import { hrmsPool, pool } from "../../config/mySqlDB.js";

// Shift-module data used by the live panel, break panel, break rules and
// missed-call reminders. All times are IST wall-clock strings "YYYY-MM-DD HH:MM:SS".

// Stored in ivr_breaks.reason for an "End shift" press (no schema change needed)
export const SHIFT_END_MARK = "[END_SHIFT]";
export const isShiftEndRow = (row) => String(row?.reason ?? "") === SHIFT_END_MARK;

export const GRACE_MIN = 10; // after shift start: late return up to 10 min is ignored

const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};
// minutes since epoch for an IST string (the zone does not matter, only differences)
const epochMin = (str) => {
  const s = String(str);
  return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16)) / 60000;
};
const dayStartMin = (dateStr) => epochMin(`${dateStr} 00:00:00`);
const dowOf = (dateStr) => new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0 = Sunday
const addDays = (dateStr, n) => new Date(new Date(`${dateStr}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

export const parseWeekOff = (v) =>
  String(v ?? "")
    .split(/[,\s]+/)
    .filter((x) => x !== "")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);

// agentId -> { start, end, sunStart, sunEnd, weekOff[], paused, pausedUntil, pausedReason, hrmsStaffId }
export const getShiftInfo = async (agentIds) => {
  const out = new Map();
  if (!agentIds.length) return out;
  try {
    const [rows] = await pool.query(
      `SELECT agent_id AS agentId, hrms_staff_id AS hrmsStaffId,
              TIME_FORMAT(shift_start, '%H:%i') AS shiftStart, TIME_FORMAT(shift_end, '%H:%i') AS shiftEnd,
              TIME_FORMAT(sunday_start, '%H:%i') AS sunStart, TIME_FORMAT(sunday_end, '%H:%i') AS sunEnd,
              week_off AS weekOff, paused, DATE_FORMAT(paused_until, '%Y-%m-%d') AS pausedUntil,
              paused_reason AS pausedReason
         FROM shift_agent_settings WHERE agent_id IN (?)`,
      [agentIds],
    );
    for (const r of rows) {
      out.set(r.agentId, {
        start: r.shiftStart,
        end: r.shiftEnd,
        sunStart: r.sunStart,
        sunEnd: r.sunEnd,
        weekOff: parseWeekOff(r.weekOff),
        paused: Number(r.paused) === 1,
        pausedUntil: r.pausedUntil,
        pausedReason: r.pausedReason,
        hrmsStaffId: r.hrmsStaffId,
      });
    }
  } catch (e) {
    console.error("shift_agent_settings (shift info) lookup failed:", e.message);
  }
  return out;
};

// Approved HRMS leaves covering today: hrmsStaffId -> { type, days }
export const getLeavesToday = async (staffIds, dateStr) => {
  const out = new Map();
  const ids = [...new Set(staffIds.filter(Boolean))];
  if (!ids.length) return out;
  try {
    const [rows] = await hrmsPool.query(
      `SELECT employee_id AS staffId, leave_type AS leaveType, total_days AS totalDays
         FROM leaves
        WHERE status = 'Approved' AND employee_id IN (?) AND from_date <= ? AND to_date >= ?`,
      [ids, dateStr, dateStr],
    );
    for (const r of rows) out.set(r.staffId, { type: r.leaveType, days: Number(r.totalDays) });
  } catch (e) {
    console.error("HRMS leaves lookup failed:", e.message); // panels still work without leave info
  }
  return out;
};

const shortLeave = (t) => String(t || "Leave").replace(/\s*\([A-Z]+\)\s*$/, "");

// Pure: why is this agent unavailable today? null = available.
// Priority: leave > week off > paused.
export const unavailableReason = (info, leave, dateStr) => {
  if (leave) {
    const half = leave.days > 0 && leave.days < 1;
    return { kind: "leave", label: half ? "Half-day leave" : `On leave - ${shortLeave(leave.type)}` };
  }
  if (info && info.weekOff.includes(dowOf(dateStr))) return { kind: "weekoff", label: "Week off" };
  if (info && info.paused && (!info.pausedUntil || info.pausedUntil >= dateStr)) {
    return { kind: "paused", label: info.pausedReason ? `Paused - ${info.pausedReason}` : "Paused" };
  }
  return null;
};

// agentIds -> Map(agentId -> {kind,label}) for the date of nowStr
export const getUnavailable = async (agentIds, nowStr) => {
  const date = String(nowStr).slice(0, 10);
  const info = await getShiftInfo(agentIds);
  const leaves = await getLeavesToday([...info.values()].map((i) => i.hrmsStaffId), date);
  const out = new Map();
  for (const id of agentIds) {
    const i = info.get(id);
    const r = unavailableReason(i, i?.hrmsStaffId ? leaves.get(i.hrmsStaffId) : null, date);
    if (r) out.set(id, r);
  }
  return out;
};

// Shift window of one calendar day (Sunday uses the Sunday times). null = no shift set.
const windowOn = (info, dateStr) => {
  if (!info) return null;
  const sun = dowOf(dateStr) === 0;
  const s = sun ? info.sunStart : info.start;
  const e = sun ? info.sunEnd : info.end;
  if (!s || !e) return null;
  const base = dayStartMin(dateStr);
  return { from: base + toMin(s) + GRACE_MIN, to: base + toMin(e) };
};

// Minutes of [startStr, endStr] that fall inside shift time (start + 10 min grace .. end).
// No shift set -> the full length (old behaviour).
export const countedMinutes = (info, startStr, endStr) => {
  const a = epochMin(startStr);
  const b = epochMin(endStr);
  if (b <= a) return 0;
  if (!info || !((info.start && info.end) || (info.sunStart && info.sunEnd))) return Math.round(b - a);
  let total = 0;
  const last = String(endStr).slice(0, 10);
  for (let d = String(startStr).slice(0, 10); d <= last; d = addDays(d, 1)) {
    const w = windowOn(info, d);
    if (!w) continue;
    total += Math.max(0, Math.min(b, w.to) - Math.max(a, w.from));
  }
  return Math.round(total);
};

// Is "now" inside the counted shift window (so a running break is a real break)?
export const isInShift = (info, nowStr) => {
  if (!info || !((info.start && info.end) || (info.sunStart && info.sunEnd))) return true;
  const w = windowOn(info, String(nowStr).slice(0, 10));
  if (!w) return false;
  const n = epochMin(nowStr);
  return n >= w.from - GRACE_MIN && n <= w.to;
};

// Agents whose Shift call window (outbound) includes `purpose` right now.
// purpose is a comma-separated list, e.g. "today_missed,today_gac".
export const getAgentsWithPurposeNow = async (purpose, nowStr) => {
  try {
    const [rows] = await pool.query(
      `SELECT DISTINCT agent_id AS agentId
         FROM shift_agent_call_windows
        WHERE call_type = 'outbound'
          AND FIND_IN_SET(?, REPLACE(purpose, ' ', '')) > 0
          AND TIME(?) BETWEEN start_time AND end_time`,
      [purpose, String(nowStr).slice(11, 19)],
    );
    return rows.map((r) => r.agentId);
  } catch (e) {
    console.error("shift_agent_call_windows lookup failed:", e.message);
    return [];
  }
};

// Is "now" after today's shift end (so the agent may press End shift)?
// No shift set, or no shift today (week off) -> false.
export const isAfterShiftEnd = (info, nowStr) => {
  const w = windowOn(info, String(nowStr).slice(0, 10));
  if (!w) return false;
  return epochMin(nowStr) > w.to;
};

export const isWeekOffToday = (info, nowStr) => Boolean(info && info.weekOff.includes(dowOf(String(nowStr).slice(0, 10))));
