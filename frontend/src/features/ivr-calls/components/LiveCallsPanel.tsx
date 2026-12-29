"use client";

import React from "react";
import { ChevronRight, Phone, X } from "lucide-react";
import { getLiveStatus } from "../ivrApi";
import type { LiveAgent, LiveCall, LiveStatus } from "../ivr.types";
import { useIvrAllowed } from "../useIvrAllowed";

// Side panel for admins / SEO TL (everyone the backend lets into GET /ivr/live):
// who is ringing, on a call, on break or free - refreshed every 5 seconds.
// Other users get a 403 on the first request and the panel never shows.
// Mount once next to <IvrCallPopup /> in the root layout.

const DOT: Record<string, string> = {
  on_call: "bg-emerald-500",
  calling: "bg-emerald-500",
  ringing: "bg-blue-500 animate-pulse",
  break: "bg-orange-500",
  free: "bg-slate-300",
  unavailable: "bg-slate-400",
};
const LABEL: Record<string, string> = {
  on_call: "On call",
  calling: "Calling customer",
  ringing: "Ringing",
  break: "On break",
  free: "Free",
  unavailable: "Unavailable",
};
const BREAK_TEXT: Record<string, string> = { green: "text-green-700", orange: "text-orange-700", red: "text-red-700" };

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
const since = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? "just now" : `${m} min`;
};

const AgentRow: React.FC<{ a: LiveAgent }> = ({ a }) => (
  <li className={`rounded-lg border border-slate-200 px-2.5 py-1.5 ${a.state === "unavailable" ? "bg-slate-100 opacity-70" : "bg-white"}`}>
    <div className="flex items-center gap-2">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.state]}`} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{a.name}</span>
      <span className="text-[11px] font-semibold text-slate-500">{a.state === "unavailable" && a.unavailable ? a.unavailable.label : LABEL[a.state]}</span>
    </div>
    {a.call && (
      <p className="mt-0.5 truncate pl-4 text-xs text-slate-600">
        {a.call.direction === "outgoing" ? "to" : "from"} {a.call.name || a.call.phone} - {since(a.call.since)}
      </p>
    )}
    {a.break && (
      <p className={`mt-0.5 pl-4 text-xs ${BREAK_TEXT[a.break.status] ?? ""}`}>
        since {a.break.startedAt.slice(11, 16)} - {a.break.message}
      </p>
    )}
  </li>
);

const LiveCallsPanel: React.FC = () => {
  const [data, setData] = React.useState<LiveStatus | null>(null);
  const { allowed, deny } = useIvrAllowed();
  const [open, setOpen] = React.useState(false);
  // Global call toasts: every new call (any agent, or not yet assigned to anyone).
  const [toasts, setToasts] = React.useState<LiveCall[]>([]);
  const seenCalls = React.useRef<Set<string> | null>(null);

  React.useEffect(() => {
    try {
      setOpen(window.localStorage.getItem("ivrLiveOpen") === "1");
    } catch {
      /* ignore */
    }
  }, []);
  const toggle = (v: boolean) => {
    setOpen(v);
    try {
      window.localStorage.setItem("ivrLiveOpen", v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  React.useEffect(() => {
    if (!allowed) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const d = await getLiveStatus();
        if (stop) return;
        setData(d);
        const ids = new Set(d.calls.map((c) => c.callId));
        if (seenCalls.current === null) {
          seenCalls.current = ids;
        } else {
          const fresh = d.calls.filter((c) => !seenCalls.current!.has(c.callId));
          seenCalls.current = ids;
          if (fresh.length) {
            setToasts((t) => [...t.filter((x) => !fresh.some((f) => f.callId === x.callId)), ...fresh].slice(-4));
            fresh.forEach((f) => setTimeout(() => setToasts((t) => t.filter((x) => x.callId !== f.callId)), 12000));
          }
        }
      } catch (e) {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403 || status === 404) {
          if (!stop) deny(); // not an admin: never show, stop polling
        }
      }
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [allowed, deny]);

  if (!allowed || !data) return null;
  const busy = data.counts.onCall + data.counts.ringing;

  const toastLayer = toasts.length ? (
    <div className="fixed bottom-4 left-4 z-[55] flex w-[300px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((c) => (
        <div key={c.callId} className="rounded-xl border border-slate-300 bg-white p-3 shadow-xl">
          <div className="flex items-start gap-2">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate text-sm font-bold text-slate-900">
                {c.direction === "outgoing" ? "Outgoing to" : "Incoming from"} {c.name || c.phone}
              </p>
              <p className="text-slate-600">
                {c.agents.length ? c.agents.map((a) => a.name).join(", ") : "No agent yet (IVR / not assigned)"}
                {c.department ? ` - ${c.department}` : ""}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setToasts((t) => t.filter((x) => x.callId !== c.callId))}
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  ) : null;

  if (!open) {
    return (
      <>
      {toastLayer}
      <button
        type="button"
        onClick={() => toggle(true)}
        className="fixed right-0 top-1/3 z-40 flex items-center gap-1.5 rounded-l-xl border border-r-0 border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 shadow-lg hover:bg-slate-50"
        title="Live calls"
      >
        <Phone className="h-4 w-4 text-emerald-600" />
        {busy > 0 && <span className="rounded-full bg-emerald-600 px-1.5 text-white">{busy}</span>}
        Live
      </button>
      </>
    );
  }

  return (
    <>
    {toastLayer}
    <aside className="fixed right-0 top-16 z-40 flex max-h-[80vh] w-[300px] max-w-[calc(100vw-1rem)] flex-col rounded-l-2xl border border-r-0 border-slate-300 bg-slate-50 shadow-2xl">
      <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2">
        <Phone className="h-4 w-4 text-emerald-600" />
        <span className="flex-1 text-sm font-extrabold text-slate-900">Live calls</span>
        <button type="button" onClick={() => toggle(false)} aria-label="Hide" className="rounded p-1 text-slate-500 hover:bg-slate-200">
          <ChevronRight className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => deny()} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-slate-200">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex gap-1.5 px-3 py-2 text-[11px] font-bold">
        <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">On call {data.counts.onCall}</span>
        <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">Ringing {data.counts.ringing}</span>
        <span className="rounded bg-orange-100 px-2 py-0.5 text-orange-800">Break {data.counts.onBreak}</span>
        <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-700">Free {data.counts.free}</span>
        {data.counts.unavailable > 0 && (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-500">Away {data.counts.unavailable}</span>
        )}
      </div>

      <div className="space-y-3 overflow-y-auto px-3 pb-3">
        {data.calls.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Calls now</p>
            <ul className="space-y-1">
              {data.calls.map((c) => (
                <li key={c.callId} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-slate-800">{c.name || c.phone}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${c.direction === "outgoing" ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"}`}>
                      {c.direction === "outgoing" ? "OUT" : "IN"}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    {c.state === "in_ivr" ? "In IVR, no agent yet" : c.state === "ringing" ? "Ringing" : c.state === "calling" ? "Dialling customer" : "Connected"}
                    {c.department ? ` - ${c.department}` : ""}
                    {c.agents.length ? ` - ${c.agents.map((a) => a.name).join(", ")}` : ""} - since {hhmm(c.startedAt)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Agents</p>
          <ul className="space-y-1">
            {data.agents.map((a) => (
              <AgentRow key={a.id} a={a} />
            ))}
          </ul>
        </div>
      </div>
    </aside>
    </>
  );
};

export default LiveCallsPanel;
