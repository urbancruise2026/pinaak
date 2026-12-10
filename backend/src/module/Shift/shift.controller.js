import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  DEFAULT_SUNDAY_START,
  DEFAULT_SUNDAY_END,
  listAgentsWithSettings,
  agentExists,
  saveAgentSettings,
  listCities,
  countCitiesByIds,
  createCity,
  createAgent,
  setAgentPaused,
  updateCity,
} from "./shift.model.js";
import { getCallFlow, getCallRange } from "./shift.callflow.js";
import {
  searchStaff,
  linkAgent,
  getAbsences as findAbsences,
} from "./shift.hrms.js";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CALL_TYPES = ["inbound", "outbound"];
// Outbound options: "Today" or "Last day" + a type, for example today_gac, last_day_missed
const PURPOSE_DAYS = ["today", "last_day"];
const PURPOSE_TYPES = ["missed", "gac", "gaq", "whatsapp", "corp_calling"];
const OUTBOUND_PURPOSES = PURPOSE_DAYS.flatMap((d) =>
  PURPOSE_TYPES.map((t) => `${d}_${t}`),
);
const MAX_WINDOWS = 20;

const bad = (res, message) =>
  res.status(400).json({ success: false, message });

// "" / null / undefined -> null, otherwise the HH:MM string
const normTime = (v) => (v === undefined || v === null || v === "" ? null : v);

/** Optional start/end pair. Returns an error message, or null if valid. */
function checkSlot(label, start, end) {
  if (start === null && end === null) return null;
  if (start === null || end === null)
    return `${label}: set both start and end time`;
  if (!TIME_RE.test(start) || !TIME_RE.test(end))
    return `${label}: time must be HH:MM`;
  if (end <= start) return `${label}: end time must be after start time`;
  return null;
}

// Overlap is only checked inside the same type, so an agent can take
// incoming and outbound at the same time.
const overlaps = (list) =>
  ["inbound", "outbound"].some((type) => {
    const sorted = list
      .filter((w) => w.type === type)
      .sort((a, b) => a.start.localeCompare(b.start));
    return sorted.some((w, i) => i > 0 && w.start < sorted[i - 1].end);
  });

export const getAgents = asyncHandler(async (req, res) => {
  const data = await listAgentsWithSettings();
  res.json({ success: true, data });
});

export const saveAgent = asyncHandler(async (req, res) => {
  const agentId = Number(req.params.agentId);
  if (!Number.isInteger(agentId)) return bad(res, "Invalid agent id");

  const body = req.body || {};

  const t = {
    shiftStart: normTime(body.shiftStart),
    shiftEnd: normTime(body.shiftEnd),
    sundayStart: normTime(body.sundayStart) ?? DEFAULT_SUNDAY_START,
    sundayEnd: normTime(body.sundayEnd) ?? DEFAULT_SUNDAY_END,
    break1Start: normTime(body.break1Start),
    break1End: normTime(body.break1End),
    break2Start: normTime(body.break2Start),
    break2End: normTime(body.break2End),
  };

  // Office timing and breaks
  const err =
    checkSlot("Office timing", t.shiftStart, t.shiftEnd) ||
    checkSlot("Sunday timing", t.sundayStart, t.sundayEnd) ||
    checkSlot("Lunch", t.break1Start, t.break1End) ||
    checkSlot("Tea break", t.break2Start, t.break2End);
  if (err) return bad(res, err);

  if (
    t.break1Start &&
    t.break2Start &&
    t.break1Start < t.break2End &&
    t.break2Start < t.break1End
  ) {
    return bad(res, "Lunch and tea break times overlap");
  }

  // Week off: days 0 (Sun) to 6 (Sat)
  const weekOff = Array.isArray(body.weekOff) ? body.weekOff.map(Number) : [];
  if (weekOff.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    return bad(res, "Invalid week off day");
  if (new Set(weekOff).size !== weekOff.length)
    return bad(res, "Week off has a repeated day");
  if (weekOff.length >= 7) return bad(res, "An agent cannot be off all 7 days");

  // Inbound / outbound call duty windows
  const rawWindows = Array.isArray(body.callWindows) ? body.callWindows : [];
  if (rawWindows.length > MAX_WINDOWS)
    return bad(res, `Too many call duty times (max ${MAX_WINDOWS})`);

  const callWindows = rawWindows.map((w) => ({
    type: w?.type,
    // one or more options, comma separated; kept in a fixed order
    purposeList: [
      ...new Set(
        String(w?.purpose ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ],
    start: normTime(w?.start),
    end: normTime(w?.end),
  }));

  for (const w of callWindows) {
    if (!CALL_TYPES.includes(w.type)) return bad(res, "Invalid call type");
    if (
      w.purposeList.length > 0 &&
      (w.type !== "outbound" ||
        w.purposeList.some((p) => !OUTBOUND_PURPOSES.includes(p)))
    ) {
      return bad(res, "Invalid outbound call option");
    }
    w.purpose = w.purposeList.length
      ? OUTBOUND_PURPOSES.filter((p) => w.purposeList.includes(p)).join(",")
      : null;
    if (w.start === null || w.end === null)
      return bad(res, `Call duty (${w.type}): set both start and end time`);
    const wErr = checkSlot(`Call duty (${w.type})`, w.start, w.end);
    if (wErr) return bad(res, wErr);

    if (
      t.shiftStart &&
      t.shiftEnd &&
      (w.start < t.shiftStart || w.end > t.shiftEnd)
    ) {
      return bad(
        res,
        `Call duty ${w.start}-${w.end} is outside office timing ${t.shiftStart}-${t.shiftEnd}`,
      );
    }
  }

  if (overlaps(callWindows)) {
    return bad(
      res,
      "Two incoming times overlap, or two outbound times overlap",
    );
  }

  // City priority
  const cityIds = Array.isArray(body.cityIds) ? body.cityIds.map(Number) : [];
  if (cityIds.some((id) => !Number.isInteger(id)))
    return bad(res, "Invalid city list");
  if (new Set(cityIds).size !== cityIds.length)
    return bad(res, "A city can only be added once per agent");

  if (!(await agentExists(agentId)))
    return res.status(404).json({ success: false, message: "Agent not found" });

  if ((await countCitiesByIds(cityIds)) !== cityIds.length)
    return bad(res, "One or more cities do not exist");

  await saveAgentSettings(
    agentId,
    { ...t, weekOff, callWindows, cityIds },
    req.user?.id,
  );
  res.json({ success: true, message: "Saved" });
});

export const addAgent = asyncHandler(async (req, res) => {
  const ivrName = String(req.body?.ivrName ?? "").trim();
  const staffName = String(req.body?.staffName ?? "").trim();
  if (!ivrName) return bad(res, "Agent name is required");
  if (ivrName.length > 100) return bad(res, "Agent name is too long");
  if (staffName.length > 150) return bad(res, "Staff name is too long");

  try {
    const id = await createAgent({ ivrName, staffName });
    res.status(201).json({ success: true, data: { id } });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") return bad(res, "An agent with this name already exists");
    throw e;
  }
});

export const getCities = asyncHandler(async (req, res) => {
  const data = await listCities();
  res.json({ success: true, data });
});

export const addCity = asyncHandler(async (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (!name) return bad(res, "City name is required");
  if (name.length > 100) return bad(res, "City name is too long");

  try {
    const id = await createCity(name);
    res.status(201).json({ success: true, data: { id, name, isActive: true } });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") return bad(res, "City already exists");
    throw e;
  }
});

export const editCity = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return bad(res, "Invalid city id");

  const name =
    req.body?.name === undefined ? undefined : String(req.body.name).trim();
  if (name !== undefined && !name) return bad(res, "City name is required");

  try {
    const ok = await updateCity(id, { name, isActive: req.body?.isActive });
    if (!ok)
      return res.status(404).json({ success: false, message: "City not found" });
    res.json({ success: true, message: "Updated" });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") return bad(res, "City already exists");
    throw e;
  }
});

/* ---------- HRMS link + absences ---------- */

export const searchHrmsStaff = asyncHandler(async (req, res) => {
  const q = String(req.query?.q ?? "").trim();
  if (q.length < 2) return res.json({ success: true, data: [] });
  const data = await searchStaff(q.slice(0, 60));
  res.json({ success: true, data });
});

export const linkAgentStaff = asyncHandler(async (req, res) => {
  const agentId = Number(req.params.agentId);
  if (!Number.isInteger(agentId) || agentId <= 0) return bad(res, "Invalid agent");
  if (!(await agentExists(agentId))) {
    return res.status(404).json({ success: false, message: "Agent not found" });
  }

  const raw = req.body?.hrmsStaffId;
  const staffId = raw === null || raw === undefined ? null : Number(raw);
  if (staffId !== null && (!Number.isInteger(staffId) || staffId <= 0))
    return bad(res, "Invalid staff");
  const sync = req.body?.sync !== false;

  try {
    const result = await linkAgent(agentId, staffId, sync, req.user?.id);
    if (result.notFound)
      return res.status(404).json({ success: false, message: "Staff not found in HRMS" });
    res.json({ success: true, data: result });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY")
      return bad(res, "This staff member is already linked to another agent");
    throw e;
  }
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const getAbsences = asyncHandler(async (req, res) => {
  const from = String(req.query?.from ?? "");
  const to = String(req.query?.to ?? "");
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || to < from)
    return bad(res, "from and to must be YYYY-MM-DD dates");
  const days = (new Date(to) - new Date(from)) / 86400000;
  if (days > 62) return bad(res, "Date range too long");

  const data = await findAbsences(from, to);
  res.json({ success: true, data });
});

export const getCallFlowData = asyncHandler(async (req, res) => {
  const weeks = Math.min(Math.max(parseInt(req.query?.weeks, 10) || 8, 1), 26);
  const data = await getCallFlow(weeks);
  res.json({ success: true, data });
});

export const pauseAgent = asyncHandler(async (req, res) => {
  const agentId = Number(req.params.agentId);
  if (!Number.isInteger(agentId) || agentId <= 0) return bad(res, "Invalid agent");
  if (!(await agentExists(agentId))) {
    return res.status(404).json({ success: false, message: "Agent not found" });
  }

  const paused = req.body?.paused === true;
  const until = req.body?.until ? String(req.body.until) : null;
  const reason = String(req.body?.reason ?? "").trim().slice(0, 150) || null;

  if (paused && until) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(until)))
      return bad(res, "Invalid date");
    const todayIst = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    if (until < todayIst) return bad(res, "Date cannot be in the past");
  }

  await setAgentPaused(agentId, { paused, until, reason }, req.user?.id);
  res.json({ success: true });
});

export const getCallRangeData = asyncHandler(async (req, res) => {
  const from = String(req.query?.from ?? "");
  const to = String(req.query?.to ?? "");
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || to < from)
    return bad(res, "from and to must be YYYY-MM-DD dates");
  const days = (new Date(to) - new Date(from)) / 86400000;
  if (days > 366) return bad(res, "Date range too long (max 1 year)");

  const data = await getCallRange(from, to);
  res.json({ success: true, data });
});