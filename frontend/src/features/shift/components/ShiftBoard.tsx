"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  LayoutList,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  CallPurpose,
  ShiftAgent,
  ShiftAgentPayload,
  ShiftCity,
  fetchShiftAgents,
  fetchShiftCities,
  saveShiftAgent,
  createShiftCity,
  updateShiftCity,
} from "../shiftApi";
import { getShiftAccess } from "../shiftAccess";
import { DAYS_SHORT, fmtRange, fmtWindow, toMin } from "../shiftUtils";
import AgentEditModal from "./AgentEditModal";
import DayRoster from "./DayRoster";

function errMsg(e: unknown, fallback: string) {
  const anyE = e as { response?: { data?: { message?: string } }; message?: string };
  return anyE?.response?.data?.message || anyE?.message || fallback;
}

type Tab = "roster" | "agents";

export default function ShiftBoard() {
  const currentUser = useSelector((state: RootState) => state.user.currentUser);
  const { canView, canEdit } = getShiftAccess(currentUser);

  const [tab, setTab] = useState<Tab>("roster");
  const [agents, setAgents] = useState<ShiftAgent[]>([]);
  const [cities, setCities] = useState<ShiftCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [newCity, setNewCity] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const showToast = (text: string, ok = true) => setToast({ text, ok });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, c] = await Promise.all([fetchShiftAgents(), fetchShiftCities()]);
      setAgents(a);
      setCities(c);
    } catch (e) {
      showToast(errMsg(e, "Failed to load data"), false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canView) load();
  }, [canView, load]);

  const cityById = useMemo(
    () => new Map(cities.map((c) => [c.id, c])),
    [cities],
  );

  const visibleAgents = agents.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.ivrName.toLowerCase().includes(q) ||
      (a.staffName ?? "").toLowerCase().includes(q)
    );
  });

  const editingAgent = agents.find((a) => a.id === editingId) ?? null;

  async function saveAgent(agent: ShiftAgent, payload: ShiftAgentPayload) {
    if (!canEdit) return;
    // Throws on failure so the popup can show the error and stay open
    await saveShiftAgent(agent.id, payload);
    setAgents((prev) =>
      prev.map((a) => (a.id === agent.id ? { ...a, ...payload } : a)),
    );
    showToast(`${agent.ivrName} saved`);
  }

  async function handleAddCity() {
    if (!canEdit) return;
    const name = newCity.trim();
    if (!name) return;
    try {
      const created = await createShiftCity(name);
      setCities((prev) => [...prev, created]);
      setNewCity("");
      showToast(`${name} added`);
    } catch (e) {
      showToast(errMsg(e, "Failed to add city"), false);
    }
  }

  async function toggleCity(city: ShiftCity) {
    if (!canEdit) return;
    try {
      await updateShiftCity(city.id, { isActive: !city.isActive });
      setCities((prev) =>
        prev.map((c) => (c.id === city.id ? { ...c, isActive: !c.isActive } : c)),
      );
    } catch (e) {
      showToast(errMsg(e, "Failed to update city"), false);
    }
  }

  if (!canView) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-500">
        You do not have access to this page.
      </div>
    );
  }

  const colCount = canEdit ? 7 : 6;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-orange-50/30 py-6 px-4">
      <div className="mx-auto max-w-[1400px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-200/60 bg-white px-6 py-4 shadow-lg shadow-orange-100">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-500/30">
              <Clock className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-800">Shift Manager</h1>
                {!canEdit && (
                  <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">
                    <Eye className="h-3.5 w-3.5" /> View only
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500">
                Office timing, week off, call duty, breaks and city priority
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {tab === "agents" && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search agent"
                  className="w-56 rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                />
              </div>
            )}
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm hover:text-orange-600 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex w-fit rounded-xl border bg-slate-100 p-1">
          <TabBtn active={tab === "roster"} onClick={() => setTab("roster")}>
            <CalendarDays className="h-4 w-4" /> Day Roster
          </TabBtn>
          <TabBtn active={tab === "agents"} onClick={() => setTab("agents")}>
            <LayoutList className="h-4 w-4" /> Agents
          </TabBtn>
        </div>

        {loading && agents.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-slate-400">
            Loading...
          </div>
        ) : tab === "roster" ? (
          <DayRoster agents={agents} />
        ) : (
          <>
            {/* Cities */}
            <div className="rounded-2xl border border-slate-200/60 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-orange-600" />
                <h2 className="font-bold text-slate-800">Cities</h2>
                {canEdit && (
                  <span className="text-xs text-slate-400">
                    Click a city to turn it on or off. Off cities can&apos;t be newly
                    assigned.
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cities.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => toggleCity(c)}
                    disabled={!canEdit}
                    className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition disabled:cursor-default ${
                      c.isActive
                        ? "border-orange-300 bg-orange-50 text-orange-700 enabled:hover:bg-orange-100"
                        : "border-slate-200 bg-slate-100 text-slate-400 line-through enabled:hover:bg-slate-200"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
                {canEdit && (
                  <div className="flex items-center gap-2">
                    <input
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddCity()}
                      placeholder="Add city"
                      className="w-36 rounded-full border border-slate-200 px-4 py-1.5 text-sm outline-none focus:border-orange-400"
                    />
                    <button
                      onClick={handleAddCity}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-600 text-white hover:bg-orange-700"
                      title="Add city"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Agents table (summary). Editing happens in the popup. */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-xl shadow-slate-200/50">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-orange-700 text-sm text-white">
                      <th className="p-3 pl-5">Agent</th>
                      <th className="p-3">Week Off</th>
                      <th className="p-3">Breaks</th>
                      <th className="p-3">Incoming</th>
                      <th className="p-3">Outbound</th>
                      <th className="p-3">City Priority</th>
                      {canEdit && <th className="p-3 pr-5 text-center">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAgents.length === 0 && (
                      <tr>
                        <td
                          colSpan={colCount}
                          className="p-10 text-center text-slate-400"
                        >
                          No agents found
                        </td>
                      </tr>
                    )}

                    {visibleAgents.map((a) => {
                      const inbound = a.callWindows
                        .filter((w) => w.type === "inbound")
                        .sort((x, y) => toMin(x.start) - toMin(y.start));
                      const outbound = a.callWindows
                        .filter((w) => w.type === "outbound")
                        .sort((x, y) => toMin(x.start) - toMin(y.start));

                      return (
                        <tr
                          key={a.id}
                          className={`border-t border-slate-100 align-top hover:bg-slate-50 ${
                            a.isActive ? "" : "opacity-60"
                          }`}
                        >
                          {/* Agent + shift timing below the name */}
                          <td className="p-3 pl-5">
                            <p className="font-semibold text-slate-800">{a.ivrName}</p>
                            <p className="text-xs text-slate-500">
                              {a.staffName || "Not linked to staff"}
                            </p>
                            {!a.isActive && (
                              <span className="mt-1 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">
                                Inactive
                              </span>
                            )}
                            <div className="mt-2 space-y-0.5 text-sm">
                              <p className="text-slate-700">
                                <span className="font-semibold">Mon–Sat:</span>{" "}
                                {a.shiftStart && a.shiftEnd ? (
                                  fmtRange(a.shiftStart, a.shiftEnd)
                                ) : (
                                  <span className="text-amber-600">Not set</span>
                                )}
                              </p>
                              <p className="text-slate-700">
                                <span className="font-semibold">Sun:</span>{" "}
                                {a.weekOff.includes(0) ? (
                                  <span className="text-red-500">Off</span>
                                ) : (
                                  fmtRange(a.sundayStart, a.sundayEnd)
                                )}
                              </p>
                            </div>
                          </td>

                          {/* Week off */}
                          <td className="p-3">
                            {a.weekOff.length === 0 ? (
                              <span className="text-sm text-slate-400">None</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {[...a.weekOff]
                                  .sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7))
                                  .map((d) => (
                                    <span
                                      key={d}
                                      className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700"
                                    >
                                      {DAYS_SHORT[d]}
                                    </span>
                                  ))}
                              </div>
                            )}
                          </td>

                          {/* Breaks */}
                          <td className="p-3 text-sm">
                            <p className="text-slate-700">
                              <b className="font-extrabold text-slate-800">Lunch:</b>{" "}
                              {a.break1Start && a.break1End
                                ? fmtRange(a.break1Start, a.break1End)
                                : "—"}
                            </p>
                            <p className="mt-0.5 text-slate-700">
                              <b className="font-extrabold text-slate-800">Tea:</b>{" "}
                              {a.break2Start && a.break2End
                                ? fmtRange(a.break2Start, a.break2End)
                                : "—"}
                            </p>
                          </td>

                          <td className="p-3">
                            <Windows list={inbound} tone="blue" />
                          </td>
                          <td className="p-3">
                            <Windows list={outbound} tone="emerald" />
                          </td>

                          <td className="p-3">
                            {a.cityIds.length === 0 ? (
                              <span className="text-sm text-slate-400">None</span>
                            ) : (
                              <ol className="space-y-1">
                                {a.cityIds.map((id, i) => (
                                  <li
                                    key={id}
                                    className="flex items-center gap-1.5 text-sm text-slate-700"
                                  >
                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-600 text-[11px] font-bold text-white">
                                      {i + 1}
                                    </span>
                                    {cityById.get(id)?.name ?? `City #${id}`}
                                  </li>
                                ))}
                              </ol>
                            )}
                          </td>

                          {canEdit && (
                            <td className="p-3 pr-5 text-center">
                              <button
                                onClick={() => setEditingId(a.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-orange-700"
                              >
                                <Pencil className="h-4 w-4" /> Edit
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {canEdit && editingAgent && (
        <AgentEditModal
          key={editingAgent.id}
          agent={editingAgent}
          cities={cities}
          onClose={() => setEditingId(null)}
          onSave={(payload) => saveAgent(editingAgent, payload)}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-white shadow-xl">
            {toast.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-400" />
            )}
            <span className="text-sm font-medium">{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold transition-all ${
        active
          ? "bg-orange-600 text-white shadow-lg"
          : "text-slate-600 hover:bg-white hover:text-orange-600"
      }`}
    >
      {children}
    </button>
  );
}

function Windows({
  list,
  tone,
}: {
  list: { start: string; end: string; purpose?: CallPurpose }[];
  tone: "blue" | "emerald";
}) {
  if (list.length === 0) return <span className="text-sm text-slate-400">—</span>;

  const pillClass = (purpose?: CallPurpose) => {
    if (purpose === "last_day_missed") return "bg-amber-100 text-amber-800";
    if (purpose === "corp_calling") return "bg-violet-100 text-violet-800";
    return tone === "blue"
      ? "bg-blue-100 text-blue-800"
      : "bg-emerald-100 text-emerald-800";
  };

  return (
    <div className="flex flex-col items-start gap-1">
      {list.map((w, i) => (
        <span
          key={i}
          className={`rounded-full px-3 py-0.5 text-xs font-semibold ${pillClass(w.purpose)}`}
        >
          {fmtWindow(w)}
        </span>
      ))}
    </div>
  );
}