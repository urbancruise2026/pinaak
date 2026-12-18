"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, CalendarClock, FileText, MapPin, Moon, PhoneCall, PhoneForwarded, RefreshCw, Sigma } from "lucide-react";

// Change only this function if your project uses its own axios instance / token.
// Trailing slashes are removed so "…/api/v1/" and "…/api/v1" both work.
// If the env variable is missing in the production build, fall back to the same-domain /api/v1.
const API = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, "");
async function fetchReport(params: URLSearchParams) {
  const qs = params.toString();
  const res = await fetch(`${API}/ivr/night-report${qs ? `?${qs}` : ""}`, {
    credentials: "include",
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.message || "Could not generate the report");
  return json.data as Report;
}

type Report = {
  from: string;
  to: string;
  custom: boolean;
  generatedAt: string;
  inProgress: boolean;
  warning: string | null;
  counts: { gac: number; gaq: number; calls: number; incoming: number; total: number };
  cities: { city: string; gac: number; gaq: number; total: number }[];
  departments: { department: string; calls: number }[];
  leads: { total: number; rows: { label: string; leads: number; cities: { city: string; leads: number }[] }[] };
  leadsRange: { from: string; to: string; today: boolean };
};

// Server strings are already IST, so format them without any timezone conversion.
const prettyDay = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};
const prettyTime = (s: string) => {
  const [hh, mm] = s.slice(11, 16).split(":");
  const h = Number(hh);
  return `${h % 12 || 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
};
const pretty = (s: string) => `${prettyDay(s)}, ${prettyTime(s)}`;

// "YYYY-MM-DD HH:mm:ss" -> value for <input type="datetime-local">
const toInput = (s: string) => s.slice(0, 16).replace(" ", "T");

// Full class names (Tailwind cannot see names that are built from pieces).
const DEPT_DOT: Record<string, string> = {
  Delhi: "bg-sky-500",
  Mumbai: "bg-orange-500",
  Pune: "bg-emerald-500",
  "Other City": "bg-slate-400",
  "Any other enquiry": "bg-violet-500",
  "No department": "bg-rose-400",
};

const inputCls =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

const Panel: React.FC<{ title: string; icon: React.ReactNode; badge?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  icon,
  badge,
  children,
}) => (
  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">{icon}</span>
        {title}
      </h3>
      {badge}
    </div>
    <div className="overflow-x-auto">{children}</div>
  </div>
);

export default function IvrNightReport() {
  const [report, setReport] = useState<Report | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [custom, setCustom] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (range: { from: string; to: string } | null, sync: boolean) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams(range ?? {});
      if (sync) params.set("sync", "true");
      const data = await fetchReport(params);
      setReport(data);
      setFrom(toInput(data.from));
      setTo(toInput(data.to));
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : "Could not generate the report");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(null, false);
  }, [load]);

  const edit = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    setCustom(true);
    setReport(null); // old numbers must not sit under a new time range
  };

  const cards = report
    ? [
        {
          label: "Total GAC",
          value: report.counts.gac,
          sub: "unique numbers",
          Icon: PhoneForwarded,
          card: "border-sky-100 bg-gradient-to-br from-sky-50 to-white",
          chip: "bg-sky-100 text-sky-600",
          num: "text-sky-700",
        },
        {
          label: "Total GAQ",
          value: report.counts.gaq,
          sub: "unique numbers",
          Icon: FileText,
          card: "border-violet-100 bg-gradient-to-br from-violet-50 to-white",
          chip: "bg-violet-100 text-violet-600",
          num: "text-violet-700",
        },
        {
          label: "Missed Calls",
          value: report.counts.calls,
          sub: `${report.counts.incoming} total incoming calls`,
          Icon: PhoneCall,
          card: "border-emerald-100 bg-gradient-to-br from-emerald-50 to-white",
          chip: "bg-emerald-100 text-emerald-600",
          num: "text-emerald-700",
        },
        {
          label: "All Total",
          value: report.counts.total,
          sub: "unique numbers overall",
          Icon: Sigma,
          card: "border-indigo-700 bg-gradient-to-br from-indigo-600 to-blue-700 text-white",
          chip: "bg-white/20 text-white",
          num: "text-white",
        },
      ]
    : [];

  const leadsLabel = report
    ? report.leadsRange.today
      ? `Today · ${prettyDay(report.leadsRange.from)}`
      : report.custom
        ? `${pretty(report.leadsRange.from)} to ${pretty(report.leadsRange.to)}`
        : prettyDay(report.leadsRange.from)
    : "";

  return (
    <div className="space-y-4">
      {/* time range + button */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          From (IST)
          <input type="datetime-local" value={from} onChange={edit(setFrom)} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          To (IST)
          <input type="datetime-local" value={to} onChange={edit(setTo)} className={inputCls} />
        </label>
        <button
          type="button"
          disabled={loading}
          onClick={() => load(custom ? { from, to } : null, true)}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Generating..." : "Get Report"}
        </button>
        {custom && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setCustom(false);
              load(null, true);
            }}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Default time
          </button>
        )}
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {report?.warning && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">{report.warning}</p>
      )}

      {loading && !report && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      )}

      {report && (
        <>
          {/* window banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-slate-800 via-indigo-900 to-slate-800 p-4 text-white shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15">
                <Moon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs uppercase tracking-wide text-indigo-200">{report.custom ? "Custom report" : "Night report"}</p>
                <p className="text-base font-bold">
                  {pretty(report.from)} <span className="px-1 text-indigo-300">to</span> {pretty(report.to)}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-indigo-200">
              <p className="flex items-center justify-end gap-1">
                <CalendarClock className="h-3.5 w-3.5" /> Generated {pretty(report.generatedAt)}
              </p>
              {report.inProgress && (
                <span className="mt-1 inline-block rounded-full bg-amber-400 px-2 py-0.5 font-semibold text-amber-950">
                  Time window still running
                </span>
              )}
            </div>
          </div>

          {/* totals */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {cards.map((c) => (
              <div key={c.label} className={`rounded-xl border p-4 shadow-sm ${c.card}`}>
                <div className="flex items-center justify-between">
                  <p className={`text-xs font-semibold uppercase tracking-wide ${c.label === "All Total" ? "text-indigo-100" : "text-slate-500"}`}>
                    {c.label}
                  </p>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${c.chip}`}>
                    <c.Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className={`mt-2 text-3xl font-bold ${c.num}`}>{c.value}</p>
                <p className={`text-xs ${c.label === "All Total" ? "text-indigo-200" : "text-slate-400"}`}>{c.sub}</p>
              </div>
            ))}
          </div>

          {/* GAC / GAQ by city */}
          <Panel title="GAC and GAQ by city" icon={<MapPin className="h-4 w-4" />}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">City</th>
                  <th className="px-4 py-2 text-right text-sky-600">GAC</th>
                  <th className="px-4 py-2 text-right text-violet-600">GAQ</th>
                  <th className="px-4 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.cities.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-4 text-center text-slate-400">
                      No GAC or GAQ in this time
                    </td>
                  </tr>
                )}
                {report.cities.map((c) => (
                  <tr key={c.city} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-medium text-slate-800">{c.city}</td>
                    <td className="px-4 py-2 text-right text-sky-700">{c.gac}</td>
                    <td className="px-4 py-2 text-right text-violet-700">{c.gaq}</td>
                    <td className="px-4 py-2 text-right font-bold text-slate-900">{c.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <div className="grid gap-4 md:grid-cols-2">
            {/* calls by department */}
            <Panel title="Missed calls by department" icon={<Building2 className="h-4 w-4" />}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-emerald-50">
                    <td className="px-4 py-2 font-bold text-emerald-800">
                      Missed calls
                      <span className="block text-xs font-normal text-emerald-700/70">{report.counts.incoming} total incoming calls</span>
                    </td>
                    <td className="px-4 py-2 text-right text-lg font-bold text-emerald-800">{report.counts.calls}</td>
                  </tr>
                  {report.departments.map((d) => (
                    <tr key={d.department} className="hover:bg-slate-50">
                      <td className="px-4 py-2 text-slate-800">
                        <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${DEPT_DOT[d.department] ?? "bg-slate-300"}`} />
                        {d.department}
                      </td>
                      <td className="px-4 py-2 text-right font-semibold text-slate-900">{d.calls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>

            {/* total leads by city (today by default) */}
            <Panel
              title="Total leads by city"
              icon={<MapPin className="h-4 w-4" />}
              badge={
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    report.leadsRange.today ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
                  }`}
                >
                  {leadsLabel}
                </span>
              }
            >
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-indigo-50">
                    <td className="px-4 py-2 font-bold text-indigo-800">Total leads</td>
                    <td className="px-4 py-2 text-right text-lg font-bold text-indigo-800">{report.leads.total}</td>
                  </tr>
                  {report.leads.rows.length === 0 && (
                    <tr>
                      <td colSpan={2} className="px-4 py-4 text-center text-slate-400">
                        No leads in this time
                      </td>
                    </tr>
                  )}
                  {report.leads.rows.map((r) => (
                    <tr key={r.label} className="hover:bg-slate-50">
                      <td className="px-4 py-2 text-slate-800">
                        <span className="font-medium">{r.label}</span>
                        {r.cities.length > 1 && (
                          <span className="block text-xs text-slate-400">
                            {r.cities.map((c) => `${c.city} ${c.leads}`).join(" · ")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-semibold text-slate-900">{r.leads}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}