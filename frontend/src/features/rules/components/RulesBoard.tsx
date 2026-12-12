"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useSelector } from "react-redux";
import {
  Plus,
  Pencil,
  Trash2,
  Calendar,
  Users,
  BarChart3,
  X,
  Target,
  AlertTriangle,
  CheckCircle2,
  Zap,
  BarChart,
  RefreshCw,
} from "lucide-react";
import { useRuleNotes, NotesModal } from "@/features/rules/components/Notes";
import EntryForm, {
  Entry,
  EntryType,
  EntryPayload,
} from "@/features/rules/components/Entryform";
import { RootState } from "@/store/store";
import { useAppDispatch } from "@/hooks/useRedux";
import {
  fetchRuleEntries,
  createRuleEntry,
  updateRuleEntry,
  deleteRuleEntry,
} from "@/features/rules/rulesSlice";

type MonthColumn = { key: string; label: string };
type TableTheme = "orange" | "green";

const ALLOWED_ROLES = ["city manager", "team leader-sales"];

const THEMES = {
  orange: {
    bg: "bg-orange-50/40",
    hover: "hover:bg-orange-100/60",
    months: [
      { header: "bg-amber-500 text-white", cell: "bg-amber-100" },
      { header: "bg-orange-600 text-white", cell: "bg-orange-100" },
      { header: "bg-red-500 text-white", cell: "bg-red-100" },
    ],
  },
  green: {
    bg: "bg-emerald-50/40",
    hover: "hover:bg-emerald-100/60",
    months: [
      { header: "bg-emerald-500 text-white", cell: "bg-emerald-100" },
      { header: "bg-teal-600 text-white", cell: "bg-teal-100" },
      { header: "bg-cyan-700 text-white", cell: "bg-cyan-100" },
    ],
  },
};

function getMonthColumns(count: number): MonthColumn[] {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return {
      key: `${d.getFullYear()}-${d.getMonth() + 1}`,
      label: d.toLocaleString("en-US", { month: "short" }).toUpperCase(),
    };
  });
}

function getMonthLead(entry: Entry, label: string) {
  return entry.monthLeads?.find((ml) => ml.month.toUpperCase() === label);
}

function sumLeads(entries: Entry[], columns: MonthColumn[]) {
  return entries.reduce(
    (sum, e) =>
      sum +
      columns.reduce(
        (s, col) => s + (Number(getMonthLead(e, col.label)?.lead) || 0),
        0,
      ),
    0,
  );
}

function getStartTimeInMinutes(shift: string) {
  const match = shift?.split("-")[0].match(/(\d+):(\d+)\s*(am|pm)/i);
  if (!match) return Number.MAX_SAFE_INTEGER;
  const hour =
    (Number(match[1]) % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0);
  return hour * 60 + Number(match[2]);
}

export default function RulesBoard() {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState<"ALL" | EntryType>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const dispatch = useAppDispatch();
  const { entries } = useSelector((state: RootState) => state.rule);
  const currentUser = useSelector((state: RootState) => state.user.currentUser);
  const { notes, loadNotes, saveNote } = useRuleNotes();

  const canAddRule =
    currentUser?.subDepartment_name === "Tele-Sales" &&
    ALLOWED_ROLES.includes((currentUser?.role_name ?? "").toLowerCase());

  const monthColumns = getMonthColumns(3);

  useEffect(() => {
    dispatch(fetchRuleEntries());
  }, [dispatch]);

  useEffect(() => {
    document.body.style.overflow =
      showForm || showNotes || confirmDeleteId !== null ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [showForm, showNotes, confirmDeleteId]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  function closeForm() {
    setEditingId(null);
    setShowForm(false);
  }

  function openForm(id: number | null) {
    setEditingId(id);
    setShowForm(true);
  }

  async function handleSubmit(payload: EntryPayload) {
    try {
      if (editingId !== null) {
        await dispatch(
          updateRuleEntry({ id: editingId, data: payload }),
        ).unwrap();
      } else {
        await dispatch(createRuleEntry(payload)).unwrap();
      }
      await dispatch(fetchRuleEntries());
      closeForm();
    } catch (e) {
      setToast(typeof e === "string" ? e : "Failed to save entry");
    }
  }

  async function confirmDelete() {
    if (confirmDeleteId === null) return;
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await dispatch(deleteRuleEntry(id)).unwrap();
      setToast("Entry successfully deleted");
    } catch (e) {
      setToast(typeof e === "string" ? e : "Failed to delete entry");
    }
  }

  async function handleRefresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await Promise.all([dispatch(fetchRuleEntries()), loadNotes()]);
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }

  const visible: Entry[] = (entries || []).filter(
    (e: Entry) => activeFilter === "ALL" || e.type === activeFilter,
  );
  const editingEntry =
    (entries || []).find((e: Entry) => e.id === editingId) ?? null;
  const totalEntries = visible.reduce(
    (n, e) =>
      n + monthColumns.filter((col) => getMonthLead(e, col.label)).length,
    0,
  );
  const stats = [
    { label: "Entries", value: totalEntries, Icon: Users },
    { label: "Total", value: sumLeads(visible, monthColumns), Icon: Calendar },
  ];
  const shared = {
    monthColumns,
    onEdit: (e: Entry) => openForm(e.id),
    onDelete: setConfirmDeleteId,
  };

  return (
    <div className="h-screen flex flex-col contents bg-gradient-to-br from-slate-50 via-white to-emerald-50/30 py-4 px-4 overflow-hidden">
      <div className="w-full mx-auto flex flex-col flex-1 min-h-0">
        <div className="sticky top-0 z-20 mb-4 shrink-0 rounded-2xl border border-orange-200/60 bg-white/90 backdrop-blur-xl shadow-xl shadow-orange-100 px-6 py-4 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-500/30">
              <BarChart3 className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">
                Lead Assignment Board
              </h1>
              <p className="text-sm text-slate-500">
                Manage Reminder Rules & Follow-ups
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {stats.map(({ label, value, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-2 rounded-xl border bg-white px-4 py-3 shadow-sm"
              >
                <Icon className="h-5 w-5 text-orange-600" />
                <div>
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="font-bold text-slate-700">{value}</p>
                </div>
              </div>
            ))}

            <div className="flex rounded-xl border bg-slate-100 p-1">
              {(["ALL", "T20", "T60"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setActiveFilter(f)}
                  className={`rounded-lg px-5 py-2 text-sm font-semibold transition ${
                    activeFilter === f
                      ? "bg-orange-600 text-white shadow-lg"
                      : "text-slate-600 hover:bg-white hover:text-orange-600"
                  }`}
                >
                  {f === "ALL" ? "All" : f === "T20" ? "T-20" : "T-60"}
                </button>
              ))}
            </div>

            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              title="Refresh"
              className="flex items-center gap-2 rounded-xl border bg-white px-4 py-3 font-semibold text-slate-600 shadow-sm hover:text-orange-600 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-5 w-5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {canAddRule && (
              <>
                <button
                  onClick={() => openForm(null)}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 font-semibold text-white shadow-lg shadow-orange-500/30 transition hover:scale-105"
                >
                  <Plus className="h-5 w-5" />
                  Add New Rule
                </button>
                <button
                  onClick={() => setShowNotes(true)}
                  className="flex items-center gap-2 rounded-xl border border-orange-500 bg-white px-5 py-3 font-semibold text-orange-600 shadow-sm hover:bg-orange-50"
                >
                  <Pencil className="h-5 w-5" />
                  Add Notes
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0">
          {activeFilter !== "T60" && (
            <BoardSection
              {...shared}
              title="T-20 Tempo Traveller"
              icon={<Zap className="w-5 h-5" />}
              gradient="from-orange-500 to-amber-500"
              bgGradient="from-orange-50 to-amber-50/50"
              headerClass="bg-orange-700 text-white"
              theme="orange"
              entries={visible.filter((e) => e.type === "T20")}
              remarks={notes.T20}
            />
          )}
          {activeFilter !== "T20" && (
            <BoardSection
              {...shared}
              title="T-60 Bus"
              icon={<BarChart className="w-5 h-5" />}
              gradient="from-emerald-500 to-teal-500"
              bgGradient="from-emerald-50 to-teal-50/50"
              headerClass="bg-green-800 text-white"
              theme="green"
              entries={visible.filter((e) => e.type === "T60")}
              remarks={notes.T60}
            />
          )}
        </div>
      </div>

      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4"
          onClick={closeForm}
        >
          <div
            className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={closeForm}
              className="absolute top-4 right-4 z-10 rounded-full p-1.5 hover:bg-slate-100"
            >
              <X className="w-5 h-5 text-slate-500" />
            </button>
            <EntryForm
              editingEntry={editingEntry}
              onSubmit={handleSubmit}
              onCancel={closeForm}
            />
          </div>
        </div>
      )}

      {confirmDeleteId !== null && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertTriangle className="mx-auto w-8 h-8 text-red-500" />
            <h3 className="mt-3 text-lg font-bold text-slate-800">
              Delete this entry?
            </h3>
            <p className="text-sm text-slate-500">
              Are you sure you want to delete this data?
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-full bg-slate-100 px-5 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="rounded-full bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {showNotes && (
        <NotesModal
          notes={notes}
          onClose={() => setShowNotes(false)}
          onSave={async (type, remarks) => {
            await saveNote(type, remarks);
            setToast("Note saved");
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-white shadow-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-medium">{toast}</span>
        </div>
      )}
    </div>
  );
}

function BoardSection({
  title,
  icon,
  gradient,
  bgGradient,
  headerClass,
  theme,
  entries,
  monthColumns,
  onEdit,
  onDelete,
  remarks,
}: {
  title: string;
  icon: ReactNode;
  gradient: string;
  bgGradient: string;
  headerClass: string;
  theme: TableTheme;
  entries: Entry[];
  monthColumns: MonthColumn[];
  onEdit: (e: Entry) => void;
  onDelete: (id: number) => void;
  remarks?: string;
}) {
  const t = THEMES[theme];
  const th = `border p-3 ${headerClass}`;
  const td = "border p-3 text-center";
  const sorted = [...entries].sort(
    (a, b) =>
      getStartTimeInMinutes(a.shiftTiming) -
      getStartTimeInMinutes(b.shiftTiming),
  );

  return (
    <div className="h-full min-h-0 flex flex-col overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-xl shadow-slate-200/50">
      <div
        className={`shrink-0 flex items-center justify-between border-b px-6 py-4 bg-gradient-to-r ${bgGradient}`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl bg-gradient-to-r ${gradient} flex items-center justify-center text-white shadow-lg`}
          >
            {icon}
          </div>
          <div>
            <h3
              className={`text-[40px] leading-tight font-bold bg-gradient-to-r ${gradient} bg-clip-text text-transparent`}
            >
              {title}
            </h3>
            <p className="flex items-center gap-5 text-xl font-semibold text-slate-500">
              <span className="flex items-center gap-2">
                <Users className="w-6 h-6 text-blue-600" />
                {entries.length} Persons
              </span>
              <span className="w-1 h-1 rounded-full bg-slate-400" />
              <span className="flex items-center gap-2">
                <Target className="w-6 h-6 text-emerald-600" />
                {sumLeads(entries, monthColumns)} Leads
              </span>
            </p>
          </div>
        </div>
        <span className="rounded-full border bg-white/60 px-3 py-1 font-semibold text-slate-400">
          {entries.length}
        </span>
      </div>

      <div className={`flex-1 min-h-0 overflow-auto ${t.bg}`}>
        <table className="w-full h-full border-collapse text-center">
          <thead>
            <tr>
              <th className={th}>Shift</th>
              {monthColumns.map((col, i) => (
                <th
                  key={col.key}
                  className={`border p-3 ${t.months[i].header}`}
                >
                  {col.label}
                  {i === monthColumns.length - 1 && " (Future Month)"}
                </th>
              ))}
              <th className={th}>Overflow</th>
              <th className={th}>Max Limit</th>
              <th className={`${th} w-32`}>Action</th>
            </tr>
          </thead>

          <tbody>
            {sorted.map((e) => (
              <tr key={e.id} className={`${t.hover} transition-colors`}>
                <td className={`${td} font-semibold`}>{e.shiftTiming}</td>
                {monthColumns.map((col, i) => {
                  const ml = getMonthLead(e, col.label);
                  return (
                    <td key={col.key} className={`${td} ${t.months[i].cell}`}>
                      {ml ? (
                        <>
                          <span className="text-lg font-semibold">
                            {e.advisorName}
                          </span>
                          <span className="font-bold text-red-500">
                            {" "}
                            ({ml.lead || 0})
                          </span>
                        </>
                      ) : (
                        "-"
                      )}
                    </td>
                  );
                })}
                <td className={td}>
                  {e.overflow ? (
                    <>
                      <span className="font-bold text-slate-700">
                        {e.overflow}
                      </span>
                      <span className="font-semibold"> – {e.advisorName}</span>
                      <span className="font-bold text-red-500">
                        {" "}
                        ({e.overflowLead ?? 0})
                      </span>
                    </>
                  ) : (
                    "-"
                  )}
                </td>
                <td className={`${td} font-semibold`}>{e.maxLimit ?? "-"}</td>
                <td className={td}>
                  <div className="flex justify-center gap-2">
                    <button
                      onClick={() => onEdit(e)}
                      title="Edit"
                      className="rounded-lg bg-blue-100 p-2 text-blue-600 hover:bg-blue-200"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDelete(e.id)}
                      title="Delete"
                      className="rounded-lg bg-red-100 p-2 text-red-600 hover:bg-red-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {/* Filler row: footer ko neeche rakhta hai */}
            <tr className="h-full">
              <td
                colSpan={monthColumns.length + 4}
                className="text-sm text-slate-400"
              >
                {entries.length === 0 && "No entry"}
              </td>
            </tr>
          </tbody>

          <tfoot>
            <tr className="text-xl font-extrabold">
              <td className={th}>Total Leads</td>
              {monthColumns.map((col, i) => (
                <td
                  key={col.key}
                  className={`border p-3 ${t.months[i].header}`}
                >
                  {sumLeads(entries, [col])}
                </td>
              ))}
              <td className={th} />
              <td className={th} />
              <td className={th} />
            </tr>
            <tr className="text-xl font-bold">
              <td className={`${th} font-extrabold`}>Remarks</td>
              <td
                colSpan={monthColumns.length + 3}
                className={`${th} text-left whitespace-pre-wrap`}
              >
                {remarks || "-"}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
