"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AppDispatch, RootState } from "@/store/store";
import {
  getWebsiteGacThunk,
  markWebsiteGacReadThunk,
  updateWebsiteGacActionThunk,
} from "../websiteSlice";
import { GAC_ACTIONS, GacAction } from "../websiteApi";
import Pagination from "@/components/ui/pagination";

interface WebsiteGacEntry {
  id: number;
  name: string;
  country_code: string;
  phone: string;
  city: string;
  action: GacAction | null;
  created_at: string;
  is_read: number;
}

const selectGacList = (state: RootState): WebsiteGacEntry[] =>
  state.websiteGac.data;
const selectGacLoading = (state: RootState): boolean =>
  state.websiteGac.loading;
const selectGacError = (state: RootState): string | null =>
  state.websiteGac.error;

// City filter options — single source of truth for buttons + dropdown
const CITY_OPTIONS = [
  { label: "All", value: "all" },
  { label: "Mumbai", value: "mumbai" },
  { label: "Delhi", value: "delhi" },
  { label: "Pune", value: "pune" },
  { label: "Gurugram", value: "gurugram" },
  { label: "All India", value: "india" },
];

// Action dropdown colors (table me)
const ACTION_STYLES: Record<GacAction, string> = {
  RFQ: "bg-green-50 text-green-700 border-green-300",
  Lost: "bg-red-50 text-red-600 border-red-300",
  Ringing: "bg-yellow-50 text-yellow-700 border-yellow-300",
  "Call back": "bg-blue-50 text-blue-700 border-blue-300",
  Other: "bg-slate-100 text-slate-600 border-slate-300",
};

// Top stat cards ke liye config (Total / Read / Unread)
const MAIN_STATS = [
  {
    key: "total",
    label: "Total",
    card: "from-blue-50 to-blue-100/60 border-blue-200",
    iconWrap: "bg-blue-600 text-white",
    value: "text-slate-800",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 13.5h3.86a2.25 2.25 0 012.012 1.244l.256.512a2.25 2.25 0 002.013 1.244h3.218a2.25 2.25 0 002.013-1.244l.256-.512a2.25 2.25 0 012.013-1.244h3.859m-19.5.338V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 00-2.15-1.588H6.911a2.25 2.25 0 00-2.15 1.588L2.35 13.177a2.25 2.25 0 00-.1.661z"
      />
    ),
  },
  {
    key: "read",
    label: "Read",
    card: "from-green-50 to-green-100/60 border-green-200",
    iconWrap: "bg-green-500 text-white",
    value: "text-slate-800",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.5 12.75l6 6 9-13.5"
      />
    ),
  },
  {
    key: "unread",
    label: "Unread",
    card: "from-red-50 to-red-100/60 border-red-200",
    iconWrap: "bg-red-600 text-white",
    value: "text-red-900",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 8v5m0 3.5h.01"
      />
    ),
  },
] as const;

// Action stat cards (RFQ / Lost / Ringing / Call back / Other)
const ACTION_CARDS: {
  action: GacAction;
  card: string;
  iconWrap: string;
  icon: React.ReactNode;
}[] = [
  {
    action: "RFQ",
    card: "from-sky-50 to-blue-100/60 border-blue-200",
    iconWrap: "bg-blue-100 text-blue-600",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
      />
    ),
  },
  {
    action: "Lost",
    card: "from-rose-50 to-red-100/60 border-red-200",
    iconWrap: "bg-red-100 text-red-500",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z M6 6h.008v.008H6V6z"
      />
    ),
  },
  {
    action: "Ringing",
    card: "from-orange-50 to-amber-100/60 border-amber-200",
    iconWrap: "bg-orange-100 text-orange-500",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z"
      />
    ),
  },
  {
    action: "Call back",
    card: "from-purple-50 to-violet-100/60 border-purple-200",
    iconWrap: "bg-purple-100 text-purple-600",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
      />
    ),
  },
  {
    action: "Other",
    card: "from-slate-50 to-slate-100 border-slate-200",
    iconWrap: "bg-slate-200 text-slate-600",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM18.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
      />
    ),
  },
];

const COLUMN_COUNT = 8;

const GACForm: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();

  const list = useSelector(selectGacList);
  const loading = useSelector(selectGacLoading);
  const error = useSelector(selectGacError);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  // City filter state: "all" | "mumbai" | "delhi" | "pune" | "gurugram" | "india"
  const [cityFilter, setCityFilter] = useState("all");
  const rowsPerPage = 10;

  // Jab bhi cityFilter change ho, backend se filtered data fetch karo
  useEffect(() => {
    dispatch(getWebsiteGacThunk(cityFilter));
  }, [dispatch, cityFilter]);

  // Sirf text-search yaha hota hai, city filtering backend (DB query) me hoti hai
  const filtered = (list ?? []).filter((entry) => {
    const q = search.toLowerCase();
    return (
      entry.name?.toLowerCase().includes(q) ||
      entry.phone?.toLowerCase().includes(q) ||
      entry.city?.toLowerCase().includes(q) ||
      entry.country_code?.toLowerCase().includes(q) ||
      entry.action?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;

  const paginated = filtered.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage,
  );

  const totalCount = list?.length ?? 0;
  const readCount = (list ?? []).filter((i) => i.is_read === 1).length;
  const unreadCount = totalCount - readCount;

  // Har action ka count (RFQ, Lost, Ringing, Call back, Other)
  const actionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (list ?? []).forEach((i) => {
      if (i.action) counts[i.action] = (counts[i.action] ?? 0) + 1;
    });
    return counts;
  }, [list]);

  const mainValues: Record<string, number> = {
    total: totalCount,
    read: readCount,
    unread: unreadCount,
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleRead = async (id: number) => {
    try {
      await dispatch(markWebsiteGacReadThunk(id)).unwrap();
    } catch (err) {
      console.error(err);
    }
  };

  const handleActionChange = async (id: number, action: GacAction) => {
    try {
      await dispatch(updateWebsiteGacActionThunk({ id, action })).unwrap();
    } catch (err) {
      console.error(err);
    }
  };

  // Refresh karte waqt current city filter bhi bhejo
  const handleRefresh = () => dispatch(getWebsiteGacThunk(cityFilter));

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  // City filter change handler (buttons + dropdown dono ke liye common)
  const handleCityFilterChange = (value: string) => {
    setCityFilter(value);
    setCurrentPage(1);
  };

  return (
    <div className="w-full space-y-5 bg-gradient-to-b from-blue-50/70 to-slate-50 p-4 rounded-2xl">
      {/* ───────── Header ───────── */}
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20">
            <svg
              className="w-6 h-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800 leading-tight">
              GAC Enquiries
            </h2>
            <p className="text-sm text-slate-500">
              Manage and track all GAC enquiries
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-medium text-sm rounded-xl hover:bg-blue-700 transition disabled:opacity-50 shadow-sm"
          >
            <svg
              className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            Refresh
          </button>

          <span className="px-3.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-medium text-xs">
            Total: {totalCount}
          </span>
          <span className="px-3.5 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-700 font-medium text-xs">
            Read: {readCount}
          </span>
          <span className="px-3.5 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 font-medium text-xs">
            Unread: {unreadCount}
          </span>
        </div>
      </div>

      {/* ───────── Stat cards ───────── */}
      <div className="flex items-stretch gap-3 flex-wrap xl:flex-nowrap">
        {/* Total / Read / Unread */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-[3] min-w-0">
          {MAIN_STATS.map((s) => (
            <div
              key={s.key}
              className={`flex items-center gap-4 px-5 py-4 rounded-2xl border bg-gradient-to-br shadow-sm ${s.card}`}
            >
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${s.iconWrap}`}
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  {s.icon}
                </svg>
              </div>
              <div>
                <p
                  className={`text-sm font-semibold ${
                    s.key === "unread" ? "text-red-700" : "text-slate-700"
                  }`}
                >
                  {s.label}
                </p>
                <p className={`text-2xl font-bold leading-tight ${s.value}`}>
                  {mainValues[s.key]}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div className="hidden xl:block w-px bg-slate-300 my-1" />

        {/* Action counts */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 flex-[5] min-w-0">
          {ACTION_CARDS.map((a) => (
            <div
              key={a.action}
              className={`flex items-center gap-3 px-4 py-4 rounded-2xl border bg-gradient-to-br shadow-sm ${a.card}`}
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${a.iconWrap}`}
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  {a.icon}
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-700 truncate">
                  {a.action}
                </p>
                <p className="text-2xl font-bold leading-tight text-slate-800">
                  {actionCounts[a.action] ?? 0}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ───────── Main card ───────── */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {/* Search + City Filter bar */}
        <div className="p-4 border-b border-slate-200 flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <svg
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z"
              />
            </svg>
            <input
              type="text"
              placeholder="Search by name, phone, city or action..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-white border border-slate-200 text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition"
            />
          </div>

          {/* City Filter Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {CITY_OPTIONS.map((c) => (
              <button
                key={c.value}
                onClick={() => handleCityFilterChange(c.value)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  cityFilter === c.value
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* City Filter Dropdown */}
          <select
            value={cityFilter}
            onChange={(e) => handleCityFilterChange(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-xl bg-white border border-slate-200 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            {CITY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <span className="text-sm text-slate-500 hidden sm:block ml-auto">
            {filtered.length} result{filtered.length !== 1 ? "s" : ""}
          </span>
        </div>

        {/* Error */}
        {error && (
          <div className="m-4 p-3 bg-red-50 border border-red-100 text-red-600 text-sm rounded-xl flex items-center gap-2">
            <svg
              className="w-4 h-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m0 3.75h.008v.008H12v-.008zM21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            {error}
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-600 uppercase text-xs tracking-wide bg-blue-50/60 border-b border-slate-200">
                <th className="px-6 py-3 font-semibold">No.</th>
                <th className="px-6 py-3 font-semibold">Name</th>
                <th className="px-6 py-3 font-semibold">Phone</th>
                <th className="px-6 py-3 font-semibold">City</th>
                <th className="px-6 py-3 font-semibold">Date</th>
                <th className="px-6 py-3 font-semibold text-center">
                  Mark Read
                </th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    {Array.from({ length: COLUMN_COUNT }).map((__, j) => (
                      <td key={j} className="px-6 py-4">
                        <div className="h-3.5 bg-slate-100 rounded w-full max-w-[120px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={COLUMN_COUNT} className="text-center py-16">
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <svg
                        className="w-10 h-10"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={1.5}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2H5a2 2 0 01-2-2z"
                        />
                      </svg>
                      <p className="text-sm font-medium text-slate-500">
                        No entries found
                      </p>
                      <p className="text-xs text-slate-400">
                        Try adjusting your search
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginated.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-6 py-3 text-slate-500">
                      {(currentPage - 1) * rowsPerPage + idx + 1}
                    </td>

                    <td className="px-6 py-3 text-slate-800 font-medium">
                      {item.name}
                    </td>

                    <td className="px-6 py-3 text-slate-700">
                      +{item.country_code} {item.phone}
                    </td>

                    <td className="px-6 py-3 text-slate-700 font-medium">
                      {item.city}
                    </td>

                    <td className="px-6 py-3 text-slate-500 text-xs whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>

                    <td className="px-6 py-3 text-center">
                      <label className="inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.is_read === 1}
                          disabled={item.is_read === 1}
                          onChange={() => handleRead(item.id)}
                          className="w-4 h-4 accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </label>
                    </td>

                    <td className="px-6 py-3">
                      {item.is_read === 1 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-50 text-green-700 text-xs font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          Read
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-600 text-xs font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                          Unread
                        </span>
                      )}
                    </td>

                    {/* Action dropdown */}
                    <td className="px-6 py-3">
                      <select
                        value={item.action ?? ""}
                        onChange={(e) =>
                          handleActionChange(
                            item.id,
                            e.target.value as GacAction,
                          )
                        }
                        className={`px-3 py-1 text-xs font-semibold rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer ${
                          item.action
                            ? ACTION_STYLES[item.action]
                            : "bg-slate-50 text-slate-500 border-slate-300"
                        }`}
                      >
                        <option value="" disabled>
                          Select
                        </option>
                        {GAC_ACTIONS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages || 1}
          totalItems={filtered.length}
          rowsPerPage={rowsPerPage}
          onPageChange={handlePageChange}
        />
      </div>
    </div>
  );
};

export default GACForm;
