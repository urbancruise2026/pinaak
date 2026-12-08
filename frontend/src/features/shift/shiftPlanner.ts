import type { CallPurpose, CallWindow, ShiftAgent } from "./shiftApi";
import { fromMin, officeFor, toMin } from "./shiftUtils";

/* ------------------------------------------------------------------ */
/* Rules (change here)                                                 */
/* ------------------------------------------------------------------ */

export const PLAN_RULES = {
  lunchMinutes: 30,
  teaMinutes: 15,
  // Minutes after the agent's shift start in which a break may START
  lunchStartFrom: 150, // 2:30
  lunchStartTo: 240, // 4:00  (lunch must begin within 4 hours)
  teaStartFrom: 300, // 5:00
  teaStartTo: 390, // 6:30
  step: 15,

  // Call capacity model
  utilisation: 0.6, // share of an hour an agent can really spend on calls
  wrapSec: 45, // after-call work per call
  defaultHandleSec: 180,
  burst: 1.3, // calls arrive in bursts, plan for 30 % more than the average
  peakAgents: 2, // busiest quarter of the day: at least 2 agents on incoming
};

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type CallFlow = {
  weeks: number;
  from: string;
  to: string;
  offsetMin: number;
  avgHandleSec: number;
  totalCalls: number;
  directionCheck: { direction: string; response: string; count: number }[];
  /** days[0 = Sunday ... 6], 48 half-hour slots, average calls per day */
  days: { inbound: number[]; missed: number[]; outbound: number[] }[];
};

export type Break = { start: string; end: string };

export type AgentPlan = {
  agentId: number;
  ivrName: string;
  lunch: Break | null;
  tea: Break | null;
  windows: CallWindow[]; // suggested + kept special outbound times
  notes: string[];
};

export type PlanResult = {
  plans: AgentPlan[];
  skipped: { agentId: number; ivrName: string; reason: string }[];
  /** agents paused in the Shift module: not planned, not counted */
  paused: { agentId: number; ivrName: string; until: string }[];
  capacityPer30: number;
  /** [dow][slot] number of agents on incoming calls (suggested / current) */
  suggestedAgents: number[][];
  currentAgents: number[][];
  stats: {
    weekInbound: number;
    weekMissedLogged: number;
    uncoveredCurrent: number;
    uncoveredSuggested: number;
  };
};

type Def = {
  agent: ShiftAgent;
  windows: CallWindow[];
  breaks: [number, number][]; // minutes
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const SLOTS = 48;
const PIECES = 96; // 15 minute pieces

const insidePiece = (p: number, s: number, e: number) => {
  const mid = p * 15 + 7.5;
  return mid >= s && mid < e;
};

export const capacityPer30 = (avgHandleSec: number) => {
  const handle = avgHandleSec > 0 ? avgHandleSec : PLAN_RULES.defaultHandleSec;
  return Math.max(
    1,
    (1800 * PLAN_RULES.utilisation) / (handle + PLAN_RULES.wrapSec),
  );
};

const fixedRanges = (a: ShiftAgent): [number, number][] =>
  a.callWindows
    .filter((w) => w.type === "outbound" && w.purpose)
    .map((w) => [toMin(w.start), toMin(w.end)] as [number, number]);

/** Per-piece availability of one agent for incoming calls on a weekday. */
function pieceAvail(
  agent: ShiftAgent,
  dow: number,
  breaks: [number, number][],
  fixed: [number, number][],
): boolean[] {
  const o = officeFor(agent, dow);
  const out: boolean[] = Array(PIECES).fill(false);
  if (!o) return out;
  const s = toMin(o.start);
  const e = toMin(o.end);
  for (let p = 0; p < PIECES; p++) {
    if (!insidePiece(p, s, e)) continue;
    if (breaks.some(([bs, be]) => insidePiece(p, bs, be))) continue;
    if (fixed.some(([fs, fe]) => insidePiece(p, fs, fe))) continue;
    out[p] = true;
  }
  return out;
}

const slotFrac = (pieces: boolean[], s: number) =>
  ((pieces[2 * s] ? 1 : 0) + (pieces[2 * s + 1] ? 1 : 0)) / 2;

/** Agents on incoming per slot, from windows already stored on the definition. */
function coverageOf(defs: Def[], dow: number): number[] {
  const k: number[] = Array(SLOTS).fill(0);
  for (const d of defs) {
    const o = officeFor(d.agent, dow);
    if (!o) continue;
    const os = toMin(o.start);
    const oe = toMin(o.end);
    const inbound = d.windows
      .filter((w) => w.type === "inbound")
      .map((w) => [toMin(w.start), toMin(w.end)] as [number, number]);
    const fixed = fixedRanges({ ...d.agent, callWindows: d.windows });
    for (let p = 0; p < PIECES; p++) {
      if (!insidePiece(p, os, oe)) continue;
      if (!inbound.some(([s, e]) => insidePiece(p, s, e))) continue;
      if (d.breaks.some(([s, e]) => insidePiece(p, s, e))) continue;
      if (fixed.some(([s, e]) => insidePiece(p, s, e))) continue;
      k[Math.floor(p / 2)] += 0.5;
    }
  }
  return k;
}

/* ------------------------------------------------------------------ */
/* Planner                                                             */
/* ------------------------------------------------------------------ */

export function planShifts(
  allAgents: ShiftAgent[],
  flow: CallFlow,
  opts: { keepSpecialOutbound?: boolean } = {},
): PlanResult {
  const keepFixed = opts.keepSpecialOutbound !== false;
  const R = PLAN_RULES;
  const cap = capacityPer30(flow.avgHandleSec);

  const skipped: PlanResult["skipped"] = [];
  const paused: PlanResult["paused"] = [];
  const agents: ShiftAgent[] = [];
  for (const a of allAgents) {
    if (!a.isActive) continue;
    if (a.isPaused) {
      paused.push({ agentId: a.id, ivrName: a.ivrName, until: a.pausedUntil });
      continue;
    }
    if (!a.shiftStart || !a.shiftEnd) {
      skipped.push({
        agentId: a.id,
        ivrName: a.ivrName,
        reason: "Office timing not set (set it with Edit or link to HRMS)",
      });
      continue;
    }
    if (a.weekOff.length >= 7) continue;
    agents.push(a);
  }

  const N = agents.length;
  const fixed = agents.map((a) => (keepFixed ? fixedRanges(a) : []));

  /* ---- demand with burst factor and floors ---- */
  const all = flow.days.flatMap((d) => d.inbound).filter((v) => v > 0);
  all.sort((x, y) => x - y);
  const peakThreshold = all.length ? all[Math.floor(all.length * 0.75)] : Infinity;

  const works = (d: number, s: number) =>
    agents.some((a) => {
      const o = officeFor(a, d);
      return o && insidePiece(2 * s, toMin(o.start), toMin(o.end));
    });

  const Dp: number[][] = flow.days.map((day, d) =>
    day.inbound.map((v, s) => {
      let need = v * R.burst;
      if (works(d, s)) {
        need = Math.max(need, cap * 0.8);
        if (v >= peakThreshold) need = Math.max(need, cap * 1.6);
      }
      return need;
    }),
  );

  const cell = (d: number, s: number, k: number) =>
    Math.max(0, Dp[d][s] - cap * k);

  /* ---- stage 1: breaks ---- */
  type B = { L: number | null; T: number | null };
  const lunchOpts: number[][] = [];
  const teaOpts: number[][] = [];
  agents.forEach((a) => {
    const s0 = toMin(a.shiftStart);
    const e0 = toMin(a.shiftEnd);
    const mk = (from: number, to: number, len: number) => {
      const r: number[] = [];
      for (let t = s0 + from; t <= s0 + to; t += R.step) {
        if (t + len <= e0) r.push(t);
      }
      return r;
    };
    lunchOpts.push(mk(R.lunchStartFrom, R.lunchStartTo, R.lunchMinutes));
    teaOpts.push(mk(R.teaStartFrom, R.teaStartTo, R.teaMinutes));
  });

  const br: B[] = agents.map((_, i) => ({
    L: lunchOpts[i].length ? lunchOpts[i][i % lunchOpts[i].length] : null,
    T: teaOpts[i].length ? teaOpts[i][i % teaOpts[i].length] : null,
  }));

  const breaksOf = (b: B): [number, number][] => {
    const r: [number, number][] = [];
    if (b.L !== null) r.push([b.L, b.L + R.lunchMinutes]);
    if (b.T !== null) r.push([b.T, b.T + R.teaMinutes]);
    return r;
  };

  const days = [0, 1, 2, 3, 4, 5, 6];

  const breakCost = () => {
    let cost = 0;
    for (const d of days) {
      const kk: number[] = Array(SLOTS).fill(0);
      const bc: number[] = Array(SLOTS).fill(0);
      agents.forEach((a, i) => {
        const withBreaks = pieceAvail(a, d, breaksOf(br[i]), fixed[i]);
        const noBreaks = pieceAvail(a, d, [], fixed[i]);
        for (let s = 0; s < SLOTS; s++) {
          kk[s] += slotFrac(withBreaks, s);
          bc[s] += slotFrac(noBreaks, s) - slotFrac(withBreaks, s);
        }
      });
      for (let s = 0; s < SLOTS; s++) {
        if (!works(d, s)) continue;
        cost +=
          cell(d, s, kk[s]) + 0.3 * Math.max(Dp[d][s], cap * 0.5) * bc[s] * bc[s];
      }
    }
    return cost;
  };

  for (let round = 0; round < 5; round++) {
    let changed = false;
    for (let i = 0; i < N; i++) {
      const Ls: (number | null)[] = lunchOpts[i].length ? lunchOpts[i] : [null];
      const Ts: (number | null)[] = teaOpts[i].length ? teaOpts[i] : [null];
      const orig = br[i];
      let best = orig;
      let bestCost = breakCost();
      for (const L of Ls) {
        for (const T of Ts) {
          br[i] = { L, T };
          const c = breakCost();
          if (c < bestCost - 1e-9) {
            bestCost = c;
            best = { L, T };
          }
        }
      }
      br[i] = best;
      if (best !== orig) changed = true;
    }
    if (!changed) break;
  }

  /* ---- stage 2: incoming / outbound per 30 minute slot ---- */
  const frac: number[][][] = agents.map((a, i) =>
    days.map((d) => {
      const p = pieceAvail(a, d, breaksOf(br[i]), fixed[i]);
      return Array.from({ length: SLOTS }, (_, s) => slotFrac(p, s));
    }),
  );
  const meanFrac: number[][] = agents.map((_, i) =>
    Array.from({ length: SLOTS }, (_, s) => {
      const vals = days.map((d) => frac[i][d][s]).filter((v) => v > 0);
      return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0;
    }),
  );

  // slots an agent can be assigned (inside Mon-Sat office hours)
  const vars: number[][] = agents.map((a) => {
    const s0 = toMin(a.shiftStart);
    const e0 = toMin(a.shiftEnd);
    const r: number[] = [];
    for (let s = 0; s < SLOTS; s++) {
      if (s * 30 + 30 > s0 && s * 30 < e0) r.push(s);
    }
    return r;
  });

  const assign: number[][] = agents.map(() => Array(SLOTS).fill(1)); // 1 = incoming
  const K: number[][] = days.map(() => Array(SLOTS).fill(0));
  agents.forEach((_, i) =>
    days.forEach((d) => {
      for (const s of vars[i]) K[d][s] += frac[i][d][s];
    }),
  );

  const OUT = 0.15 * cap;
  const SW = 0.25 * cap;
  const BAL = 0.004 * cap;

  const switches = (i: number) => {
    let n = 0;
    const v = vars[i];
    for (let x = 1; x < v.length; x++) {
      if (assign[i][v[x]] !== assign[i][v[x - 1]]) n++;
    }
    return n;
  };
  const load = (i: number) => vars[i].reduce((s, sl) => s + assign[i][sl], 0);

  /** Try to set slots [from..to] (indexes into vars[i]) to state v. Returns the cost change and applies it. */
  const applyRun = (i: number, from: number, to: number, v: number) => {
    const swBefore = switches(i);
    const loadBefore = load(i);
    let delta = 0;
    const changed: number[] = [];
    for (let x = from; x <= to; x++) {
      const s = vars[i][x];
      if (assign[i][s] === v) continue;
      changed.push(s);
      const sign = v === 1 ? 1 : -1;
      for (const d of days) {
        const f = frac[i][d][s];
        if (!f) continue;
        const before = cell(d, s, K[d][s]);
        K[d][s] += sign * f;
        delta += cell(d, s, K[d][s]) - before;
      }
      delta += v === 0 ? -OUT * meanFrac[i][s] : OUT * meanFrac[i][s];
      assign[i][s] = v;
    }
    if (changed.length === 0) return { delta: 0, changed };
    delta += SW * (switches(i) - swBefore);
    const loadAfter = load(i);
    delta += BAL * (loadAfter * loadAfter - loadBefore * loadBefore);
    return { delta, changed };
  };

  const revert = (i: number, changed: number[], v: number) => {
    const sign = v === 1 ? -1 : 1;
    for (const s of changed) {
      for (const d of days) K[d][s] += sign * frac[i][d][s];
      assign[i][s] = 1 - v;
    }
  };

  for (let iter = 0; iter < 300; iter++) {
    let best: { i: number; from: number; to: number; v: number; delta: number } | null =
      null;
    for (let i = 0; i < N; i++) {
      const n = vars[i].length;
      for (let from = 0; from < n; from++) {
        for (let to = from; to < n; to++) {
          for (const v of [0, 1]) {
            const r = applyRun(i, from, to, v);
            if (r.changed.length) {
              const better =
                r.delta < -1e-9 &&
                (!best ||
                  r.delta < best.delta - 1e-9 ||
                  (Math.abs(r.delta - best.delta) <= 1e-9 && load(i) > load(best.i)));
              if (better) best = { i, from, to, v, delta: r.delta };
              revert(i, r.changed, v);
            }
          }
        }
      }
    }
    if (!best) break;
    applyRun(best.i, best.from, best.to, best.v);
  }

  /* ---- build output ---- */
  const plans: AgentPlan[] = agents.map((a, i) => {
    const s0 = toMin(a.shiftStart);
    const e0 = toMin(a.shiftEnd);
    const bk = breaksOf(br[i]);
    const notes: string[] = [];
    if (br[i].L === null) notes.push("No lunch slot fits this shift");
    if (br[i].T === null) notes.push("No tea slot fits this shift");

    const state: (string | null)[] = Array(PIECES).fill(null);
    for (let p = 0; p < PIECES; p++) {
      if (!insidePiece(p, s0, e0)) continue;
      if (bk.some(([s, e]) => insidePiece(p, s, e))) continue;
      if (fixed[i].some(([s, e]) => insidePiece(p, s, e))) continue;
      state[p] = assign[i][Math.floor(p / 2)] === 1 ? "inbound" : "outbound";
    }

    // A 15 minute leftover next to a break is merged into the block beside it
    for (let q = 0; q < PIECES; q++) {
      const cur = state[q];
      if (!cur) continue;
      const prev = q > 0 ? state[q - 1] : null;
      const next = q < PIECES - 1 ? state[q + 1] : null;
      const alone = prev !== cur && next !== cur;
      if (!alone) continue;
      const target = prev ?? next;
      if (target && target !== cur) state[q] = target;
    }

    const windows: CallWindow[] = [];
    let p = 0;
    while (p < PIECES) {
      const st = state[p];
      if (!st) {
        p++;
        continue;
      }
      let q = p;
      while (q + 1 < PIECES && state[q + 1] === st) q++;
      windows.push({
        type: st as "inbound" | "outbound",
        purpose: "" as CallPurpose,
        start: fromMin(Math.max(p * 15, s0)),
        end: fromMin(Math.min((q + 1) * 15, e0)),
      });
      p = q + 1;
    }
    if (keepFixed) {
      for (const w of a.callWindows) {
        if (w.type === "outbound" && w.purpose) windows.push({ ...w });
      }
    }
    windows.sort((x, y) => toMin(x.start) - toMin(y.start));
    if (windows.length > 20) notes.push("More than 20 call windows");

    return {
      agentId: a.id,
      ivrName: a.ivrName,
      lunch: br[i].L === null ? null : { start: fromMin(br[i].L!), end: fromMin(br[i].L! + R.lunchMinutes) },
      tea: br[i].T === null ? null : { start: fromMin(br[i].T!), end: fromMin(br[i].T! + R.teaMinutes) },
      windows,
      notes,
    };
  });

  /* ---- before / after estimate (same model for both) ---- */
  const toDef = (a: ShiftAgent, p: AgentPlan | null): Def => {
    if (!p) {
      const bk: [number, number][] = [];
      if (a.break1Start && a.break1End) bk.push([toMin(a.break1Start), toMin(a.break1End)]);
      if (a.break2Start && a.break2End) bk.push([toMin(a.break2Start), toMin(a.break2End)]);
      return { agent: a, windows: a.callWindows, breaks: bk };
    }
    const bk: [number, number][] = [];
    if (p.lunch) bk.push([toMin(p.lunch.start), toMin(p.lunch.end)]);
    if (p.tea) bk.push([toMin(p.tea.start), toMin(p.tea.end)]);
    return { agent: a, windows: p.windows, breaks: bk };
  };

  const planById = new Map(plans.map((p) => [p.agentId, p]));
  const activeAgents = allAgents.filter((a) => a.isActive && !a.isPaused);
  const currentDefs = activeAgents.map((a) => toDef(a, null));
  const suggestedDefs = activeAgents.map((a) => toDef(a, planById.get(a.id) ?? null));

  const currentAgents = days.map((d) => coverageOf(currentDefs, d));
  const suggestedAgents = days.map((d) => coverageOf(suggestedDefs, d));

  let weekInbound = 0;
  let weekMissedLogged = 0;
  let uncoveredCurrent = 0;
  let uncoveredSuggested = 0;
  for (const d of days) {
    for (let s = 0; s < SLOTS; s++) {
      const D = flow.days[d].inbound[s];
      weekInbound += D;
      weekMissedLogged += flow.days[d].missed[s];
      uncoveredCurrent += Math.max(0, D - cap * currentAgents[d][s]);
      uncoveredSuggested += Math.max(0, D - cap * suggestedAgents[d][s]);
    }
  }

  return {
    plans,
    skipped,
    paused,
    capacityPer30: cap,
    suggestedAgents,
    currentAgents,
    stats: { weekInbound, weekMissedLogged, uncoveredCurrent, uncoveredSuggested },
  };
}