"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Coffee,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Sparkles,
  Utensils,
} from "lucide-react";
import {
  CallFlowData,
  CallRangeData,
  ShiftAgent,
  ShiftAgentPayload,
  fetchCallFlow,
  fetchCallRange,
} from "../shiftApi";
import {
  AgentPlan,
  PLAN_RULES,
  planShifts,
} from "../shiftPlanner";
import {
  DAYS_SHORT,
  fmt12,
  fmtRange,
  fmtWindow,
  purposeClass,
  toMin,
  toPayload,
  validateDraft,
  weekDates,
} from "../shiftUtils";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

type Props = {
  agents: ShiftAgent[];
  canEdit: boolean;
  onSave: (agent: ShiftAgent, payload: ShiftAgentPayload) => Promise<void>;
  onNotify: (text: string, ok?: boolean) => void;
};

function daysAgoIso(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const errMsg = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } } };
  return err?.response?.data?.message || fallback;
};

const slotLabel = (s: number) => fmt12(`${String(Math.floor(s / 2)).padStart(2, "0")}:${s % 2 ? "30" : "00"}`);

export default function SmartPlan({ agents, canEdit, onSave, onNotify }: Props) {
  const [weeks, setWeeks] = useState(8);
  const [flow, setFlow] = useState<CallFlowData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [keepSpecial, setKeepSpecial] = useState(true);
  const [view, setView] = useState<"dow" | "all" | "week" | "custom">("dow");
  const [dow, setDow] = useState(new Date().getDay());
  const [customFrom, setCustomFrom] = useState(daysAgoIso(6));
  const [customTo, setCustomTo] = useState(daysAgoIso(0));
  const [rangeData, setRangeData] = useState<CallRangeData | null>(null);
  const [rangeLoading, setRangeLoading] = useState(false);
  const [rangeError, setRangeError] = useState("");
  const [applying, setApplying] = useState<number | "all" | null>(null);
  const [showCheck, setShowCheck] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setFlow(await fetchCallFlow(weeks));
    } catch (e) {
      setError(errMsg(e, "Could not read call data"));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeks]);

  const result = useMemo(
    () => (flow ? planShifts(agents, flow, { keepSpecialOutbound: keepSpecial }) : null),
    [agents, flow, keepSpecial],
  );

  const agentById = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const today = new Date().getDay();
  const dates = useMemo(() => weekDates(), []);

  const buildPayload = (plan: AgentPlan): ShiftAgentPayload | null => {
    const a = agentById.get(plan.agentId);
    if (!a) return null;
    return {
      ...toPayload(a),
      break1Start: plan.lunch?.start ?? "",
      break1End: plan.lunch?.end ?? "",
      break2Start: plan.tea?.start ?? "",
      break2End: plan.tea?.end ?? "",
      callWindows: plan.windows,
    };
  };

  async function apply(plans: AgentPlan[], which: number | "all") {
    if (!canEdit) return;
    setApplying(which);
    let done = 0;
    try {
      for (const plan of plans) {
        const a = agentById.get(plan.agentId);
        const payload = buildPayload(plan);
        if (!a || !payload) continue;
        const bad = validateDraft(payload);
        if (bad) throw new Error(`${a.ivrName}: ${bad}`);
        await onSave(a, payload);
        done++;
      }
      onNotify(done === 1 ? "Suggestion applied" : `Suggestion applied to ${done} agents`);
    } catch (e) {
      const m = e instanceof Error && !("response" in e) ? e.message : errMsg(e, "Failed to apply");
      onNotify(m, false);
    } finally {
      setApplying(null);
    }
  }

  /* ---------- chart data for the selected view ---------- */
  const week = useMemo(() => weekDates(), []);

  // Real counts for "This week" and "Custom" come from the server
  async function loadRange(from: string, to: string) {
    if (!from || !to) return;
    if (to < from) {
      setRangeError("End date must be after start date");
      return;
    }
    setRangeLoading(true);
    setRangeError("");
    try {
      setRangeData(await fetchCallRange(from, to));
    } catch (e) {
      setRangeData(null);
      setRangeError(errMsg(e, "Could not read calls for these dates"));
    } finally {
      setRangeLoading(false);
    }
  }

  useEffect(() => {
    if (view === "week") loadRange(week.from, week.to);
    if (view === "custom") loadRange(customFrom, customTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const isDow = view === "dow";

  // How many times each weekday occurs in the selected view (weights for the average)
  const dowWeights = useMemo(() => {
    const w = Array<number>(7).fill(0);
    if (view === "dow") {
      w[dow] = 1;
    } else if (view === "all") {
      w.fill(1);
    } else {
      const from = view === "week" ? week.from : customFrom;
      const to = view === "week" ? week.to : customTo;
      const d = new Date(`${from}T00:00:00`);
      const end = new Date(`${to}T00:00:00`);
      let n = 0;
      while (d <= end && n < 400) {
        w[d.getDay()] += 1;
        d.setDate(d.getDate() + 1);
        n++;
      }
    }
    return w;
  }, [view, dow, week, customFrom, customTo]);

  // Agents on incoming per slot: exact for one weekday, average of the included weekdays otherwise
  const agentsAvg = (src?: number[][]) => {
    const out = Array<number>(48).fill(0);
    if (!src) return out;
    const sum = dowWeights.reduce((x, y) => x + y, 0);
    if (sum === 0) return out;
    for (let s = 0; s < 48; s++) {
      let t = 0;
      for (let d = 0; d < 7; d++) t += dowWeights[d] * (src[d]?.[s] ?? 0);
      out[s] = t / sum;
    }
    return out;
  };
  const sugg = useMemo(() => agentsAvg(result?.suggestedAgents), [result, dowWeights]); // eslint-disable-line react-hooks/exhaustive-deps
  const curr = useMemo(() => agentsAvg(result?.currentAgents), [result, dowWeights]); // eslint-disable-line react-hooks/exhaustive-deps

  const series = useMemo(() => {
    const zero = () => Array<number>(48).fill(0);
    if (!flow) return { inbound: zero(), missed: zero(), outbound: zero() };
    if (view === "dow") return flow.days[dow];
    if (view === "all") {
      const sum = (key: "inbound" | "missed" | "outbound") =>
        Array.from({ length: 48 }, (_, s) =>
          flow.days.reduce((t, d) => t + d[key][s], 0) * flow.weeks,
        );
      return { inbound: sum("inbound"), missed: sum("missed"), outbound: sum("outbound") };
    }
    return rangeData?.slots ?? { inbound: zero(), missed: zero(), outbound: zero() };
  }, [flow, view, dow, rangeData]);

  const baseRange = useMemo(() => {
    const working = agents.filter((a) => a.isActive && !a.isPaused && a.shiftStart && a.shiftEnd);
    if (working.length === 0) return { from: 18, to: 42 };
    const from = Math.floor(Math.min(...working.map((a) => toMin(a.shiftStart))) / 30);
    const to = Math.ceil(Math.max(...working.map((a) => toMin(a.shiftEnd))) / 30);
    return { from, to };
  }, [agents]);

  // Graph runs only between the agents' working hours
  const range = baseRange;

  // Hover text: the real number of calls, not the average shown above the bar
  const hoverText = (s: number) => {
    const weeksN = flow?.weeks ?? weeks;
    const factor = isDow ? weeksN : 1; // weekday view shows an average per day
    const inb = Math.round((series.inbound[s] ?? 0) * factor);
    const mis = Math.round((series.missed[s] ?? 0) * factor);
    const out = Math.round((series.outbound[s] ?? 0) * factor);
    const period =
      view === "dow"
        ? `last ${weeksN} weeks, every ${DAYS_SHORT[dow]}`
        : view === "all"
          ? `last ${weeksN} weeks, all days`
          : view === "week"
            ? `this week (${week.from} to ${week.to})`
            : `${customFrom} to ${customTo}`;
    return `${slotLabel(s)} - ${slotLabel((s + 1) % 48)}\nIncoming calls: ${inb}\nMissed: ${mis}\nOutbound calls: ${out}\n(${period})`;
  };

  const maxCalls = Math.max(1, ...series.inbound.slice(range.from, range.to));
  const fmtNum = (n: number) => n.toFixed(1);

  const busiest = useMemo(() => {
    if (!flow) return null;
    let best = { d: 0, s: 0, v: 0 };
    flow.days.forEach((x, d) =>
      x.inbound.forEach((v, s) => {
        if (v > best.v) best = { d, s, v };
      }),
    );
    return best.v > 0 ? best : null;
  }, [flow]);

  const st = result?.stats;
  const coveredNow = st && st.weekInbound > 0 ? 1 - st.uncoveredCurrent / st.weekInbound : 0;
  const coveredNew = st && st.weekInbound > 0 ? 1 - st.uncoveredSuggested / st.weekInbound : 0;
  const noDutyNow = agents.every((a) => !a.callWindows.some((w) => w.type === "inbound"));

  return (
    <div className="space-y-4">
      {/* Intro + data */}
      <div className="rounded-2xl border border-orange-200/60 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800">
              <Sparkles className="h-5 w-5 text-orange-600" /> Smart Plan
            </h2>
            <p className="mt-1 text-base text-slate-500">
              Reads your call history, finds when calls come in and when they are
              missed, then suggests lunch, tea, incoming and outbound times for
              every agent so more agents are on incoming when it is busy.
            </p>
            <p className="mt-2 flex flex-wrap gap-2 text-sm font-semibold">
              <span className="rounded-full bg-orange-50 px-3 py-1 text-orange-700">
                Lunch {PLAN_RULES.lunchMinutes} min, starts {Math.floor(PLAN_RULES.lunchStartFrom / 60)}:
                {String(PLAN_RULES.lunchStartFrom % 60).padStart(2, "0")} to{" "}
                {Math.floor(PLAN_RULES.lunchStartTo / 60)}:
                {String(PLAN_RULES.lunchStartTo % 60).padStart(2, "0")} after shift start
              </span>
              <span className="rounded-full bg-orange-50 px-3 py-1 text-orange-700">
                Tea {PLAN_RULES.teaMinutes} min, starts {Math.floor(PLAN_RULES.teaStartFrom / 60)}:00 to{" "}
                {Math.floor(PLAN_RULES.teaStartTo / 60)}:{String(PLAN_RULES.teaStartTo % 60).padStart(2, "0")} after shift start
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-base font-semibold text-slate-600">
              Call history{" "}
              <select
                value={weeks}
                onChange={(e) => setWeeks(Number(e.target.value))}
                className="ml-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-base"
              >
                {[4, 8, 12, 26].map((w) => (
                  <option key={w} value={w}>
                    last {w} weeks
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-base font-semibold text-slate-600 hover:text-orange-600 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Reload
            </button>
          </div>
        </div>

        {error && <p className="mt-3 text-base font-semibold text-red-600">{error}</p>}

        {flow && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Calls analysed" value={flow.totalCalls.toLocaleString()} sub={`${flow.from} to ${flow.to}`} />
            <Stat
              label="Busiest time"
              value={busiest ? `${DAYS_SHORT[busiest.d]} ${slotLabel(busiest.s)}` : "—"}
              sub={busiest ? `about ${busiest.v.toFixed(1)} incoming calls` : "no incoming calls found"}
            />
            <Stat
              label="Missed (logged)"
              value={st ? `${Math.round(st.weekMissedLogged)}/week` : "—"}
              sub={st ? `of ${Math.round(st.weekInbound)} incoming a week` : ""}
            />
            <Stat
              label="Avg talk time"
              value={
                flow.avgHandleSec
                  ? `${Math.floor(flow.avgHandleSec / 60)}m ${flow.avgHandleSec % 60}s`
                  : "—"
              }
              sub={result ? `about ${result.capacityPer30.toFixed(1)} calls per agent / 30 min` : ""}
            />
          </div>
        )}

        {flow && flow.totalCalls === 0 && (
          <p className="mt-3 flex items-center gap-2 text-base font-semibold text-amber-700">
            <AlertTriangle className="h-4 w-4" /> No calls found in this period. Plans below only keep one agent on incoming.
          </p>
        )}

        {flow && (
          <div className="mt-3">
            <button
              onClick={() => setShowCheck((v) => !v)}
              className="text-sm font-semibold text-slate-400 hover:text-orange-600"
            >
              {showCheck ? "Hide" : "Show"} data check
            </button>
            {showCheck && (
              <div className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                <p className="mb-1">
                  Call types found (direction / response). Incoming = direction starting with &quot;in&quot;,
                  missed = response containing &quot;miss&quot;. Time shift applied: {flow.offsetMin} min.
                  If the busiest time above looks wrong (for example at night), set
                  SHIFT_CALL_TIME_OFFSET_MIN=330 in the backend .env.
                </p>
                <ul className="grid gap-x-6 sm:grid-cols-2">
                  {flow.directionCheck.map((r, i) => (
                    <li key={i}>
                      {r.direction} / {r.response}: <b>{r.count}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {loading && !flow && (
        <div className="rounded-2xl border bg-white p-10 text-center text-slate-400">
          Reading call history...
        </div>
      )}

      {result && flow && (
        <>
          {/* Before / after */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/60 bg-white p-4 shadow-sm">
              <p className="text-base font-bold text-slate-500">Current setup (estimate)</p>
              <p className="mt-1 text-3xl font-extrabold text-slate-800">
                {Math.round(coveredNow * 100)}% <span className="text-lg font-semibold text-slate-400">of incoming calls covered</span>
              </p>
              <p className="text-sm text-slate-500">
                about {Math.round(st!.uncoveredCurrent)} calls a week without enough agents
                {noDutyNow && " (no incoming duty is set for anyone yet)"}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
              <p className="text-base font-bold text-emerald-700">With this suggestion (estimate)</p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-800">
                {Math.round(coveredNew * 100)}% <span className="text-lg font-semibold text-emerald-600">of incoming calls covered</span>
              </p>
              <p className="text-sm text-emerald-700">
                about {Math.round(st!.uncoveredSuggested)} calls a week without enough agents
              </p>
            </div>
          </div>

          {/* Call flow chart */}
          <div className="rounded-2xl border border-slate-200/60 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-lg font-bold text-slate-800">Call flow and agents on incoming</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {DAY_ORDER.map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      setView("dow");
                      setDow(d);
                    }}
                    className={`rounded-lg px-3 py-1 text-base font-bold ${
                      view === "dow" && dow === d
                        ? "bg-orange-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-orange-50"
                    }`}
                  >
                    {DAYS_SHORT[d]}
                    {d === today && <span className="ml-1 text-[11px] uppercase opacity-70">today</span>}
                  </button>
                ))}
                <span className="mx-1 h-6 w-px bg-slate-200" />
                {(
                  [
                    ["all", "All"],
                    ["week", "This week"],
                    ["custom", "Custom date"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setView(k)}
                    className={`rounded-lg px-3 py-1 text-base font-bold ${
                      view === k
                        ? "bg-slate-800 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {view === "custom" && (
              <div className="mb-3 flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3">
                <label className="text-sm font-semibold text-slate-600">
                  From
                  <input
                    type="date"
                    value={customFrom}
                    max={customTo}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="ml-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-base"
                  />
                </label>
                <label className="text-sm font-semibold text-slate-600">
                  To
                  <input
                    type="date"
                    value={customTo}
                    min={customFrom}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="ml-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-base"
                  />
                </label>
                <button
                  onClick={() => loadRange(customFrom, customTo)}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  Show
                </button>
                <span className="text-sm text-slate-500">Pick one date for a single day.</span>
              </div>
            )}

            {rangeError && <p className="mb-2 text-sm font-semibold text-red-600">{rangeError}</p>}
            {rangeLoading && <p className="mb-2 text-sm text-slate-400">Loading calls...</p>}

            <div className="overflow-x-auto">
              <div className="flex min-w-max items-end gap-1.5">
                {Array.from({ length: range.to - range.from }, (_, i) => range.from + i).map((s) => {
                  const inb = series.inbound[s] ?? 0;
                  const mis = series.missed[s] ?? 0;
                  const h = Math.max(2, Math.round((inb / maxCalls) * 110));
                  const mh = inb > 0 ? Math.round((mis / inb) * h) : 0;
                  const k = sugg[s] ?? 0;
                  const kc = curr[s] ?? 0;
                  return (
                    <div key={s} className="flex w-14 flex-col items-center text-center" title={hoverText(s)}>
                      <div className="flex h-[130px] w-full flex-col items-center justify-end">
                        {inb > 0 && (
                          <span className="mb-0.5 text-xs font-bold leading-none text-slate-700">{fmtNum(inb)}</span>
                        )}
                        <div className="w-8 overflow-hidden rounded-t bg-blue-300" style={{ height: h }}>
                          <div className="w-full bg-red-400" style={{ height: mh }} />
                        </div>
                      </div>
                      <span className="mt-1 rounded bg-emerald-100 px-1.5 text-sm font-extrabold text-emerald-800" title="Agents on incoming (suggested)">
                        {k % 1 ? k.toFixed(1) : k}
                      </span>
                      <span className="text-xs text-slate-500" title="Agents on incoming (current)">
                        now {kc % 1 ? kc.toFixed(1) : kc}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">{slotLabel(s).replace(":00", "")}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              <span className="mr-1 inline-block h-2 w-3 rounded bg-blue-300 align-middle" />{" "}
              {isDow ? "average incoming calls" : "total incoming calls"} per half hour
              <span className="mx-1 ml-3 inline-block h-2 w-3 rounded bg-red-400 align-middle" /> missed
              <span className="ml-3">
                Green number = agents on incoming with the suggestion. &quot;now&quot; = agents on incoming in your current setup
                {isDow ? "." : " (average over the days in this view)."}
              </span>
            </p>
          </div>

          {/* Suggestions */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-xl shadow-slate-200/50">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-orange-50/60 px-5 py-3">
              <label className="flex items-center gap-2 text-base font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={keepSpecial}
                  onChange={(e) => setKeepSpecial(e.target.checked)}
                  className="h-4 w-4 accent-orange-600"
                />
                Keep special outbound times (Today / Last day: Missed, GAC, GAQ, WhatsApp, Corp calling)
              </label>
              {canEdit && (
                <button
                  onClick={() => apply(result.plans, "all")}
                  disabled={applying !== null || result.plans.length === 0}
                  className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2 text-base font-semibold text-white shadow hover:bg-orange-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {applying === "all" ? "Applying..." : "Apply to all agents"}
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-orange-700 text-base text-white">
                    <th className="p-3 pl-5">Agent</th>
                    <th className="p-3"><span className="flex items-center gap-1.5"><Utensils className="h-4 w-4" /> Lunch</span></th>
                    <th className="p-3"><span className="flex items-center gap-1.5"><Coffee className="h-4 w-4" /> Tea</span></th>
                    <th className="p-3"><span className="flex items-center gap-1.5"><PhoneIncoming className="h-4 w-4" /> Incoming</span></th>
                    <th className="p-3"><span className="flex items-center gap-1.5"><PhoneOutgoing className="h-4 w-4" /> Outbound</span></th>
                    {canEdit && <th className="p-3 pr-5 text-center">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {result.plans.map((p) => {
                    const a = agentById.get(p.agentId)!;
                    const inb = p.windows.filter((w) => w.type === "inbound");
                    const out = p.windows.filter((w) => w.type === "outbound");
                    const sameBreak = (s: string, e: string, cs: string, ce: string) => s === cs && e === ce;
                    const lunchChanged = !p.lunch || !sameBreak(p.lunch.start, p.lunch.end, a.break1Start, a.break1End);
                    const teaChanged = !p.tea || !sameBreak(p.tea.start, p.tea.end, a.break2Start, a.break2End);
                    return (
                      <tr key={p.agentId} className="border-t border-slate-100 align-top">
                        <td className="p-3 pl-5">
                          <p className="font-semibold text-slate-800">{p.ivrName}</p>
                          <p className="text-sm text-slate-500">{fmtRange(a.shiftStart, a.shiftEnd)}</p>
                          {p.notes.map((n) => (
                            <p key={n} className="text-sm font-semibold text-amber-700">{n}</p>
                          ))}
                        </td>
                        <td className="p-3 text-base">
                          <b className="rounded-md bg-amber-100 px-2 py-1 text-amber-900">{p.lunch ? fmtRange(p.lunch.start, p.lunch.end) : "—"}</b>
                          {lunchChanged && a.break1Start && (
                            <p className="text-sm text-slate-400 line-through">{fmtRange(a.break1Start, a.break1End)}</p>
                          )}
                        </td>
                        <td className="p-3 text-base">
                          <b className="rounded-md bg-sky-100 px-2 py-1 text-sky-900">{p.tea ? fmtRange(p.tea.start, p.tea.end) : "—"}</b>
                          {teaChanged && a.break2Start && (
                            <p className="text-sm text-slate-400 line-through">{fmtRange(a.break2Start, a.break2End)}</p>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col items-start gap-1">
                            {inb.map((w, i) => (
                              <span key={i} className="rounded-full bg-blue-100 px-3 py-0.5 text-sm font-semibold text-blue-800">
                                {fmtWindow(w)}
                              </span>
                            ))}
                            {inb.length === 0 && <span className="text-base text-slate-400">—</span>}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col items-start gap-1">
                            {out.map((w, i) => (
                              <span key={i} className={`rounded-full px-3 py-0.5 text-sm font-semibold ${purposeClass(w.purpose, "bg-emerald-100 text-emerald-800")}`}>
                                {fmtWindow(w)}
                              </span>
                            ))}
                            {out.length === 0 && <span className="text-base text-slate-400">—</span>}
                          </div>
                        </td>
                        {canEdit && (
                          <td className="p-3 pr-5 text-center">
                            <button
                              onClick={() => apply([p], p.agentId)}
                              disabled={applying !== null}
                              className="rounded-lg border border-orange-300 bg-white px-4 py-1.5 text-base font-semibold text-orange-700 hover:bg-orange-50 disabled:opacity-60"
                            >
                              {applying === p.agentId ? "Applying..." : "Apply"}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {result.plans.length === 0 && (
                    <tr>
                      <td colSpan={canEdit ? 6 : 5} className="p-10 text-center text-slate-400">
                        No agents with office timing yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {result.paused.length > 0 && (
              <div className="border-t bg-slate-50 px-5 py-3 text-base text-slate-600">
                <b>Paused (not planned):</b>{" "}
                {result.paused
                  .map((p) => `${p.ivrName}${p.until ? ` until ${p.until}` : ""}`)
                  .join(", ")}
              </div>
            )}

            {result.skipped.length > 0 && (
              <div className="border-t bg-amber-50 px-5 py-3 text-base text-amber-800">
                <b>Skipped:</b>{" "}
                {result.skipped.map((s) => `${s.ivrName} (${s.reason})`).join(", ")}
              </div>
            )}
          </div>

          <p className="text-sm text-slate-400">
            This is an estimate from past calls. It assumes the same lunch, tea and call times on every working day, and
            checks the whole week (week off included). Dates this week: {dates.from} to {dates.to}.
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-3">
      <p className="text-sm font-bold uppercase text-slate-400">{label}</p>
      <p className="text-2xl font-extrabold text-slate-800">{value}</p>
      {sub && <p className="text-sm text-slate-500">{sub}</p>}
    </div>
  );
}