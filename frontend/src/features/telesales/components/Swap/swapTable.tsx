"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createPortal } from "react-dom";
import SalesEditLeadForm from "../salesEditLeadForm";
import type { LeadRecord } from "@/types/types";
import { useDispatch, useSelector } from "react-redux";
import { AppDispatch, RootState } from "@/store/store";
import RateQuotationModel from "@/features/rate-quotation/components/rateQuotationModel";
import Pagination from "@/components/ui/pagination";
import LeadDetailsModel from "../../../leads/components/LeadModel/leadTabledetailsmodel";
import SwapSalesModal from "../../../leads/components/LeadModel/SwapModel";
import LeadStatsHeader from "./lead-stats/LeadStatsHeader";

import {
  TABLE_BANNER_COLUMNS,
  BANNER_GROUP_LIGHT_BG_CLASS,
  BANNER_GROUP_BG_CLASS,
  LEAD_STATUS_OPTIONS,
  MONTH_OPTIONS,
} from "../../../leads/types/LeadsTable/leadstabledata";
import {
  addRealtimeAssignedLead,
  fetchMySwapLeads,
  setAssignedStatus,
  updateRealtimeAssignedLead,
} from "@/features/user/accessSlice";

import { Eye, Edit, UserRoundPlus, RefreshCw } from "lucide-react";
import {
  useLeadColumns,
  type LeadColumn,
} from "../../../leads/types/LeadsTable/leadTableColumns";
import { connectSocket } from "@/lib/socket";
import {
  listenToAdviserLeads,
  listenToLeadUpdated,
  removeLeadListeners,
} from "@/lib/socket/leadsocket";
import { useAppSelector } from "@/hooks/useRedux";
import { AllRegionZoneCityFilter } from "@/components/ui/AllRegionZoneCityFilter";
import {
  formatFinancialYear,
  getFinancialYearOfDate,
  listFinancialYears,
} from "@/lib/financialYear";

const CITY_OPTIONS = [
  "Delhi",
  "Mumbai",
  "Chandigarh",
  "Varanasi",
  "Prayagraj",
] as const;
// Financial Year start years (value) - shown as "2026-27". "All" => backend default (current FY)
const YEAR_OPTIONS: string[] = [
  "All",
  ...listFinancialYears({ count: 6, includeNext: true }).map((fy) => String(fy.value)),
];

const CITY_ID_MAP: Record<string, number> = {
  Delhi: 1,
  Mumbai: 2,
  Chandigarh: 3,
  Varanasi: 4,
  Prayagraj: 5,
};

const BG_CLASS_TO_HEX: Record<string, string> = {
  "bg-blue-200": "#bfdbfe",
  "bg-pink-200": "#fbcfe8",
  "bg-emerald-200": "#a7f3d0",
  "bg-purple-200": "#e9d5ff",
  "bg-blue-100": "#dbeafe",
  "bg-amber-200": "#fde68a",
  "bg-rose-200": "#fecdd3",
  "bg-lime-200": "#d9f99d",
  "bg-cyan-200": "#a5f3fc",
  "bg-slate-50": "#f8fafc",
};

export default function LeadsTable() {
  const [paxDropdownStyle, setPaxDropdownStyle] = useState<React.CSSProperties>({})
  const [daysDropdownStyle, setDaysDropdownStyle] = useState<React.CSSProperties>({})
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cityFilter, setCityFilter] = useState<
    "All" | (typeof CITY_OPTIONS)[number]
  >("All");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [yearFilter, setYearFilter] =
    useState<string>("All");
  const [selectedAdvisorId, setSelectedAdvisorId] = useState<number | null>(
    null,
  );
  const [statusFilter, setStatusFilter] = useState<
    "All" | LeadRecord["status"]
  >("All");

  const [startMonth, setStartMonth] = useState("");
  const [endMonth, setEndMonth] = useState("");
  const [startType, setStartType] = useState("text");
  const [endType, setEndType] = useState("text");
  const [selectedPax, setSelectedPax] = useState<number[]>([]);
  const [paxOpen, setPaxOpen] = useState(false);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [daysOpen, setDaysOpen] = useState(false);
  const [detailLead, setDetailLead] = useState<LeadRecord | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [freezeKey, setFreezeKey] = useState<string | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 50;
  const paxBtnRef = useRef<HTMLButtonElement>(null);
  const daysBtnRef = useRef<HTMLButtonElement>(null);
  const daysDropdownRef = useRef<HTMLDivElement>(null);
  const paxDropdownRef = useRef<HTMLDivElement>(null);
  const [rateQuotationLead, setRateQuotationLead] = useState<LeadRecord | null>(
    null,
  );
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);

  // ─── Live/Expiry filter state ──────────────────────────────────────────────
  const [liveorexpiryFilter, setLiveorexpiryFilter] = useState<string>("All");

  // ✅ Age filter state
  const [ageFilter, setAgeFilter] = useState<string>("");
  const [daysFilter, setDaysFilter] = useState<string>("");
  const [paxFilter, setPaxFilter] = useState<string>("");

  // ─── States (type fix + naya cityId state) ─────────────────────────────────
  const [selectedRegion, setSelectedRegion] = useState("");
  const [selectedCity, setSelectedCity] = useState(""); // dropdown value (string id)
  const [selectedCityId, setSelectedCityId] = useState<number | null>(null); // backend ke liye number

  const [selectedZone, setSelectedZone] = useState(""); // ✅ string rakho (pehle string|null tha — type mismatch tha)
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const dispatch = useDispatch<AppDispatch>();

  const { swapLeads } = useSelector((state: RootState) => state.travelAdvisor);

  const { currentUser } = useSelector((state: RootState) => state.user);
  const {
    leads,
    loading,
    error,
    totalPages,
    total,
    totalLeads,
    statusCounts,
    monthlyStats,
    zonesAdvisors,
  } = swapLeads;

  // ─── Search debounce (400ms) ───────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 400);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // ✅ ageFilter added to page-reset effect
  // ─── Page reset effect ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!currentUser) return;

    connectSocket(currentUser);

    listenToAdviserLeads((lead) => {
      dispatch(addRealtimeAssignedLead(lead));
    });

    listenToLeadUpdated((updatedLead) => {
      dispatch(updateRealtimeAssignedLead(updatedLead));
    });

    return () => {
      removeLeadListeners();
    };
  }, [currentUser, dispatch]);

  // ✅ ageFilter added to buildFetchArgs — goes to backend
  // ─── buildFetchArgs (yahi backend tak data bhejta hai) ─────────────────────
  const buildFetchArgs = useCallback(
    (page: number) => ({
      page,
      search: debouncedSearch.trim() || undefined,
      cityIds: selectedCityId
        ? [selectedCityId] // ✅ dropdown se selected city
        : cityFilter !== "All" && CITY_ID_MAP[cityFilter]
          ? [CITY_ID_MAP[cityFilter]] // fallback: purana hardcoded filter
          : undefined,
      month: selectedMonth ? parseInt(selectedMonth) : null,
      year: yearFilter !== "All" ? parseInt(yearFilter) : null,
      advisorId: selectedAdvisorId ?? undefined,
      status: statusFilter !== "All" ? statusFilter : undefined,
      zoneId: selectedZoneId ?? null, // ✅ dropdown se selected zone
      ageFilter: ageFilter ? [ageFilter] : undefined,
      daysFilter: daysFilter ? [daysFilter] : undefined,
      paxFilter: paxFilter ? [paxFilter] : undefined,
      liveorexpiry: liveorexpiryFilter !== "All" ? liveorexpiryFilter : null,
    }),
    [
      debouncedSearch,
      cityFilter,
      selectedCityId, // ✅ add
      selectedZoneId,
      selectedMonth,
      yearFilter,
      selectedAdvisorId,
      statusFilter,
      ageFilter,
      daysFilter,
      paxFilter,
      liveorexpiryFilter,
    ],
  );

  // ─── Page reset effect ──────────────────────────────────────────────────────
  useEffect(() => {
    setCurrentPage(1);
  }, [
    debouncedSearch,
    cityFilter,
    selectedCityId, // ✅ add
    selectedZoneId,
    selectedMonth,
    yearFilter,
    selectedAdvisorId,
    statusFilter,
    ageFilter,
    daysFilter,
    paxFilter,
  ]);

  // ─── Main fetch ─────────────────────────────────────────────────────────────
  useEffect(() => {
    dispatch(fetchMySwapLeads(buildFetchArgs(currentPage)));
  }, [dispatch, currentPage, buildFetchArgs]);
  // ─── Handlers ────────────────────────────────────────────────────────────
  const handleRegionChange = (region: string) => {
    setSelectedRegion(region);
  };

  const handleZoneChange = (zone: string) => {
    setSelectedZone(zone);
    setSelectedZoneId(zone ? Number(zone) : null); // ✅ id backend ke liye taiyar
  };

  const handleCityChange = (city: string) => {
    setSelectedCity(city);
    setSelectedCityId(city ? Number(city) : null); // ✅ id backend ke liye taiyar
  };

  useEffect(() => {
    const handleLeadSubmitted = () => {
      dispatch(fetchMySwapLeads({ page: 1 }));
    };
    window.addEventListener("leadSubmitted", handleLeadSubmitted);
    return () =>
      window.removeEventListener("leadSubmitted", handleLeadSubmitted);
  }, [dispatch]);

  // ─── Handlers ─────────────────────────────────────────────────────────────
  const handlePageChange = (page: number) => setCurrentPage(page);

  const handleStatusChange = (val: "All" | LeadRecord["status"]) => {
    setStatusFilter(val);
    dispatch(setAssignedStatus(val));
    setCurrentPage(1);
  };
  const handleLiveorexpiryChange = (value: string) => {
    setLiveorexpiryFilter(value);
    setCurrentPage(1);
  };
  const togglePax = () => {
    if (!paxOpen) {
      const rect = paxBtnRef.current?.getBoundingClientRect();
      if (rect)
        setPaxDropdownStyle({
          top: rect.bottom + window.scrollY,
          left: rect.left + window.scrollX,
          width: rect.width,
        });
    }
    setPaxOpen((prev) => !prev);
  };

  const toggleDays = () => {
    if (!daysOpen) {
      const rect = daysBtnRef.current?.getBoundingClientRect();
      if (rect)
        setDaysDropdownStyle({
          top: rect.bottom + window.scrollY,
          left: rect.left + window.scrollX,
          width: rect.width,
        });
    }
    setDaysOpen((prev) => !prev);
  };

  // ─── Click outside dropdowns ──────────────────────────────────────────────
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (daysDropdownRef.current?.contains(event.target as Node)) return;
      if (
        daysBtnRef.current &&
        !daysBtnRef.current.contains(event.target as Node)
      )
        setDaysOpen(false);
    };
    if (daysOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [daysOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (paxDropdownRef.current?.contains(event.target as Node)) return;
      if (
        paxBtnRef.current &&
        !paxBtnRef.current.contains(event.target as Node)
      )
        setPaxOpen(false);
    };
    if (paxOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [paxOpen]);

  // ─── Stabilise callbacks passed to useLeadColumns ────────────────────────
  const handleUnwantedClick = useCallback(() => {}, []);
  const handleViewLead = useCallback(() => {}, []);
  const setEditLead = useCallback(() => {}, []);

  // ─── Columns ──────────────────────────────────────────────────────────────
  const hookColumns = useLeadColumns({
    handleUnwantedClick,
    handleViewLead,
    setEditLead,
  });

  const handleSwapClick = (lead: LeadRecord) => {
    setSelectedLead(lead);
    setIsSwapModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsAssignModalOpen(false);
    setIsSwapModalOpen(false);
    setSelectedLead(null);
  };

  // Stabilise the actions column – it's defined outside, so it's already stable.
  const actionsColumn: LeadColumn = {
    key: "actions",
    label: "Actions",
    render: (lead: LeadRecord) => (
      <div className="flex gap-1 justify-evenly">
        {/* Rate Quotation Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setRateQuotationLead(lead);
          }}
          className="px-2 py-1 text-xs font-semibold text-white bg-green-600 rounded hover:bg-green-700 flex items-center justify-center"
          title="Rate Quotation"
        >
          💰{" "}
        </button>

        {/* DSR Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            window.dispatchEvent(
              new CustomEvent("dsr-form", {
                detail: { lead, action: "navigate" },
              }),
            );
          }}
          className="px-2 py-1 text-xs font-semibold text-white bg-orange-600 rounded hover:bg-orange-700 flex items-center justify-center"
          title="Add DSR"
        >
          <UserRoundPlus size={20} />
        </button>

        {/* View Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setDetailLead(lead);
            setIsDetailModalOpen(true);
          }}
          className="px-2 py-1 text-white bg-blue-600 rounded hover:bg-blue-700 flex items-center justify-center"
          title="View"
        >
          <Eye size={14} />
        </button>

        {/* Edit Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setDetailLead(lead);
            setIsEditMode(true);
          }}
          className="px-2 py-1 text-white bg-yellow-900 rounded hover:bg-yellow-950 flex items-center justify-center"
          title="Edit"
        >
          <Edit size={14} />
        </button>

        {currentUser?.role_name === "City Manager" && (
          <button
            onClick={(e) => {
              e.stopPropagation();

              console.log("Swap Button Clicked");
              console.log("Lead:", lead);

              setSelectedLead(lead);
              setIsSwapModalOpen(true);
            }}
          >
            <RefreshCw size={16} />
          </button>
        )}
      </div>
    ),
    accessor: () => "",
    sticky: false,
  };

  // ─── Memoise columns – remove detailLead from deps because not used ─────
  const columns: LeadColumn[] = useMemo(() => {
    const withoutActions = hookColumns.filter((col) => col.key !== "actions");
    return [actionsColumn, ...withoutActions];
  }, [hookColumns]); // ← removed detailLead

  // ─── Banner columns meta ───────────────────────────────────────────────────
  const bannerColumnsMeta = useMemo(() => {
    return columns
      .map((column, index) => {
        const bannerCol = TABLE_BANNER_COLUMNS.find(
          (c) => c.key === column.key,
        );
        const groupLabel = bannerCol?.groupLabel;
        const headerBgClass = groupLabel
          ? (BANNER_GROUP_LIGHT_BG_CLASS[groupLabel] ?? "bg-slate-50")
          : "bg-slate-50";
        return { ...column, index, headerBgClass, groupLabel };
      })
      .filter(Boolean)
      .sort((a, b) => a.index - b.index) as (LeadColumn & {
      index: number;
      headerBgClass: string;
      groupLabel?: string;
    })[];
  }, [columns]);

  // ─── Freeze index ──────────────────────────────────────────────────────────
  const freezeIndex = useMemo(() => {
    if (!freezeKey) return -1;
    return bannerColumnsMeta.findIndex((col) => col.key === freezeKey);
  }, [bannerColumnsMeta, freezeKey]);

  useEffect(() => {
    if (!freezeKey) return;
    if (freezeIndex === -1) setFreezeKey(null);
  }, [freezeIndex, freezeKey]);

  const theadRef = useRef<HTMLTableSectionElement>(null);
  const [colWidths, setColWidths] = useState<number[]>([]);

  // ─── Measurement effect – now stable dependencies ──────────────────────
  useEffect(() => {
    const measure = () => {
      if (!theadRef.current) return;
      const headerRow = theadRef.current.querySelectorAll("tr")[1];
      if (!headerRow) return;
      const ths = Array.from(headerRow.querySelectorAll("th"));
      setColWidths(ths.map((th) => th.getBoundingClientRect().width));
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [bannerColumnsMeta, freezeIndex]); // these are now stable

  const calcStickyLeft = useCallback(
    (colIndex: number): number => {
      if (colWidths.length === 0) return colIndex * 120;
      return colWidths.slice(0, colIndex).reduce((acc, w) => acc + w, 0);
    },
    [colWidths],
  );

  // ─── Banner group builder (flat list) ─────────────────────────────────────
  const buildBannerGroups = (
    cols: typeof bannerColumnsMeta,
  ): Array<{
    id: string;
    label: string;
    colSpan: number;
    startIndex: number;
  }> => {
    const groups: Array<{
      id: string;
      label: string;
      colSpan: number;
      startIndex: number;
    }> = [];
    let current: (typeof groups)[0] | null = null;

    cols.forEach((col, i) => {
      if (!col.groupLabel) {
        if (current) {
          groups.push(current);
          current = null;
        }
        groups.push({
          id: `ungrouped-${col.key}`,
          label: "",
          colSpan: 1,
          startIndex: i,
        });
        return;
      }
      if (!current || current.label !== col.groupLabel) {
        if (current) groups.push(current);
        current = {
          id: `${col.groupLabel}-${col.index}`,
          label: col.groupLabel,
          colSpan: 1,
          startIndex: i,
        };
      } else {
        current.colSpan += 1;
      }
    });
    if (current) groups.push(current);
    return groups;
  };

  const bannerGroups = useMemo(
    () => buildBannerGroups(bannerColumnsMeta),
    [bannerColumnsMeta],
  );

  // ─── Filter options ────────────────────────────────────────────────────────
  const statusOptions: ("All" | LeadRecord["status"])[] = [
    "All",
    ...LEAD_STATUS_OPTIONS,
  ];
  const cityOptions: ("All" | (typeof CITY_OPTIONS)[number])[] = [
    "All",
    ...CITY_OPTIONS,
  ];

  // ─── Client-side filters: date range + pax + days + liveorexpiry ──────────
  const filteredLeads = useMemo(() => {
    const startDate = startMonth ? new Date(startMonth) : null;
    const endDate = endMonth ? new Date(`${endMonth}T23:59:59`) : null;
    const now = new Date();

    return leads.filter((lead) => {
      // Date range filter
      if (startDate || endDate) {
        if (!lead.pickupDateTime) return false;
        const pickupDate = new Date(lead.pickupDateTime);
        if (startDate && pickupDate < startDate) return false;
        if (endDate && pickupDate > endDate) return false;
      }

      // Pax filter
      if (
        selectedPax.length > 0 &&
        !selectedPax.includes(Number(lead.passengerTotal))
      )
        return false;

      // Days filter
      if (selectedDays.length > 0 && !selectedDays.includes(Number(lead.days)))
        return false;

      // Live / Expiry filter
      if (liveorexpiryFilter !== "All") {
        if (!lead.pickupDateTime) return false;
        const pickup = new Date(lead.pickupDateTime);
        if (liveorexpiryFilter === "LIVE" && pickup <= now) return false;
        if (liveorexpiryFilter === "EXPIRY" && pickup > now) return false;
      }

      return true;
    });
  }, [
    leads,
    startMonth,
    endMonth,
    selectedPax,
    selectedDays,
    liveorexpiryFilter,
  ]);

  // ─── Stats ────────────────────────────────────────────────────────────────
  const totalLeadsCount = total || 0;
  const statusCountMap: Record<string, number> = {
    NEW: Number(statusCounts?.NEW ?? 0),
    KYC: Number(statusCounts?.KYC ?? 0),
    RFQ: Number(statusCounts?.RFQ ?? 0),
    HOT: Number(statusCounts?.HOT ?? 0),
    "VEH-N": Number(statusCounts?.["VEH-N"] ?? 0),
    LOST: Number(statusCounts?.LOST ?? 0),
    BOOK: Number(statusCounts?.BOOK ?? 0),
  };

  // ─── Edit mode ─────────────────────────────────────────────────────────────
  if (detailLead && isEditMode) {
    return (
      <div className="w-full">
        <SalesEditLeadForm
  initialData={detailLead}
  onSuccess={() => {
    setDetailLead(null);
    setIsEditMode(false);
    dispatch(fetchMySwapLeads({ page: 1 }));
  }}
  onCancel={() => {
    setDetailLead(null);
    setIsEditMode(false);
  }}
/>
      </div>
    );
  }
  // ─── Main render ───────────────────────────────────────────────────────────
  return (
    <>
      <div className="w-full overflow-auto">
        {/* ── Stats Header ── */}
        <div className="mb-3">
          <LeadStatsHeader
            title="Swap Lead Manager"
            subtitle="Tele-Sales"
            totalLeads={totalLeadsCount}
            counts={statusCountMap}
            statusFilter={statusFilter}
            onStatusChange={handleStatusChange}
            filterSlot={
              <AllRegionZoneCityFilter
                selectedRegion={selectedRegion}
                selectedZone={selectedZone}
                selectedCity={selectedCity}
                onRegionChange={handleRegionChange}
                onZoneChange={handleZoneChange}
                onCityChange={handleCityChange}
                layout="row"
              />
            }
          />
        </div>

        {/* ── Filters ── */}
        <div className="sticky md:top-28 z-30 bg-white shadow-sm rounded-2xl">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {/* Search */}
            <div className="flex flex-col gap-1">
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search (name, phone, city…)"
                className="w-full px-3 py-2 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              />
            </div>

            {/* Status */}
            <div className="flex flex-col gap-1">
              <select
                value={statusFilter}
                onChange={(e) =>
                  handleStatusChange(e.target.value as typeof statusFilter)
                }
                className="w-full px-3 py-2 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              >
                <option value="All">All Statuses</option>
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {/* Age Filter */}
            <div className="flex flex-col gap-1">
              <select
                value={ageFilter}
                onChange={(e) => {
                  setAgeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              >
                <option value="">All Age</option>
                <option value="0-5">0-5 Age</option>
                <option value="6-10">6-10 Age</option>
                <option value="11-15">11-15 Age</option>
                <option value="16-30">16-30 Age</option>
                <option value="31-60">31-60 Age</option>
                <option value="60+">60+ Age</option>
              </select>
            </div>

            {/* Live / Expiry Filter */}
            <div className="flex flex-col gap-1">
              <select
                value={liveorexpiryFilter}
                onChange={(e) => handleLiveorexpiryChange(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
              >
                <option value="All">Live & Expiry</option>
                <option value="LIVE">🟢 Live</option>
                <option value="EXPIRY">🔴 Expiry</option>
              </select>
            </div>

            {/* Date range */}
            <div className="flex gap-2 lg:col-span-2">
              <input
                type={startType}
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                placeholder="Start Date"
                onFocus={(e) => {
                  setStartType("date");
                  setTimeout(() => {
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }, 0);
                }}
                onClick={(e) => {
                  setStartType("date");
                  setTimeout(() => {
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }, 0);
                }}
                onBlur={() => {
                  if (!startMonth) setStartType("text");
                }}
                className="px-3 h-9 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white flex-1 min-w-0"
              />
              <input
                type={endType}
                value={endMonth}
                min={startMonth}
                onChange={(e) => setEndMonth(e.target.value)}
                placeholder="End Date"
                onFocus={(e) => {
                  setEndType("date");
                  setTimeout(() => {
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }, 0);
                }}
                onClick={(e) => {
                  setEndType("date");
                  setTimeout(() => {
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }, 0);
                }}
                onBlur={() => {
                  if (!endMonth) setEndType("text");
                }}
                className="px-3 h-9 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 bg-white flex-1 min-w-0"
              />
            </div>

            {/* Row 2 — Month buttons + all secondary filters */}
            <div className="flex flex-col md:flex-row items-start md:items-center gap-3 lg:col-span-6 mt-1 flex-wrap">
              {/* Month buttons */}
              <div className="flex gap-2 overflow-x-auto pb-1 flex-shrink-0">
                {MONTH_OPTIONS.map((month) => {
                  const isActive = selectedMonth === month.value;
                  const monthLeadCount = monthlyStats
                    .filter((stat) => {
                      // stat.month = "YYYY-MM" (calendar); match by Financial Year
                      const [, statMonth] = stat.month.split("-");
                      const yearMatch =
                        yearFilter === "All"
                          ? true
                          : getFinancialYearOfDate(`${stat.month}-01`) ===
                            Number(yearFilter);
                      return statMonth === month.value && yearMatch;
                    })
                    .reduce((sum, stat) => sum + Number(stat.leadCount), 0);

                  return (
                    <button
                      key={month.value}
                      type="button"
                      onClick={() =>
                        setSelectedMonth(isActive ? null : month.value)
                      }
                      className={`text-sm font-extrabold rounded-lg transition-all shadow-sm min-w-[50px] h-9 px-2 flex-shrink-0 ${
                        isActive
                          ? "bg-green-600 text-white"
                          : "bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200"
                      }`}
                    >
                      {month.label}
                      <span
                        className={`ml-1 text-xs font-bold rounded-full px-1.5 py-0.5 ${
                          isActive
                            ? "bg-white text-green-700"
                            : "bg-red-700 text-white"
                        }`}
                      >
                        {monthLeadCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Year */}
              <div className="flex-shrink-0">
                <select
                  value={yearFilter}
                  onChange={(e) =>
                    setYearFilter(e.target.value)
                  }
                  className="px-3 h-9 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  {YEAR_OPTIONS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr === "All" ? "All" : `FY ${formatFinancialYear(yr)}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Zone Advisor dropdown */}
              {zonesAdvisors && zonesAdvisors.length > 0 && (
                <div className="flex-shrink-0">
                  <select
                    value={selectedAdvisorId ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedAdvisorId(val ? Number(val) : null);
                      setCurrentPage(1);
                    }}
                    className="px-3 h-9 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                  >
                    <option value="">All Advisors</option>
                    {zonesAdvisors.map((advisor) => (
                      <option key={advisor.id} value={advisor.id}>
                        {advisor.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <select
                  value={daysFilter}
                  onChange={(e) => {
                    setDaysFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="">All Days</option>
                  <option value="1">1 Day</option>
                  <option value="2">2 Day</option>
                  <option value="3">3 Day</option>
                  <option value="4">4 Day</option>
                  <option value="5">5 Day</option>
                  <option value="6">6 Day</option>
                  <option value="7">7 Day</option>
                  <option value="8">8 Day</option>
                  <option value="9">9 Day</option>
                  <option value="10">10 Day</option>
                  <option value="11-15">11-15 Day</option>
                  <option value="16-30">16-30 Day</option>
                  <option value="31-60">31-60 Day</option>
                  <option value="60+">60+ Day</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <select
                  value={paxFilter}
                  onChange={(e) => {
                    setPaxFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="">All Pax</option>
                  <option value="1-4">1-4 Pax</option>
                  <option value="5-7">5-7 Pax</option>
                  <option value="8-13">8-13 Pax</option>
                  <option value="14-20">14-20 Pax</option>
                  <option value="21-30">21-30 Pax</option>
                  <option value="31-40">31-40 Pax</option>
                  <option value="41-50">41-50 Pax</option>
                  <option value="51-60">51-60 Pax</option>
                  <option value="60+">60+ Pax</option>
                </select>
              </div>

              {/* Freeze Columns */}
              <div className="flex-shrink-0">
                <select
                  value={freezeKey ?? "none"}
                  onChange={(e) =>
                    setFreezeKey(
                      e.target.value === "none" ? null : e.target.value,
                    )
                  }
                  className="px-3 h-9 text-sm font-semibold border rounded-lg shadow-sm border-slate-300 text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="none">Freeze Columns</option>
                  {columns.map((column) => (
                    <option key={column.key} value={column.key}>
                      {column.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
        {/* ── Table Container ── */}
        <div className="mt-2 bg-white border shadow-sm rounded-3xl border-white w-full flex flex-col">
          <div
            className="border border-white rounded-2xl"
            style={{
              maxHeight: "calc(100vh - 320px)",
              overflowY: "auto",
              overflowX: "auto",
            }}
          >
            <table className="min-w-full text-xs border-collapse border border-white sm:text-sm">
              <thead
                ref={theadRef}
                style={{ position: "sticky", top: 0, zIndex: 20 }}
              >
                {/* Banner / group header row */}
                <tr>
                  {bannerGroups.map((group) => {
                    const bgClass = group.label
                      ? (BANNER_GROUP_BG_CLASS[group.label] ?? "bg-slate-900")
                      : "bg-white";

                    const isFrozenBanner =
                      freezeIndex >= 0 && group.startIndex <= freezeIndex;

                    return (
                      <th
                        key={group.id}
                        colSpan={group.colSpan}
                        className={`p-1 ${group.label ? "border border-white" : ""} ${bgClass}`}
                        style={
                          isFrozenBanner
                            ? {
                                position: "sticky",
                                left: calcStickyLeft(group.startIndex),
                                zIndex: 40,
                              }
                            : {}
                        }
                      >
                        {group.label && (
                          <div className="px-2 py-1 text-[18px] font-black uppercase tracking-[0.35em] text-white">
                            {group.label}
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>

                {/* Column label row */}
                <tr>
                  {bannerColumnsMeta.map((column, i) => {
                    const isFrozen = freezeIndex >= 0 && i <= freezeIndex;
                    const bgClass = column.groupLabel
                      ? (BANNER_GROUP_BG_CLASS[column.groupLabel] ??
                        "bg-slate-900")
                      : "bg-slate-900";

                    return (
                      <th
                        key={column.key}
                        scope="col"
                        className={`border border-white ${bgClass} px-1 text-left text-[11px] font-bold uppercase tracking-wide text-white sm:text-xs`}
                        style={
                          isFrozen
                            ? {
                                position: "sticky",
                                left: calcStickyLeft(i),
                                zIndex: 30,
                              }
                            : {}
                        }
                      >
                        <div className="relative flex items-center justify-between w-full">
                          <span className="text-center w-full">
                            {column.label}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      className="text-sm font-semibold text-center border border-white text-slate-500 py-8"
                      colSpan={bannerColumnsMeta.length}
                    >
                      Loading...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      className="px-4 text-sm font-semibold text-center border border-white text-rose-500 py-8"
                      colSpan={bannerColumnsMeta.length}
                    >
                      Error: {error}
                    </td>
                  </tr>
                ) : filteredLeads.length === 0 ? (
                  <tr>
                    <td
                      className="px-4 text-sm font-semibold text-center border border-white text-slate-500 py-8"
                      colSpan={bannerColumnsMeta.length}
                    >
                      No leads.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead, rowIndex) => {
                    const rowBaseHex =
                      rowIndex % 2 === 0 ? "#ffffff" : "#f8fafc";

                    return (
                      <tr key={lead.id}>
                        {bannerColumnsMeta.map((column, i) => {
                          const isFrozen = freezeIndex >= 0 && i <= freezeIndex;
                          const isAddress =
                            column.key === "pickupAddress" ||
                            column.key === "dropAddress" ||
                            column.key === "itinerary";

                          const frozenBgColor = isFrozen
                            ? (BG_CLASS_TO_HEX[column.headerBgClass] ??
                              rowBaseHex)
                            : undefined;

                          return (
                            <td
                              key={column.key}
                              className={`border border-white text-slate-800 p-[3px_6px]
                                ${
                                  column.key === "itinerary"
                                    ? "whitespace-normal break-words max-w-[300px]"
                                    : "whitespace-nowrap"
                                }
                                ${isAddress ? "text-[12px] !font-normal" : "text-sm font-extrabold"}
                                ${isFrozen ? "" : column.headerBgClass}
                              `}
                              style={{
                                ...(isFrozen
                                  ? {
                                      position: "sticky",
                                      left: calcStickyLeft(i),
                                      zIndex: 10,
                                      backgroundColor: frozenBgColor,
                                    }
                                  : {}),
                              }}
                            >
                              {column.render(lead, rowIndex)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages ?? 1}
            totalItems={total ?? 0}
            rowsPerPage={rowsPerPage}
            onPageChange={handlePageChange}
          />
        </div>
      </div>

      {/* Lead Details Modal */}
      {isDetailModalOpen && detailLead && (
        <LeadDetailsModel
          lead={detailLead}
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setTimeout(() => setDetailLead(null), 300);
          }}
        />
      )}

      {/* Rate Quotation Modal */}
      {rateQuotationLead && (
        <RateQuotationModel
          lead={rateQuotationLead}
          isOpen={true}
          onClose={() => setRateQuotationLead(null)}
        />
      )}

      {isSwapModalOpen && selectedLead && (
        <SwapSalesModal
          isOpen={isSwapModalOpen}
          onClose={handleCloseModal}
          leadId={selectedLead.id}
          cityId={selectedLead.city_id}
        />
      )}
    </>
  );
}