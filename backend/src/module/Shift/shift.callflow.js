import { pool } from "../../config/mySqlDB.js";

/**
 * Call flow analysis from ivr_call_logs.
 *
 * Returns, for every weekday (0 = Sunday) and every 30 minute slot of the day
 * (48 slots), the AVERAGE number of calls per day: inbound, missed (inbound that
 * nobody answered) and outbound, over the last `weeks` full weeks.
 *
 * Column values are matched loosely (direction starting with "in" / "out",
 * response containing "miss" etc.) because the exact words come from the IVR
 * provider. `directionCheck` returns the real values so they can be verified.
 *
 * If call_time is not stored in IST, set SHIFT_CALL_TIME_OFFSET_MIN in .env
 * (for example 330 when call_time is stored in UTC).
 */
const OFFSET_MIN = Number(process.env.SHIFT_CALL_TIME_OFFSET_MIN ?? 0) || 0;

const IS_INBOUND = "LOWER(direction) LIKE 'in%'";
const IS_OUTBOUND = "LOWER(direction) LIKE 'out%'";
const IS_MISSED =
  "(LOWER(response) LIKE '%miss%' OR LOWER(response) LIKE '%no%answer%' OR LOWER(response) LIKE '%unanswer%' OR LOWER(response) LIKE '%abandon%')";

const emptyDay = () => ({
  inbound: Array(48).fill(0),
  missed: Array(48).fill(0),
  outbound: Array(48).fill(0),
});

export const getCallFlow = async (weeks) => {
  // Window = the last `weeks` * 7 complete days, today excluded
  // "Today" in IST (the DB session runs in UTC)
  const [[range]] = await pool.query(
    `SELECT
       DATE_SUB(DATE(DATE_ADD(NOW(), INTERVAL 330 MINUTE)), INTERVAL ? DAY) AS fromDate,
       DATE(DATE_ADD(NOW(), INTERVAL 330 MINUTE)) AS toDate`,
    [weeks * 7],
  );

  const t = `DATE_ADD(call_time, INTERVAL ${OFFSET_MIN} MINUTE)`;

  const [rows] = await pool.query(
    `SELECT
       DAYOFWEEK(${t}) - 1 AS dow,
       HOUR(${t}) * 2 + FLOOR(MINUTE(${t}) / 30) AS slot,
       SUM(${IS_INBOUND}) AS inbound,
       SUM(${IS_INBOUND} AND ${IS_MISSED}) AS missed,
       SUM(${IS_OUTBOUND}) AS outbound
     FROM ivr_call_logs
     WHERE ${t} >= ? AND ${t} < ?
     GROUP BY dow, slot`,
    [range.fromDate, range.toDate],
  );

  const days = Array.from({ length: 7 }, emptyDay);
  for (const r of rows) {
    const d = days[r.dow];
    d.inbound[r.slot] = Number(r.inbound) / weeks;
    d.missed[r.slot] = Number(r.missed) / weeks;
    d.outbound[r.slot] = Number(r.outbound) / weeks;
  }

  const [[handle]] = await pool.query(
    `SELECT AVG(duration_sec) AS avgSec
     FROM ivr_call_logs
     WHERE ${t} >= ? AND ${t} < ? AND ${IS_INBOUND}
       AND NOT ${IS_MISSED} AND duration_sec > 0`,
    [range.fromDate, range.toDate],
  );

  const [check] = await pool.query(
    `SELECT direction, response, COUNT(*) AS count
     FROM ivr_call_logs
     WHERE ${t} >= ? AND ${t} < ?
     GROUP BY direction, response
     ORDER BY count DESC
     LIMIT 20`,
    [range.fromDate, range.toDate],
  );

  const totalCalls = check.reduce((s, r) => s + Number(r.count), 0);

  return {
    weeks,
    from: range.fromDate,
    to: range.toDate,
    offsetMin: OFFSET_MIN,
    avgHandleSec: handle?.avgSec ? Math.round(Number(handle.avgSec)) : 0,
    totalCalls,
    directionCheck: check.map((r) => ({
      direction: r.direction,
      response: r.response,
      count: Number(r.count),
    })),
    days,
  };
};

/**
 * Real (not averaged) call counts between two dates (inclusive), by 30 minute
 * slot, plus a total per day. Dates are YYYY-MM-DD.
 */
export const getCallRange = async (from, to) => {
  const t = `DATE_ADD(call_time, INTERVAL ${OFFSET_MIN} MINUTE)`;
  const where = `${t} >= ? AND ${t} < DATE_ADD(?, INTERVAL 1 DAY)`;

  const [rows] = await pool.query(
    `SELECT
       HOUR(${t}) * 2 + FLOOR(MINUTE(${t}) / 30) AS slot,
       SUM(${IS_INBOUND}) AS inbound,
       SUM(${IS_INBOUND} AND ${IS_MISSED}) AS missed,
       SUM(${IS_OUTBOUND}) AS outbound
     FROM ivr_call_logs
     WHERE ${where}
     GROUP BY slot`,
    [from, to],
  );

  const [daily] = await pool.query(
    `SELECT
       DATE_FORMAT(${t}, '%Y-%m-%d') AS date,
       SUM(${IS_INBOUND}) AS inbound,
       SUM(${IS_INBOUND} AND ${IS_MISSED}) AS missed,
       SUM(${IS_OUTBOUND}) AS outbound
     FROM ivr_call_logs
     WHERE ${where}
     GROUP BY date
     ORDER BY date`,
    [from, to],
  );

  const slots = {
    inbound: Array(48).fill(0),
    missed: Array(48).fill(0),
    outbound: Array(48).fill(0),
  };
  for (const r of rows) {
    slots.inbound[r.slot] = Number(r.inbound);
    slots.missed[r.slot] = Number(r.missed);
    slots.outbound[r.slot] = Number(r.outbound);
  }

  return {
    from,
    to,
    slots,
    daily: daily.map((d) => ({
      date: d.date,
      inbound: Number(d.inbound),
      missed: Number(d.missed),
      outbound: Number(d.outbound),
    })),
  };
};