"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Clock,
  Target,
  PhoneIncoming,
  PhoneOutgoing,
  UserX,
  Users,
} from "lucide-react";
import type { ShiftAbsence, ShiftAgent } from "../shiftApi";
import {
  DAYS_FULL,
  DAYS_SHORT,
  Slot,
  SlotEntry,
  buildRoster,
  fmt12,
  fmtRange,
  fromMin,
  officeFor,
  purposeClass,
  purposeLabel,
  toMin,
  weekDates,
} from "../shiftUtils";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

// Daily lead target: how many leads should be done by each time (fixed values)
const DAILY_TARGETS = [
  { time: "13:00", label: "01:00 PM", leads: 35 },
  { time: "15:30", label: "03:30 PM", leads: 80 },
  { time: "18:30", label: "06:30 PM", leads: 120 },
];

export default function DayRoster({
  agents,
  absences = [],
}: {
  agents: ShiftAgent[];
  absences?: ShiftAbsence[];
}) {
  const today = new Date().getDay();
  const [dow, setDow] = useState(today);

  const week = useMemo(() => weekDates(), []);
  const dateStr = week.byDow[dow];

  // People on approved leave / marked absent on the selected date
  const away = useMemo(() => {
    const paused = agents
      .filter(
        (a) =>
          a.isActive && a.isPaused && (!a.pausedUntil || dateStr <= a.pausedUntil),
      )
      .map((a) => ({
        agentId: a.id,
        date: dateStr,
        kind: "paused" as const,
        leaveType: a.pausedReason,
        half: false,
        agent: a,
      }));
    const pausedIds = new Set(paused.map((p) => p.agentId));
    const others = absences
      .filter((x) => x.date === dateStr && !pausedIds.has(x.agentId))
      .map((x) => ({ ...x, agent: agents.find((a) => a.id === x.agentId) }))
      .filter((x) => x.agent && x.agent.isActive);
    return [...paused, ...others];
  }, [absences, agents, dateStr]);
  const fullyAway = useMemo(
    () => new Set(away.filter((x) => !x.half).map((x) => x.agentId)),
    [away],
  );

  const roster = useMemo(
    () => buildRoster(agents.filter((a) => !fullyAway.has(a.id)), dow),
    [agents, fullyAway, dow],
  );

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isToday = dow === today;

  const noInbound = roster.slots.filter((s) => s.inbound.length === 0).length;

  // Split the day into two halves, shown side by side
  const half = Math.ceil(roster.slots.length / 2);
  const firstHalf = roster.slots.slice(0, half);
  const secondHalf = roster.slots.slice(half);

  return (
    <div className="space-y-4">
      {/* Daily target */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-orange-200/60 bg-white p-3 shadow-sm">
        <span className="flex items-center gap-2 pr-2 text-lg font-bold text-slate-800">
          <Target className="h-5 w-5 text-orange-600" /> Daily Target
        </span>
        {(() => {
          const nextIdx = isToday
            ? DAILY_TARGETS.findIndex((t) => nowMin < toMin(t.time))
            : -1;
          return DAILY_TARGETS.map((t, i) => {
            const passed = isToday && nowMin >= toMin(t.time);
            const next = i === nextIdx;
            return (
              <div
                key={t.time}
                className={`flex items-center gap-3 rounded-xl border px-4 py-2 ${
                  next
                    ? "border-orange-400 bg-orange-50 shadow-sm"
                    : passed
                      ? "border-emerald-200 bg-emerald-50"
                      : "border-slate-200 bg-slate-50"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-500">By {t.label}</p>
                  <p
                    className={`text-2xl font-extrabold leading-tight ${
                      next ? "text-orange-700" : passed ? "text-emerald-700" : "text-slate-800"
                    }`}
                  >
                    {t.leads} <span className="text-base font-bold">leads</span>
                  </p>
                </div>
                {passed && <CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                {next && (
                  <span className="rounded bg-orange-600 px-1.5 py-0.5 text-xs font-bold uppercase text-white">
                    Next
                  </span>
                )}
              </div>
            );
          });
        })()}
      </div>

      {/* Day tabs + working + week off, all in one row */}
      <div className="space-y-3 rounded-2xl border border-slate-200/60 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="flex flex-wrap gap-2">
          {DAY_ORDER.map((d) => (
            <button
              key={d}
              onClick={() => setDow(d)}
              className={`rounded-xl px-4 py-2 text-base font-bold transition ${
                dow === d
                  ? "bg-orange-600 text-white shadow-lg shadow-orange-500/30"
                  : "bg-slate-100 text-slate-600 hover:bg-orange-50 hover:text-orange-600"
              }`}
            >
              {DAYS_SHORT[d]}
              <span
                className={`ml-1 text-xs font-medium ${
                  dow === d ? "text-orange-100" : "text-slate-400"
                }`}
              >
                {Number(week.byDow[d].slice(8))}
              </span>
              {d === today && (
                <span
                  className={`ml-1.5 text-[10px] font-bold uppercase ${
                    dow === d ? "text-orange-100" : "text-orange-500"
                  }`}
                >
                  Today
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Right side: week off + on leave / absent / paused */}
        <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-x-6 gap-y-2 border-l-2 border-slate-200 pl-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 text-base font-bold text-slate-800">
            <CalendarOff className="h-5 w-5 text-red-500" />
            Week off
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-sm text-red-700">
              {roster.off.length}
            </span>
          </span>
          {roster.off.length === 0 && (
            <span className="text-sm text-slate-400">No one</span>
          )}
          {roster.off.map((a) => (
            <span
              key={a.id}
              className="rounded-lg bg-red-50 px-2.5 py-1 text-sm font-semibold text-red-700"
            >
              {a.ivrName}
            </span>
          ))}
          {roster.noOffice.length > 0 && (
            <span className="text-xs text-amber-700">
              Office timing not set: {roster.noOffice.map((a) => a.ivrName).join(", ")}
            </span>
          )}
        </div>

        {away.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-l border-slate-200 pl-6">
            <span className="flex items-center gap-2 text-base font-bold text-slate-800">
              <UserX className="h-5 w-5 text-rose-500" />
              On leave / Absent / Paused
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-sm text-rose-700">
                {away.length}
              </span>
            </span>
            {away.map((x) => (
              <span
                key={x.agentId}
                className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${
                  x.half
                    ? "bg-amber-50 text-amber-800"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {x.agent!.ivrName}{" "}
                <span className="font-medium opacity-80">
                  (
                  {x.kind === "absent"
                    ? "Absent"
                    : x.kind === "paused"
                      ? `Paused${x.leaveType ? `: ${x.leaveType}` : ""}`
                      : `${x.half ? "Half day " : ""}${x.leaveType || "Leave"}`}
                  )
                </span>
              </span>
            ))}
          </div>
        )}
        </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="flex items-center gap-2 text-base font-bold text-slate-800">
            <Users className="h-5 w-5 text-orange-600" />
            Working on {DAYS_FULL[dow]}
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-sm text-orange-700">
              {roster.working.length}
            </span>
          </span>
          {roster.working.length === 0 && (
            <span className="text-sm text-slate-400">No one is scheduled</span>
          )}
          {roster.working.map((a) => {
            const o = officeFor(a, dow)!;
            return (
              <span
                key={a.id}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm"
              >
                <span className="font-semibold text-slate-800">{a.ivrName}</span>{" "}
                <span className="text-slate-500">{fmtRange(o.start, o.end)}</span>
              </span>
            );
          })}
        </div>

      </div>

      {noInbound > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-base font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4" />
          {noInbound} time {noInbound === 1 ? "slot has" : "slots have"} no one on
          incoming calls
        </div>
      )}

      {/* Day split in two halves, side by side */}
      {roster.slots.length === 0 ? (
        <div className="rounded-2xl border bg-white p-10 text-center text-slate-400">
          Nothing scheduled for {DAYS_FULL[dow]}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <SlotTable title="Morning Shift" slots={firstHalf} isToday={isToday} nowMin={nowMin} />
          {secondHalf.length > 0 && (
            <SlotTable title="Afternoon Shift" slots={secondHalf} isToday={isToday} nowMin={nowMin} />
          )}
        </div>
      )}
    </div>
  );
}

function SlotTable({
  title,
  slots,
  isToday,
  nowMin,
}: {
  title: string;
  slots: Slot[];
  isToday: boolean;
  nowMin: number;
}) {
  const label = `${fmt12(fromMin(slots[0].start))} – ${fmt12(
    fromMin(slots[slots.length - 1].end),
  )}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-xl shadow-slate-200/50">
      <div className="flex items-center gap-2 border-b border-orange-100 bg-orange-50/60 px-4 py-3 text-base font-bold text-slate-800">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-100">
          <Clock className="h-4 w-4 text-orange-600" />
        </span>
        {title} ({label})
      </div>
      <table className="w-full table-fixed border-collapse text-left">
        <thead>
          <tr className="bg-orange-700 text-sm text-white">
            <th className="w-32 p-3 pl-5">Time</th>
            <th className="p-3">
              <span className="flex items-center gap-1.5">
                <PhoneIncoming className="h-4 w-4" /> Incoming
              </span>
            </th>
            <th className="p-3">
              <span className="flex items-center gap-1.5">
                <PhoneOutgoing className="h-4 w-4" /> Outbound
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {slots.map((s) => {
            const isNow = isToday && nowMin >= s.start && nowMin < s.end;
            return (
              <tr
                key={s.start}
                className={`border-t border-slate-100 ${isNow ? "bg-orange-50" : ""}`}
              >
                <td className="p-3 pl-5 text-base font-semibold text-slate-700">
                  {fmt12(fromMin(s.start))}
                  {isNow && (
                    <span className="ml-1.5 rounded bg-orange-600 px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                      Now
                    </span>
                  )}
                </td>
                <td className="p-3">
                  <Names entries={s.inbound} outbound={false} />
                </td>
                <td className="p-3">
                  <Names entries={s.outbound} outbound />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Names({ entries, outbound }: { entries: SlotEntry[]; outbound: boolean }) {
  if (entries.length === 0) {
    return <span className="text-sm font-semibold text-red-400">No one</span>;
  }

  const chipClass = (e: SlotEntry) => {
    if (!outbound) return "bg-blue-100 text-blue-800";
    return purposeClass(e.purpose, "bg-emerald-100 text-emerald-800");
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((e) => (
        <span
          key={e.agent.id}
          className={`rounded-full px-3 py-1 text-sm font-semibold ${chipClass(e)}`}
        >
          {e.agent.ivrName}
          {outbound && e.purpose && (
            <span className="ml-1 font-medium opacity-80">
              ({purposeLabel(e.purpose)})
            </span>
          )}
        </span>
      ))}
    </div>
  );
}