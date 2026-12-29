"use client";

import React from "react";
import { Coffee, X } from "lucide-react";
import { getTeamBreakNotice } from "../ivrApi";
import type { TeamBreak } from "../ivr.types";
import { useIvrAllowed } from "../useIvrAllowed";

// "Agent X started a break" toast for every agent and admin with IVR access.
// Polls GET /ivr/breaks/team every 6s; the first load only remembers who is
// already on break (no toast), later new break ids show a toast for 20s.
// Mount once next to <IvrCallPopup /> in the root layout.
type Toast = { key: number; b: TeamBreak; count: number; level: string; shiftEnd?: boolean };

const TONE: Record<string, string> = {
  green: "border-green-400 bg-green-50 text-green-900",
  orange: "border-orange-400 bg-orange-50 text-orange-900",
  red: "border-red-400 bg-red-50 text-red-900",
};

const BreakNoticePopup: React.FC = () => {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const { allowed, deny } = useIvrAllowed();
  const seen = React.useRef<Set<number> | null>(null);
  const seenOff = React.useRef<Set<number> | null>(null);

  React.useEffect(() => {
    if (!allowed) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const d = await getTeamBreakNotice();
        if (stop) return;
        const ids = new Set(d.breaks.map((b) => b.breakId));
        if (seen.current === null) {
          seen.current = ids; // first load: do not announce old breaks
          seenOff.current = new Set((d.offDuty ?? []).map((o) => o.breakId));
          return;
        }
        const fresh = d.breaks.filter((b) => !seen.current!.has(b.breakId));
        seen.current = ids;
        // agents who pressed End shift: "X ended the shift" (no crowd count, no warning colour)
        const offIds = new Set((d.offDuty ?? []).map((o) => o.breakId));
        const freshOff = seenOff.current === null ? [] : (d.offDuty ?? []).filter((o) => !seenOff.current!.has(o.breakId));
        seenOff.current = offIds;
        const offToasts: Toast[] = freshOff.map((o) => ({
          key: o.breakId,
          b: { breakId: o.breakId, agentId: o.agentId, agentName: o.agentName, startedAt: o.startedAt, status: "green", minutes: 0, slot: null, message: "" },
          count: 0,
          level: "none",
          shiftEnd: true,
        }));
        if (fresh.length || offToasts.length) {
          const add: Toast[] = [...fresh.map((b) => ({ key: b.breakId, b, count: d.count, level: d.level })), ...offToasts];
          setToasts((t) => [...t.filter((x) => !add.some((a) => a.key === x.key)), ...add].slice(-4));
          add.forEach((a) => setTimeout(() => setToasts((t) => t.filter((x) => x.key !== a.key)), 20000));
        }
      } catch (e) {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403 || status === 404) deny();
      }
    };
    load();
    const t = setInterval(load, 6000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [allowed, deny]);

  if (!toasts.length) return null;
  return (
    <div className="fixed right-4 top-24 z-[55] flex w-[320px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map(({ key, b, count, level, shiftEnd }) => {
        if (shiftEnd) {
          return (
            <div key={key} className="rounded-xl border-2 border-slate-300 bg-slate-50 p-3 text-slate-800 shadow-xl">
              <div className="flex items-start gap-2">
                <Coffee className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="min-w-0 flex-1 text-sm font-bold">
                  {b.agentName} ended the shift <span className="text-xs font-normal">({b.startedAt.slice(11, 16)})</span>
                </p>
                <button type="button" aria-label="Close" onClick={() => setToasts((t) => t.filter((x) => x.key !== key))} className="rounded p-1 hover:bg-black/10">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        }
        const tone = level === "red" ? "red" : level === "orange" ? "orange" : b.status;
        return (
          <div key={key} className={`rounded-xl border-2 p-3 shadow-xl ${TONE[tone] ?? TONE.green}`}>
            <div className="flex items-start gap-2">
              <Coffee className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{b.agentName} started a break</p>
                <p className="text-xs">
                  {b.startedAt.slice(11, 16)} - {b.message}
                </p>
                <p className="text-xs font-semibold">{count} agent{count === 1 ? "" : "s"} on break now</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setToasts((t) => t.filter((x) => x.key !== key))}
                className="rounded p-1 hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default BreakNoticePopup;
