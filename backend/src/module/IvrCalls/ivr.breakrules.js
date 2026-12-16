import { BREAK_ALERT_AT, BREAK_RED_AT, MANAGE_STAFF_IDS } from "./ivr.constants.js";
import { emitTo } from "./ivr.socket.js";
import * as model from "./ivr.model.js";
import { isWorkingNow } from "./ivr.utils.js";
import { getShiftInfo, getUnavailable, isInShift, isShiftEndRow } from "./ivr.shiftinfo.js";

// Agent break times come from the Shift module (shift_agent_settings):
// break 1 = "Break", break 2 = "Tea break". Admin edits them on the Shift page.

const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};
const istMinutes = (istString) => toMin(String(istString).slice(11, 16));
const hhmm = (istString) => String(istString).slice(11, 16);

// What an agent's running break looks like against the schedule.
//  green  = started inside a scheduled slot and not past its end
//  red    = past the end of the slot (extra time) - or past the auto-end limit
//  orange = started outside any scheduled slot
export const describeBreak = (open, slots, nowStr) => {
  const startMin = istMinutes(open.startedAt);
  const nowMin = istMinutes(nowStr);
  const slot = (slots || []).find((s) => startMin >= toMin(s.start) && startMin <= toMin(s.end)) || null;
  const minutes = Math.max(0, nowMin - startMin);
  const sched = (slots || []).map((s) => `${s.label} ${s.start}-${s.end}`).join(", ");
  const who = open.agentName;

  if (!slot) {
    return {
      status: "orange",
      slot: null,
      minutes,
      message: `${who} is on break since ${hhmm(open.startedAt)}, outside the scheduled time${sched ? ` (${sched})` : " (no break time set in Shift)"}.`,
    };
  }
  const over = nowMin - toMin(slot.end);
  if (over > 0) {
    return {
      status: "red",
      slot,
      minutes,
      overMinutes: over,
      message: `${who} is on ${slot.label.toLowerCase()} (${slot.start}-${slot.end}) and is ${over} min over the time.`,
    };
  }
  return {
    status: "green",
    slot,
    minutes,
    message: `${who} is on ${slot.label.toLowerCase()} between ${slot.start} and ${slot.end} (as scheduled).`,
  };
};

export const levelFor = (count) => (count >= BREAK_RED_AT ? "red" : count >= BREAK_ALERT_AT ? "orange" : "none");

// Everyone currently on break, with schedule status.
export const getTeamBreaks = async (nowStr) => {
  // "End shift" rows are not breaks: no break chip, no crowd count, no warnings
  const all = (await model.getAllOpenBreaks()).filter((b) => !isShiftEndRow(b));
  // a break still open outside shift time (after shift end / before start+10 min next day) is not a break
  const info = await getShiftInfo(all.map((b) => b.agentId).filter(Boolean));
  // an agent on week off / leave / paused is never shown as "on break" (e.g. a break left open yesterday)
  const away = await getUnavailable(all.map((b) => b.agentId).filter(Boolean), nowStr);
  const open = all.filter((b) => !b.agentId || (!away.has(b.agentId) && isInShift(info.get(b.agentId), nowStr)));
  const slots = await model.getShiftSlots(open.map((b) => b.agentId).filter(Boolean));
  return open.map((b) => ({
    breakId: b.id,
    agentId: b.agentId,
    agentName: b.agentName,
    startedAt: b.startedAt,
    ...describeBreak(b, slots.get(b.agentId), nowStr),
  }));
};

// Shown to the agent BEFORE the break starts.
export const previewBreak = async (agent, nowStr) => {
  const team = (await getTeamBreaks(nowStr)).filter((b) => b.agentId !== agent.id);
  const slots = (await model.getShiftSlots([agent.id])).get(agent.id) || [];
  const mine = describeBreak({ startedAt: nowStr, agentName: agent.ivrName }, slots, nowStr);
  const total = team.length + 1; // including this agent
  const working = isWorkingNow(nowStr);
  const level = working ? levelFor(total) : "none";
  let message = null;
  if (team.length > 0) {
    message = `${team.map((t) => t.agentName).join(", ")} ${team.length > 1 ? "are" : "is"} already on break. If you go now, ${total} agents will be on break.`;
  }
  return {
    onBreak: team,
    total,
    level,
    message,
    mySlots: slots,
    mySchedule: {
      status: mine.status === "green" ? "green" : "orange",
      message:
        mine.status === "green"
          ? `Your ${mine.slot.label.toLowerCase()} is ${mine.slot.start}-${mine.slot.end} - you are within it.`
          : slots.length
            ? `Now is outside your scheduled break time (${slots.map((s) => `${s.label} ${s.start}-${s.end}`).join(", ")}).`
            : "No break time is set for you in Shift.",
    },
  };
};

const alertStaffIds = () => {
  const extra = String(process.env.IVR_ALERT_STAFF_IDS || "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter(Boolean);
  return [...new Set([...MANAGE_STAFF_IDS, ...extra])];
};

// After a break starts: more than 2 agents on break during working hours -> admin pop-up.
export const notifyIfCrowded = async (nowStr) => {
  if (!isWorkingNow(nowStr)) return null;
  const team = await getTeamBreaks(nowStr);
  const level = levelFor(team.length);
  if (level === "none") return null;
  const payload = {
    level,
    count: team.length,
    at: nowStr,
    message: `${team.length} agents are on break at the same time.`,
    agents: team.map((t) => ({ agentName: t.agentName, startedAt: t.startedAt, status: t.status, message: t.message })),
  };
  emitTo(alertStaffIds().map((id) => `user_${id}`), "ivr:break-alert", payload);
  return payload;
};

// Agents who pressed End shift and have not pressed Start shift yet.
export const getOffDuty = async () => {
  const open = (await model.getAllOpenBreaks()).filter(isShiftEndRow);
  return open.map((b) => ({ breakId: b.id, agentId: b.agentId, agentName: b.agentName, startedAt: b.startedAt }));
};
