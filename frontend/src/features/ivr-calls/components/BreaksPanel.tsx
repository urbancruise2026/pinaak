"use client";

import React from "react";
import { endMyBreak } from "../ivrSlice";
import { formatMinutes, splitDateTime } from "../ivr.utils";
import { Card, Empty, TH, TableShell, useIvrDispatch, useIvrState, useNotice } from "./shared";

// Break report. Starting / ending your own break is the header button;
// IVR admins can also end anyone's running break here.
const BreaksPanel: React.FC<{ canManage: boolean; onChanged: () => void }> = ({
  canManage,
  onChanged,
}) => {
  const dispatch = useIvrDispatch();
  const notice = useNotice();
  const { breaks, loading } = useIvrState();

  const end = async (agentId: number | null) => {
    if (agentId == null) return;
    try {
      const r = await dispatch(endMyBreak(agentId)).unwrap();
      if (r.warning) notice.error(r.warning);
      else notice.success(`${r.agent} is back`);
      onChanged();
    } catch (e) {
      notice.error(typeof e === "string" ? e : "Failed to end break");
    }
  };

  // One section per agent (fixed agent name), whichever login pressed the button.
  const groups = React.useMemo(() => {
    const m = new Map<string, { key: string; name: string; rows: NonNullable<typeof breaks>["items"]; total: number; missed: number }>();
    for (const b of breaks?.items ?? []) {
      const key = String(b.agentId ?? b.agentName ?? "?");
      const g = m.get(key) ?? { key, name: b.agentName || "Unknown agent", rows: [], total: 0, missed: 0 };
      g.rows.push(b);
      g.total += b.durationMin;
      g.missed += b.missedDuringBreak;
      m.set(key, g);
    }
    return [...m.values()].sort((x, y) => x.name.localeCompare(y.name));
  }, [breaks]);

  return (
    <div className="space-y-4">
      {(breaks?.unavailable?.length ?? 0) > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <span className="font-semibold text-slate-600">Not available today:</span>
          {breaks!.unavailable!.map((u) => (
            <span key={u.agentId} className="rounded-full bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-300">
              {u.agentName} - {u.label}
            </span>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(breaks?.summary ?? []).map((s) => (
          <Card
            key={s.agentId ?? s.agentName}
            label={s.agentName || "Unknown agent"}
            value={formatMinutes(s.totalMinutes)}
            hint={`${s.breaks} break(s), ${s.missedDuringBreak} call(s) missed during break`}
            tone={s.missedDuringBreak > 0 ? "red" : "default"}
          />
        ))}
      </div>

      {groups.map((g) => (
        <div key={g.key} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-3 py-2">
            <span className="text-sm font-extrabold text-slate-900">{g.name}</span>
            <span className="text-xs text-slate-600">
              {g.rows.length} break(s) - total {formatMinutes(g.total)}
              {g.missed > 0 && <span className="ml-2 font-semibold text-red-600">{g.missed} missed during break</span>}
            </span>
          </div>
          <TableShell>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <TH>Date</TH>
                  <TH>Start</TH>
                  <TH>End</TH>
                  <TH right>Duration</TH>
                  <TH right>Missed during break</TH>
                  <TH>MyOperator</TH>
                  <TH>Pressed by</TH>
                  <TH>Reason</TH>
                  <TH>{""}</TH>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((b) => {
                  const s = splitDateTime(b.startedAt);
                  return (
                    <tr key={b.id} className="border-t">
                      <td className="px-3 py-2">{s.date}</td>
                      <td className="px-3 py-2">{s.time}</td>
                      <td className="px-3 py-2">
                        {b.isOpen ? <span className="text-orange-600">Running</span> : splitDateTime(b.endedAt).time}
                      </td>
                      <td className="px-3 py-2 text-right">{formatMinutes(b.durationMin)}</td>
                      <td className={`px-3 py-2 text-right ${b.missedDuringBreak ? "font-semibold text-red-600" : ""}`}>
                        {b.missedDuringBreak}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        <span
                          className={
                            b.moState === "blocked" || b.moState === "restored"
                              ? "text-green-700"
                              : b.moState
                                ? "text-red-600"
                                : "text-gray-400"
                          }
                          title={b.moError ?? undefined}
                        >
                          {b.moState ?? "-"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-gray-600">{b.pressedBy || "-"}</td>
                      <td className="px-3 py-2 text-gray-600">{b.reason || "-"}</td>
                      <td className="px-3 py-2">
                        {canManage && b.isOpen ? (
                          <button
                            type="button"
                            onClick={() => end(b.agentId)}
                            disabled={loading.action}
                            className="rounded bg-green-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            End break
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableShell>
        </div>
      ))}
      <div>
        {(breaks?.items.length ?? 0) === 0 && <Empty loading={loading.breaks} text="No breaks in this range" />}
      </div>
    </div>
  );
};

export default BreaksPanel;
