"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { Search, ChevronDown, RotateCcw, CalendarDays, X } from "lucide-react";
import type { LeadColumn } from "./leadTableColumns";
import { useAppDispatch } from "@/hooks/useRedux";
import { fetchLeads } from "@/features/leads/leadSlice";
import { getCurrentFinancialYear } from "@/lib/financialYear";

export interface SearchFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusChange: (value: string) => void;
  statusOptions: string[];
  cityFilter: string;
  onCityChange: (value: string) => void;
  cityOptions: string[];
  selectedPax: number[];
  onPaxChange: (pax: number[]) => void;
  paxOpen: boolean;
  onPaxToggle: () => void;
  paxBtnRef: React.RefObject<HTMLButtonElement | null>;
  paxDropdownRef: React.RefObject<HTMLDivElement | null>;
  paxDropdownStyle: React.CSSProperties;
  selectedDays: number[];
  onDaysChange: (days: number[]) => void;
  daysOpen: boolean;
  onDaysToggle: () => void;
  daysBtnRef: React.RefObject<HTMLButtonElement | null>;
  daysDropdownRef: React.RefObject<HTMLDivElement | null>;
  daysDropdownStyle: React.CSSProperties;
  freezeKey: string | null;
  onFreezeChange: (key: string | null) => void;
  columns: LeadColumn[];
  selectedMonth: string | null; // month is now selected from the header tiles
  startMonth: string;
  onStartMonthChange: (value: string) => void;
  endMonth: string;
  onEndMonthChange: (value: string) => void;
  startType: string;
  onStartTypeChange: (type: string) => void;
  endType: string;
  onEndTypeChange: (type: string) => void;
  liveorexpiryFilter: string;
  onLiveorexpiryChange: (value: string) => void;
  ageFilter: string;
  onAgeFilterChange: (value: string) => void;
  onReset: () => void;
}

/* ─── Styling helpers ─────────────────────────────────────────────────────── */

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1";

const CONTROL =
  "h-10 rounded-xl border text-sm font-medium transition-colors";
const IDLE =
  "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white";
const ACTIVE = "border-indigo-300 bg-indigo-50 text-indigo-700";

function SelectControl({
  value,
  onChange,
  active,
  label,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  active: boolean;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`${CONTROL} ${active ? ACTIVE : IDLE} ${FOCUS} cursor-pointer appearance-none pl-3 pr-9`}
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${
          active ? "text-indigo-500" : "text-slate-400"
        }`}
      />
    </div>
  );
}

function DropdownButton({
  btnRef,
  open,
  active,
  onClick,
  children,
}: {
  btnRef: React.RefObject<HTMLButtonElement>;
  open: boolean;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      ref={btnRef}
      onClick={onClick}
      aria-expanded={open}
      className={`${CONTROL} ${active ? ACTIVE : IDLE} ${FOCUS} flex items-center gap-2 px-3`}
    >
      {children}
      <ChevronDown
        size={16}
        aria-hidden="true"
        className={`transition-transform ${open ? "rotate-180" : ""} ${
          active ? "text-indigo-500" : "text-slate-400"
        }`}
      />
    </button>
  );
}

function CheckPanel({
  panelRef,
  style,
  selected,
  suffix,
  onToggle,
  onClear,
}: {
  panelRef: React.RefObject<HTMLDivElement>;
  style: React.CSSProperties;
  selected: number[];
  suffix: string;
  onToggle: (num: number) => void;
  onClear: () => void;
}) {
  return (
    <div
      ref={panelRef}
      className="absolute z-[9999] max-h-64 min-w-[160px] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
      style={style}
    >
      <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {selected.length} selected
        </span>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-semibold text-rose-600 hover:underline"
        >
          Clear all
        </button>
      </div>
      {Array.from({ length: 100 }, (_, i) => i + 1).map((num) => (
        <label
          key={num}
          className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-indigo-50"
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-indigo-600"
            checked={selected.includes(num)}
            onChange={() => onToggle(num)}
          />
          <span className="text-sm text-slate-700">
            {num} {suffix}
          </span>
        </label>
      ))}
    </div>
  );
}

/* ─── Component ───────────────────────────────────────────────────────────── */

export function LeadSearchFilters({
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusChange,
  statusOptions,
  cityFilter,
  selectedPax,
  onPaxChange,
  paxOpen,
  onPaxToggle,
  paxBtnRef,
  paxDropdownRef,
  paxDropdownStyle,
  selectedDays,
  onDaysChange,
  daysOpen,
  onDaysToggle,
  daysBtnRef,
  daysDropdownRef,
  daysDropdownStyle,
  freezeKey,
  onFreezeChange,
  columns,
  selectedMonth,
  startMonth,
  onStartMonthChange,
  endMonth,
  onEndMonthChange,
  startType,
  onStartTypeChange,
  endType,
  onEndTypeChange,
  liveorexpiryFilter,
  onLiveorexpiryChange,
  ageFilter,
  onAgeFilterChange,
  onReset,
}: SearchFiltersProps) {
  const dispatch = useAppDispatch();

  // ─── Search debounce ───────────────────────────────────────────────────────
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = useCallback(
    (value: string) => {
      onSearchChange(value);
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(() => {
        dispatch(
          fetchLeads({
            page: 1,
            search: value,
            ...(selectedMonth
              ? { month: Number(selectedMonth), year: getCurrentFinancialYear() }
              : {}),
          }),
        );
      }, 400);
    },
    [dispatch, onSearchChange, selectedMonth],
  );

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  // ─── Checkbox helpers ──────────────────────────────────────────────────────
  const handlePaxCheckbox = (num: number) =>
    onPaxChange(
      selectedPax.includes(num)
        ? selectedPax.filter((v) => v !== num)
        : [...selectedPax, num],
    );

  const handleDaysCheckbox = (num: number) =>
    onDaysChange(
      selectedDays.includes(num)
        ? selectedDays.filter((v) => v !== num)
        : [...selectedDays, num],
    );

  // ─── Date helpers ──────────────────────────────────────────────────────────
  const openPicker = (
    e: React.SyntheticEvent<HTMLInputElement>,
    setType: (type: string) => void,
  ) => {
    const input = e.currentTarget;
    setType("date");
    setTimeout(() => {
      try {
        input.showPicker();
      } catch {}
    }, 0);
  };

  const handleDateBlur = (value: string, setType: (type: string) => void) => {
    if (!value) setType("text");
  };

  // ─── Reset ─────────────────────────────────────────────────────────────────
  const hasActiveFilters =
    searchTerm !== "" ||
    statusFilter !== "All" ||
    cityFilter !== "All" ||
    ageFilter !== "" ||
    liveorexpiryFilter !== "All" ||
    freezeKey !== null ||
    selectedPax.length > 0 ||
    selectedDays.length > 0 ||
    selectedMonth !== null ||
    startMonth !== "" ||
    endMonth !== "";

  const handleReset = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    onReset();
  };

  const dateActive = startMonth !== "" || endMonth !== "";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search name, phone, city…"
            aria-label="Search leads"
            className={`${CONTROL} ${
              searchTerm ? ACTIVE : IDLE
            } ${FOCUS} w-full pl-9 pr-9 placeholder:font-normal placeholder:text-slate-400`}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <span aria-hidden="true" className="hidden h-6 w-px bg-slate-200 sm:block" />

        {/* Status */}
        <SelectControl
          value={statusFilter}
          onChange={onStatusChange}
          active={statusFilter !== "All"}
          label="Filter by status"
        >
          <option value="All">All Statuses</option>
          {statusOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </SelectControl>

        {/* Age */}
        <SelectControl
          value={ageFilter}
          onChange={onAgeFilterChange}
          active={ageFilter !== ""}
          label="Filter by lead age"
        >
          <option value="">All Ages</option>
          <option value="0-5">0-5 Days</option>
          <option value="6-10">6-10 Days</option>
          <option value="11+">11+ Days</option>
        </SelectControl>

        {/* Live / Expiry */}
        <SelectControl
          value={liveorexpiryFilter}
          onChange={onLiveorexpiryChange}
          active={liveorexpiryFilter !== "All"}
          label="Filter by live or expiry"
        >
          <option value="All">Live & Expiry</option>
          <option value="LIVE">🟢 Live</option>
          <option value="EXPIRY">🔴 Expiry</option>
        </SelectControl>

        {/* Days */}
        <div className="relative">
          <DropdownButton
            btnRef={daysBtnRef as React.RefObject<HTMLButtonElement>}
            open={daysOpen}
            active={selectedDays.length > 0}
            onClick={onDaysToggle}
          >
            {selectedDays.length > 0
              ? `${selectedDays.length} Days`
              : "Select Days"}
          </DropdownButton>
          {daysOpen &&
            typeof document !== "undefined" &&
            createPortal(
              <CheckPanel
                panelRef={daysDropdownRef as React.RefObject<HTMLDivElement>}
                style={daysDropdownStyle}
                selected={selectedDays}
                suffix="Days"
                onToggle={handleDaysCheckbox}
                onClear={() => onDaysChange([])}
              />,
              document.body,
            )}
        </div>

        {/* Pax */}
        <div className="relative">
          <DropdownButton
            btnRef={paxBtnRef as React.RefObject<HTMLButtonElement>}
            open={paxOpen}
            active={selectedPax.length > 0}
            onClick={onPaxToggle}
          >
            {selectedPax.length > 0
              ? `${selectedPax.length} Pax`
              : "Select Pax"}
          </DropdownButton>
          {paxOpen &&
            typeof document !== "undefined" &&
            createPortal(
              <CheckPanel
                panelRef={paxDropdownRef as React.RefObject<HTMLDivElement>}
                style={paxDropdownStyle}
                selected={selectedPax}
                suffix="Pax"
                onToggle={handlePaxCheckbox}
                onClear={() => onPaxChange([])}
              />,
              document.body,
            )}
        </div>

        {/* Freeze columns */}
        <SelectControl
          value={freezeKey ?? "none"}
          onChange={(v) => onFreezeChange(v === "none" ? null : v)}
          active={freezeKey !== null}
          label="Freeze columns"
        >
          <option value="none">Freeze Columns</option>
          {columns.map((column) => (
            <option key={column.key} value={column.key}>
              {column.label}
            </option>
          ))}
        </SelectControl>

        <span aria-hidden="true" className="hidden h-6 w-px bg-slate-200 sm:block" />

        {/* Date range: one joined control */}
        <div
          className={`${CONTROL} ${
            dateActive ? ACTIVE : IDLE
          } flex w-full items-center gap-1 px-3 focus-within:ring-2 focus-within:ring-indigo-400 sm:w-auto`}
        >
          <CalendarDays
            size={16}
            aria-hidden="true"
            className={dateActive ? "text-indigo-500" : "text-slate-400"}
          />
          <input
            type={startType}
            value={startMonth}
            onChange={(e) => onStartMonthChange(e.target.value)}
            placeholder="Start date"
            aria-label="Start date"
            onFocus={(e) => openPicker(e, onStartTypeChange)}
            onClick={(e) => openPicker(e, onStartTypeChange)}
            onBlur={() => handleDateBlur(startMonth, onStartTypeChange)}
            className="h-full w-28 min-w-0 flex-1 bg-transparent px-1 text-sm font-medium outline-none placeholder:font-normal placeholder:text-slate-400 sm:flex-none"
          />
          <span aria-hidden="true" className="text-slate-300">→</span>
          <input
            type={endType}
            value={endMonth}
            min={startMonth}
            onChange={(e) => onEndMonthChange(e.target.value)}
            placeholder="End date"
            aria-label="End date"
            onFocus={(e) => openPicker(e, onEndTypeChange)}
            onClick={(e) => openPicker(e, onEndTypeChange)}
            onBlur={() => handleDateBlur(endMonth, onEndTypeChange)}
            className="h-full w-28 min-w-0 flex-1 bg-transparent px-1 text-sm font-medium outline-none placeholder:font-normal placeholder:text-slate-400 sm:flex-none"
          />
        </div>

        {/* Reset */}
        <button
          type="button"
          onClick={handleReset}
          disabled={!hasActiveFilters}
          className={`${CONTROL} ${FOCUS} flex items-center gap-2 px-4 sm:ml-auto ${
            hasActiveFilters
              ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
              : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-60"
          }`}
        >
          <RotateCcw size={16} aria-hidden="true" />
          Reset
        </button>
      </div>
    </div>
  );
}