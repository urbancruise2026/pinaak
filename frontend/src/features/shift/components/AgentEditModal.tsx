"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Clock,
  Coffee,
  MapPin,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  Save,
  X,
} from "lucide-react";
import type {
  CallPurpose,
  CallType,
  ShiftAgent,
  ShiftAgentPayload,
  ShiftCity,
} from "../shiftApi";
import {
  CALL_PURPOSE_DAYS,
  CALL_PURPOSE_TYPES,
  joinPurposes,
  splitPurposes,
  DAYS_FULL,
  DAYS_SHORT,
  DEFAULT_SUNDAY,
  fmtRange,
  toPayload,
  validateDraft,
} from "../shiftUtils";

const timeInput =
  "rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100";

function errMsg(e: unknown, fallback: string) {
  const anyE = e as { response?: { data?: { message?: string } }; message?: string };
  return anyE?.response?.data?.message || anyE?.message || fallback;
}

type Props = {
  agent: ShiftAgent;
  cities: ShiftCity[];
  onClose: () => void;
  onSave: (payload: ShiftAgentPayload) => Promise<void>;
};

export default function AgentEditModal({ agent, cities, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<ShiftAgentPayload>(() => toPayload(agent));
  const [saving, setSaving] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);

  const original = toPayload(agent);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);
  const error = validateDraft(draft);

  const cityById = new Map(cities.map((c) => [c.id, c]));
  const availableCities = cities.filter(
    (c) => c.isActive && !draft.cityIds.includes(c.id),
  );

  function patch(p: Partial<ShiftAgentPayload>) {
    setDraft((d) => ({ ...d, ...p }));
    setServerErr(null);
  }

  /* week off */
  function toggleDay(day: number) {
    patch({
      weekOff: draft.weekOff.includes(day)
        ? draft.weekOff.filter((d) => d !== day)
        : [...draft.weekOff, day],
    });
  }

  /* call windows (kept in one array, filtered by type for display) */
  function addWindow(type: CallType) {
    patch({
      callWindows: [
        ...draft.callWindows,
        { type, purpose: "" as CallPurpose, start: "", end: "" },
      ],
    });
  }
  function setWindow(
    index: number,
    p: { start?: string; end?: string; purpose?: CallPurpose },
  ) {
    patch({
      callWindows: draft.callWindows.map((w, i) =>
        i === index ? { ...w, ...p } : w,
      ),
    });
  }
  function removeWindow(index: number) {
    patch({ callWindows: draft.callWindows.filter((_, i) => i !== index) });
  }

  /* city priority */
  function moveCity(index: number, dir: -1 | 1) {
    const list = [...draft.cityIds];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    patch({ cityIds: list });
  }

  async function handleSave() {
    if (error) return;
    setSaving(true);
    try {
      await onSave({
        ...draft,
        sundayStart: draft.sundayStart || DEFAULT_SUNDAY.start,
        sundayEnd: draft.sundayEnd || DEFAULT_SUNDAY.end,
      });
      onClose();
    } catch (e) {
      setServerErr(errMsg(e, "Failed to save"));
    } finally {
      setSaving(false);
    }
  }

  const sundayOff = draft.weekOff.includes(0);

  function renderWindows(type: CallType) {
    const rows = draft.callWindows
      .map((w, index) => ({ w, index }))
      .filter(({ w }) => w.type === type);
    const isIn = type === "inbound";

    return (
      <div
        className={`rounded-xl border p-3 ${
          isIn ? "border-blue-200 bg-blue-50/50" : "border-emerald-200 bg-emerald-50/50"
        }`}
      >
        <div className="mb-2 flex items-center justify-between">
          <p
            className={`flex items-center gap-1.5 text-sm font-bold ${
              isIn ? "text-blue-700" : "text-emerald-700"
            }`}
          >
            {isIn ? (
              <PhoneIncoming className="h-4 w-4" />
            ) : (
              <PhoneOutgoing className="h-4 w-4" />
            )}
            {isIn ? "Today's incoming calls" : "Outbound calls"}
          </p>
          <button
            type="button"
            onClick={() => addWindow(type)}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white ${
              isIn ? "bg-blue-600 hover:bg-blue-700" : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            <Plus className="h-3.5 w-3.5" /> Add time
          </button>
        </div>

        {rows.length === 0 && (
          <p className="text-sm text-slate-400">No time set</p>
        )}

        <div className="space-y-2">
          {rows.map(({ w, index }) => (
            <div key={index} className="flex flex-wrap items-center gap-1.5">
              <input
                type="time"
                value={w.start}
                onChange={(e) => setWindow(index, { start: e.target.value })}
                className={timeInput}
              />
              <span className="text-slate-400">to</span>
              <input
                type="time"
                value={w.end}
                onChange={(e) => setWindow(index, { end: e.target.value })}
                className={timeInput}
              />
              <button
                type="button"
                title="Remove"
                onClick={() => removeWindow(index)}
                className="rounded p-1 text-red-500 hover:bg-red-50"
              >
                <X className="h-4 w-4" />
              </button>

              {!isIn && (
                <div className="basis-full rounded-lg bg-slate-50 p-2">
                  {CALL_PURPOSE_DAYS.map((d) => {
                    const chosen = splitPurposes(w.purpose);
                    return (
                      <div key={d.key} className="flex flex-wrap items-center gap-1.5 py-0.5">
                        <span className="w-16 text-xs font-bold text-slate-600">{d.label}:</span>
                        {CALL_PURPOSE_TYPES.map((t) => {
                          const val = `${d.key}_${t.key}`;
                          const on = chosen.includes(val);
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                setWindow(index, {
                                  purpose: joinPurposes(
                                    on ? chosen.filter((x) => x !== val) : [...chosen, val],
                                  ),
                                })
                              }
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
                                on
                                  ? d.key === "today"
                                    ? "border-violet-500 bg-violet-600 text-white"
                                    : "border-amber-500 bg-amber-500 text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-orange-300"
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Select none for general outbound. You can select several.
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200/60 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800">{agent.ivrName}</h2>
            <p className="text-sm text-slate-500">
              {agent.staffName || "Not linked to staff"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5 text-slate-500" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {/* Office timing */}
          <Section icon={<Clock className="h-4 w-4" />} title="Office timing">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Monday to Saturday</Label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={draft.shiftStart}
                    onChange={(e) => patch({ shiftStart: e.target.value })}
                    className={timeInput}
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="time"
                    value={draft.shiftEnd}
                    onChange={(e) => patch({ shiftEnd: e.target.value })}
                    className={timeInput}
                  />
                </div>
                <Hint>Come in time and go out time</Hint>
              </div>

              <div>
                <Label>
                  Sunday{" "}
                  <span className="font-normal text-slate-400">
                    (default {fmtRange(DEFAULT_SUNDAY.start, DEFAULT_SUNDAY.end)})
                  </span>
                </Label>
                {sundayOff ? (
                  <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-500">
                    Sunday is week off
                  </p>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        value={draft.sundayStart}
                        onChange={(e) => patch({ sundayStart: e.target.value })}
                        className={timeInput}
                      />
                      <span className="text-slate-400">to</span>
                      <input
                        type="time"
                        value={draft.sundayEnd}
                        onChange={(e) => patch({ sundayEnd: e.target.value })}
                        className={timeInput}
                      />
                    </div>
                    {(draft.sundayStart !== DEFAULT_SUNDAY.start ||
                      draft.sundayEnd !== DEFAULT_SUNDAY.end) && (
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            sundayStart: DEFAULT_SUNDAY.start,
                            sundayEnd: DEFAULT_SUNDAY.end,
                          })
                        }
                        className="mt-1 text-xs font-semibold text-orange-600 hover:underline"
                      >
                        Reset to default
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </Section>

          {/* Week off */}
          <Section icon={<Calendar className="h-4 w-4" />} title="Week off">
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const off = draft.weekOff.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    title={DAYS_FULL[day]}
                    onClick={() => toggleDay(day)}
                    className={`h-10 w-14 rounded-lg border text-sm font-bold transition ${
                      off
                        ? "border-red-500 bg-red-500 text-white shadow"
                        : "border-slate-200 bg-white text-slate-600 hover:border-red-300 hover:bg-red-50"
                    }`}
                  >
                    {DAYS_SHORT[day]}
                  </button>
                );
              })}
            </div>
            <Hint>Red days are week off. Agent will not appear in the roster on those days.</Hint>
          </Section>

          {/* Call duty */}
          <Section icon={<PhoneIncoming className="h-4 w-4" />} title="Call duty">
            <div className="grid gap-3 sm:grid-cols-2">
              {renderWindows("inbound")}
              {renderWindows("outbound")}
            </div>
            <Hint>
              Same times apply on every working day. On Sunday they are cut down to
              the Sunday timing. For outbound, select one or more options under Today and Last day
              (Missed, GAC, GAQ, WhatsApp, Corp calling) to mark that calling time.
            </Hint>
          </Section>

          {/* Breaks */}
          <Section icon={<Coffee className="h-4 w-4" />} title="Breaks">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>
                  <b className="font-extrabold text-slate-800">Lunch</b>
                </Label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={draft.break1Start}
                    onChange={(e) => patch({ break1Start: e.target.value })}
                    className={timeInput}
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="time"
                    value={draft.break1End}
                    onChange={(e) => patch({ break1End: e.target.value })}
                    className={timeInput}
                  />
                </div>
              </div>
              <div>
                <Label>
                  <b className="font-extrabold text-slate-800">Tea break</b>
                </Label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={draft.break2Start}
                    onChange={(e) => patch({ break2Start: e.target.value })}
                    className={timeInput}
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="time"
                    value={draft.break2End}
                    onChange={(e) => patch({ break2End: e.target.value })}
                    className={timeInput}
                  />
                </div>
              </div>
            </div>
          </Section>

          {/* City priority */}
          <Section icon={<MapPin className="h-4 w-4" />} title="City priority">
            <div className="space-y-1.5">
              {draft.cityIds.length === 0 && (
                <p className="text-sm text-slate-400">No city assigned</p>
              )}
              {draft.cityIds.map((cityId, i) => {
                const city = cityById.get(cityId);
                return (
                  <div
                    key={cityId}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-xs font-bold text-white">
                      {i + 1}
                    </span>
                    <span
                      className={`flex-1 text-sm font-semibold ${
                        city?.isActive === false
                          ? "text-slate-400 line-through"
                          : "text-slate-700"
                      }`}
                    >
                      {city?.name ?? `City #${cityId}`}
                    </span>
                    <IconBtn
                      title="Move up"
                      disabled={i === 0}
                      onClick={() => moveCity(i, -1)}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </IconBtn>
                    <IconBtn
                      title="Move down"
                      disabled={i === draft.cityIds.length - 1}
                      onClick={() => moveCity(i, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </IconBtn>
                    <IconBtn
                      title="Remove"
                      danger
                      onClick={() =>
                        patch({ cityIds: draft.cityIds.filter((c) => c !== cityId) })
                      }
                    >
                      <X className="h-4 w-4" />
                    </IconBtn>
                  </div>
                );
              })}

              {availableCities.length > 0 && (
                <select
                  value=""
                  onChange={(e) =>
                    e.target.value &&
                    patch({ cityIds: [...draft.cityIds, Number(e.target.value)] })
                  }
                  className="w-full rounded-lg border border-dashed border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-500 outline-none focus:border-orange-400"
                >
                  <option value="">+ Add city</option>
                  {availableCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </Section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 px-6 py-4">
          <div className="min-h-[1.25rem] flex-1 text-sm text-red-600">
            {(error || serverErr) && (
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error || serverErr}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!dirty || !!error || saving}
              className="flex items-center gap-1.5 rounded-lg bg-orange-600 px-5 py-2 text-sm font-semibold text-white shadow transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving" : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200/70 p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-orange-700">
        {icon}
        {title}
      </p>
      {children}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="mb-1.5 text-sm font-semibold text-slate-600">{children}</p>;
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-xs text-slate-400">{children}</p>;
}

function IconBtn({
  children,
  onClick,
  title,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`rounded p-1 transition disabled:cursor-not-allowed disabled:opacity-30 ${
        danger ? "text-red-500 hover:bg-red-50" : "text-slate-500 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}