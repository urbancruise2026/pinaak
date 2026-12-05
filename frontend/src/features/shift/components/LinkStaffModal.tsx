"use client";

import { useEffect, useState } from "react";
import { Link2, RefreshCw, Search, Unlink, X } from "lucide-react";
import {
  HrmsStaff,
  ShiftAgent,
  linkShiftAgent,
  searchHrmsStaff,
} from "../shiftApi";

type Props = {
  agent: ShiftAgent;
  onClose: () => void;
  /** Called after a successful link / unlink / sync so the page can reload. */
  onDone: (message: string) => void;
};

const errMsg = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } } };
  return err?.response?.data?.message || fallback;
};

export default function LinkStaffModal({ agent, onClose, onDone }: Props) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<HrmsStaff[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Debounced search
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        setResults(await searchHrmsStaff(term));
        setError("");
      } catch (e) {
        setError(errMsg(e, "Search failed"));
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  async function run(staffId: number | null, sync: boolean, label: string) {
    setBusy(true);
    setError("");
    try {
      const r = await linkShiftAgent(agent.id, staffId, sync);
      let msg = label;
      if (staffId !== null && sync && !r.synced.timing && !r.synced.weekOff) {
        msg += " (HRMS timing / week off could not be read, set them with Edit)";
      }
      onDone(msg);
    } catch (e) {
      setError(errMsg(e, "Failed to update link"));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <Link2 className="h-5 w-5 text-orange-600" /> Link {agent.ivrName} to staff
            </h2>
            <p className="text-sm text-slate-500">
              Shift timing and week off come from HRMS. Leave and absent days are
              picked up automatically.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6">
          {agent.hrmsStaffId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <div>
                <p className="text-xs font-bold uppercase text-emerald-700">
                  Linked to
                </p>
                <p className="font-semibold text-slate-800">
                  {agent.hrmsStaffName || `Staff #${agent.hrmsStaffId}`}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  disabled={busy}
                  onClick={() =>
                    run(agent.hrmsStaffId, true, "Synced from HRMS")
                  }
                  className="flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:text-orange-600 disabled:opacity-60"
                >
                  <RefreshCw className="h-4 w-4" /> Sync from HRMS
                </button>
                <button
                  disabled={busy}
                  onClick={() => run(null, false, "Unlinked")}
                  className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                >
                  <Unlink className="h-4 w-4" /> Unlink
                </button>
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search staff by name or employee ID"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          {q.trim().length >= 2 && !searching && results.length === 0 && (
            <p className="text-center text-sm text-slate-400">No staff found</p>
          )}
          {searching && (
            <p className="text-center text-sm text-slate-400">Searching...</p>
          )}

          <ul className="space-y-2">
            {results.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">
                    {s.name}{" "}
                    <span className="text-xs font-medium text-slate-400">
                      {s.employeeId}
                    </span>
                  </p>
                  <p className="text-sm text-slate-500">
                    {s.shiftTiming || "No shift timing"}
                    {s.workShift ? ` (${s.workShift})` : ""} · Off:{" "}
                    {s.weeklyOff || "—"}
                  </p>
                </div>
                <button
                  disabled={busy || s.id === agent.hrmsStaffId}
                  onClick={() => run(s.id, true, `Linked to ${s.name}`)}
                  className="shrink-0 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {s.id === agent.hrmsStaffId ? "Linked" : "Link"}
                </button>
              </li>
            ))}
          </ul>

          {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}