"use client";

import { useState } from "react";
import { PauseCircle, PlayCircle, X } from "lucide-react";
import { ShiftAgent, pauseShiftAgent } from "../shiftApi";

type Props = {
  agent: ShiftAgent;
  onClose: () => void;
  onDone: (message: string) => void;
};

const errMsg = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } } };
  return err?.response?.data?.message || fallback;
};

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function PauseAgentModal({ agent, onClose, onDone }: Props) {
  const [until, setUntil] = useState(agent.pausedUntil || "");
  const [reason, setReason] = useState(agent.pausedReason || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(paused: boolean) {
    setBusy(true);
    setError("");
    try {
      await pauseShiftAgent(agent.id, {
        paused,
        until: paused && until ? until : undefined,
        reason: paused ? reason.trim() : undefined,
      });
      onDone(paused ? `${agent.ivrName} paused` : `${agent.ivrName} is back in the plan`);
    } catch (e) {
      setError(errMsg(e, "Failed to update"));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <PauseCircle className="h-5 w-5 text-orange-600" />
            {agent.isPaused ? "Paused agent" : "Pause"} - {agent.ivrName}
          </h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm text-slate-500">
          A paused agent is not taking calls for now. Smart Plan will not suggest any
          time for them and the Day Roster shows them as paused. Only the Shift module
          is affected, the IVR agent stays active.
        </p>

        <label className="mb-1 block text-sm font-semibold text-slate-600">
          Paused until (optional)
        </label>
        <input
          type="date"
          min={todayIso()}
          value={until}
          onChange={(e) => setUntil(e.target.value)}
          className="mb-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
        />
        <p className="mb-3 text-xs text-slate-400">
          Leave empty to pause until you resume. The agent comes back automatically the
          day after this date.
        </p>

        <label className="mb-1 block text-sm font-semibold text-slate-600">
          Reason (optional)
        </label>
        <input
          value={reason}
          maxLength={150}
          onChange={(e) => setReason(e.target.value)}
          placeholder="For example: training, on project"
          className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
        />

        {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          {agent.isPaused && (
            <button
              disabled={busy}
              onClick={() => run(false)}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
            >
              <PlayCircle className="h-4 w-4" /> Resume
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => run(true)}
            className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {agent.isPaused ? "Update pause" : "Pause agent"}
          </button>
        </div>
      </div>
    </div>
  );
}