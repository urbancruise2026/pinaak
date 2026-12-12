"use client";

import React from "react";
import { endMyBreak, fetchMyBreak, startMyBreak } from "../ivrSlice";
import { formatMinutes, splitDateTime } from "../ivr.utils";
import { getBreakPreview } from "../ivrApi";
import type { BreakLevel, BreakPreview } from "../ivr.types";
import { useIvrDispatch, useIvrState, useNotice } from "./shared";

const LEVEL_CLS: Record<BreakLevel | "none", string> = {
  green: "border-green-300 bg-green-50 text-green-800",
  orange: "border-orange-300 bg-orange-50 text-orange-800",
  red: "border-red-300 bg-red-50 text-red-800",
  none: "border-slate-200 bg-slate-50 text-slate-700",
};

const MO_LABEL: Record<string, { text: string; cls: string }> = {
  blocked: { text: "Calls paused in MyOperator", cls: "bg-green-100 text-green-700" },
  restored: { text: "Calls restored", cls: "bg-green-100 text-green-700" },
  off: { text: "MyOperator NOT updated (sync off on server)", cls: "bg-red-100 text-red-700" },
  not_linked: { text: "MyOperator NOT updated (agent not linked)", cls: "bg-red-100 text-red-700" },
  failed: { text: "MyOperator update FAILED", cls: "bg-red-100 text-red-700" },
  restore_failed: { text: "Restore pending - retrying", cls: "bg-orange-100 text-orange-700" },
};

// Break control shown in the page header on every tab. One Pinaak login can
// control several MyOperator agents (admin-managed mapping), so the agent is
// chosen here when there is more than one.
const BreakButton: React.FC<{ onChanged: () => void }> = ({ onChanged }) => {
  const dispatch = useIvrDispatch();
  const notice = useNotice();
  const { me, loading } = useIvrState();
  const [agentId, setAgentId] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState("");
  const [now, setNow] = React.useState(() => Date.now());
  const [preview, setPreview] = React.useState<BreakPreview | null>(null);
  const [checking, setChecking] = React.useState(false);

  React.useEffect(() => {
    dispatch(fetchMyBreak());
    const t = setInterval(() => {
      dispatch(fetchMyBreak());
      setNow(Date.now());
    }, 30000);
    return () => clearInterval(t);
  }, [dispatch]);

  // keep a valid selection
  React.useEffect(() => {
    if (!me?.agents.length) return;
    if (agentId == null || !me.agents.some((a) => a.id === agentId)) {
      const running = me.agents.find((a) => a.openBreak);
      setAgentId((running ?? me.agents[0]).id);
    }
  }, [me, agentId]);

  if (!me) return null;

  if (me.agents.length === 0) {
    return (
      <span className="rounded bg-amber-100 px-3 py-1.5 text-xs text-amber-800">
        No MyOperator agent is mapped to your login - ask an IVR admin (Agents tab).
      </span>
    );
  }

  const agent = me.agents.find((a) => a.id === agentId) ?? me.agents[0];
  const open = agent.openBreak;
  const runningMin = open
    ? Math.max(0, Math.floor((now - Date.parse(`${open.startedAt.replace(" ", "T")}+05:30`)) / 60000))
    : 0;
  const mo = open?.moState ? MO_LABEL[open.moState] : null;

  const run = async (action: () => Promise<{ warning: string | null }>, ok: string) => {
    try {
      const r = await action();
      if (r.warning) notice.error(r.warning);
      else notice.success(ok);
      onChanged();
    } catch (e) {
      notice.error(typeof e === "string" ? e : "Request failed");
    }
  };

  const doStart = () =>
    run(
      () => dispatch(startMyBreak({ agentId: agent.id, reason: reason.trim() || undefined })).unwrap(),
      `${agent.name} is on break`,
    ).then(() => {
      setReason("");
      setPreview(null);
    });

  // Ask the server first: who is already on break + is this inside my scheduled time?
  // Nothing to warn about -> start straight away, otherwise ask for confirmation.
  const start = async () => {
    setChecking(true);
    try {
      const p = await getBreakPreview(agent.id);
      if (p.onBreak.length > 0 || p.mySchedule.status !== "green") setPreview(p);
      else await doStart();
    } catch {
      await doStart(); // never block a break because the check failed
    } finally {
      setChecking(false);
    }
  };
  const end = () => run(() => dispatch(endMyBreak(agent.id)).unwrap(), `${agent.name} is back`);
  // After shift end: no preview / warning, just record the end of the shift.
  const endShift = () =>
    run(() => dispatch(startMyBreak({ agentId: agent.id, endShift: true })).unwrap(), `${agent.name} ended the shift`);
  const startShift = () => run(() => dispatch(endMyBreak(agent.id)).unwrap(), `${agent.name} started the shift`);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-white px-3 py-1.5">
      {me.agents.length > 1 ? (
        <select
          value={agent.id}
          onChange={(e) => setAgentId(Number(e.target.value))}
          className="rounded border px-2 py-1 text-sm"
          aria-label="Agent"
        >
          {me.agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.shiftEnded ? " (shift ended)" : a.openBreak ? " (on break)" : ""}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-sm font-semibold text-gray-700">{agent.name}</span>
      )}

      {agent.shiftEnded ? (
        <>
          <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Shift ended{agent.shiftEndedAt ? ` at ${splitDateTime(agent.shiftEndedAt).time}` : ""}
            {agent.weekOffToday ? " (week off today)" : ""}
          </span>
          <button
            type="button"
            onClick={startShift}
            disabled={loading.action}
            className="rounded bg-green-600 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
          >
            Start shift
          </button>
        </>
      ) : open ? (
        <>
          <span
            title={open.info?.message}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${LEVEL_CLS[open.info?.status ?? "orange"]}`}
          >
            On break since {splitDateTime(open.startedAt).time} ({formatMinutes(runningMin)}
            {open.info?.slot ? `, allowed till ${open.info.slot.end}` : ""}
            {open.info?.overMinutes ? `, ${open.info.overMinutes} min over` : ""})
          </span>
          {mo && <span className={`rounded-full px-2 py-1 text-xs ${mo.cls}`}>{mo.text}</span>}
          <button
            type="button"
            onClick={end}
            disabled={loading.action}
            className="rounded bg-green-600 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
          >
            End break
          </button>
        </>
      ) : agent.afterShift ? (
        <>
          <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Your shift is over
          </span>
          <button
            type="button"
            onClick={endShift}
            disabled={loading.action}
            className="rounded bg-slate-700 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
          >
            End shift
          </button>
        </>
      ) : (
        <>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
            maxLength={255}
            className="w-40 rounded border px-2 py-1 text-sm"
          />
          <button
            type="button"
            onClick={start}
            disabled={loading.action || checking}
            className="rounded bg-orange-500 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
          >
            {checking ? "Checking..." : "Start break"}
          </button>
          {!me.syncEnabled && (
            <span className="rounded bg-red-100 px-2 py-1 text-xs text-red-700">
              MyOperator sync is OFF on the server - a break will only be recorded
            </span>
          )}
          {me.syncEnabled && !agent.linked && (
            <span className="rounded bg-red-100 px-2 py-1 text-xs text-red-700">
              Agent not linked to MyOperator - calls will keep ringing
            </span>
          )}
        </>
      )}

      {(me.team ?? []).length > 0 && (
        <div className="flex w-full flex-wrap gap-1.5 pt-1">
          {(me.team ?? []).map((t) => (
            <span
              key={t.breakId}
              title={t.message}
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${LEVEL_CLS[t.status]}`}
            >
              {t.agentName} on break{t.slot ? ` ${t.slot.start}-${t.slot.end}` : ""}
            </span>
          ))}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Take a break now?</h3>

            {preview.onBreak.length > 0 && (
              <div
                className={`space-y-1 rounded-lg border p-3 text-sm ${
                  LEVEL_CLS[preview.level === "none" ? "orange" : preview.level]
                }`}
              >
                <p className="font-semibold">{preview.message}</p>
                {preview.onBreak.map((t) => (
                  <p key={t.breakId} className="text-xs">
                    {t.message}
                  </p>
                ))}
                {preview.level !== "none" && (
                  <p className="text-xs font-bold">
                    {preview.level === "red" ? "Too many agents on break - admin will be notified." : "3 agents on break - admin will be notified."}
                  </p>
                )}
              </div>
            )}

            <p className={`rounded-lg border p-3 text-sm ${LEVEL_CLS[preview.mySchedule.status]}`}>{preview.mySchedule.message}</p>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPreview(null)} className="rounded border px-3 py-1.5 text-sm font-semibold text-slate-700">
                Cancel
              </button>
              <button
                type="button"
                onClick={doStart}
                disabled={loading.action}
                className="rounded bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Yes, start break
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BreakButton;
