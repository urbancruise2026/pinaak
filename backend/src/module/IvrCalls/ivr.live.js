import { findContactByPhone, getAgentByPhone, getAllOpenBreaks, listAgents } from "./ivr.model.js";
import { getUnavailable } from "./ivr.shiftinfo.js";
import { getTeamBreaks } from "./ivr.breakrules.js";

// Live call board for admins: who is ringing / on a call / on break / free.
// Built from the MyOperator webhooks and kept in memory (one backend process).
// A restart empties it; calls that started before the restart are not shown.

const calls = new Map(); // callId -> { callId, direction, phone, startedAt, dept, agents: Map(agentId -> {id,name,state,since}), contact }
const TTL_MS = 90 * 60 * 1000;

const sweep = () => {
  const cut = Date.now() - TTL_MS;
  for (const [id, c] of calls) if (c.startedAt < cut) calls.delete(id);
};

const agentLegs = (body) => (body?.payload?.legs ?? []).filter((l) => l?.type === "agent");

const ensure = (body) => {
  let c = calls.get(body.session_id);
  if (!c) {
    c = {
      callId: body.session_id,
      direction: String(body.direction || "").toLowerCase(),
      phone: String(body.customer_identifier ?? ""),
      startedAt: Date.now(),
      dept: null,
      agents: new Map(),
      contact: undefined,
    };
    calls.set(c.callId, c);
  }
  return c;
};

export const trackLive = async (body, deptName) => {
  const type = body?.event_type;
  if (!type || !body?.session_id) return;
  sweep();

  if (type === "call.end" || type === "call.summary") {
    calls.delete(body.session_id);
    return;
  }

  if (type === "call.initiated") {
    ensure(body);
    return;
  }

  if (type === "call.dial_begin" || type === "call.answered") {
    const c = ensure(body);
    const outgoing = c.direction === "outgoing";
    for (const leg of agentLegs(body)) {
      const agent = await getAgentByPhone(leg.phone_number);
      if (leg.dept_id && deptName) c.dept = deptName(leg.dept_id) ?? c.dept;
      if (!agent) continue;
      let state;
      if (type === "call.answered") state = leg.result === "answered" || outgoing ? "on_call" : "ringing";
      else state = outgoing ? "calling" : leg.result === "answered" ? "on_call" : "ringing";
      const prev = c.agents.get(agent.id);
      c.agents.set(agent.id, {
        id: agent.id,
        name: agent.ivrName,
        state: prev?.state === "on_call" ? "on_call" : state,
        since: leg.answered_at ?? prev?.since ?? new Date().toISOString(),
      });
    }
    if (type === "call.answered" && outgoing) for (const a of c.agents.values()) a.state = "on_call";
  }
};

// Snapshot for the admin panel.
export const getLiveStatus = async (nowStr) => {
  sweep();
  const [agents, team] = await Promise.all([listAgents(), getTeamBreaks(nowStr)]);
  const breakBy = new Map(team.map((b) => [b.agentId, b]));
  // leave / week off / paused (Shift + HRMS), and "off duty" = break left open past shift end
  const unavail = await getUnavailable(agents.filter((a) => a.isActive).map((a) => a.id), nowStr);
  for (const ob of await getAllOpenBreaks()) {
    if (ob.agentId && !breakBy.has(ob.agentId) && !unavail.has(ob.agentId)) {
      unavail.set(ob.agentId, { kind: "offduty", label: "Off duty" });
    }
  }

  const callRows = [];
  for (const c of calls.values()) {
    if (c.contact === undefined) c.contact = await findContactByPhone(c.phone).catch(() => null);
    const list = [...c.agents.values()];
    const state = list.some((a) => a.state === "on_call") ? "on_call" : list.length ? (c.direction === "outgoing" ? "calling" : "ringing") : "in_ivr";
    callRows.push({
      callId: c.callId,
      direction: c.direction,
      phone: c.phone,
      name: c.contact?.name ?? null,
      department: c.dept,
      state,
      startedAt: new Date(c.startedAt).toISOString(),
      agents: list.map((a) => ({ id: a.id, name: a.name, state: a.state })),
    });
  }
  callRows.sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  const rank = { on_call: 0, calling: 1, ringing: 2, break: 3, free: 4, unavailable: 5 };
  const rows = agents
    .filter((a) => a.isActive)
    .map((a) => {
      // an agent can be in two calls (ringing for a new one while talking): show the strongest
      const order = { on_call: 0, calling: 1, ringing: 2 };
      let mine = null;
      let aState;
      for (const c of callRows) {
        const st = c.agents.find((x) => x.id === a.id)?.state;
        if (st && (aState === undefined || order[st] < order[aState])) {
          aState = st;
          mine = c;
        }
      }
      const brk = breakBy.get(a.id);
      const un = unavail.get(a.id) ?? null;
      const state = aState ?? (un ? "unavailable" : brk ? "break" : "free");
      return {
        id: a.id,
        name: a.ivrName,
        state,
        call: mine ? { phone: mine.phone, name: mine.name, direction: mine.direction, since: mine.startedAt } : null,
        unavailable: state === "unavailable" ? un : null,
        break: brk ? { startedAt: brk.startedAt, status: brk.status, message: brk.message } : null,
      };
    })
    .sort((x, y) => rank[x.state] - rank[y.state] || x.name.localeCompare(y.name));

  const count = (s) => rows.filter((r) => r.state === s).length;
  return {
    at: nowStr,
    counts: { onCall: count("on_call") + count("calling"), ringing: count("ringing"), onBreak: count("break"), free: count("free"), unavailable: count("unavailable") },
    agents: rows,
    calls: callRows,
  };
};
