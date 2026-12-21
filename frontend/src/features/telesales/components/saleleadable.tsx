"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import SalesEditLeadForm from "@/features/telesales/components/salesEditLeadForm";
import type { LeadRecord } from "@/types/types";
import { useDispatch, useSelector } from "react-redux";
import { AppDispatch, RootState } from "@/store/store";
import RateQuotationModel from "@/features/rate-quotation/components/rateQuotationFormComponents/RateQuotationForm";
import Pagination from "@/components/ui/pagination";
import LeadDetailsModel from "../../leads/components/LeadModel/leadTabledetailsmodel";
import SwapSalesModal from "../../leads/components/LeadModel/SwapModel";
import FollowUpTable from "../../leads/components/FollowUp/FollowUpTable";
import DsrForm from "@/features/dsr/components/DsrForm";
import {
  TABLE_BANNER_COLUMNS,
  BANNER_GROUP_LIGHT_BG_CLASS,
  BANNER_GROUP_BG_CLASS,
  LEAD_STATUS_OPTIONS,
  MONTH_OPTIONS,
} from "../../leads/types/LeadsTable/leadstabledata";
import {
  addRealtimeAssignedLead,
  fetchMyAssignedLeads,
  setAssignedStatus,
  updateRealtimeAssignedLead,
} from "@/features/user/accessSlice";

import { createPortal } from "react-dom";
import {
  Eye,
  Edit,
  RefreshCw,
  MessageCirclePlus,
  FileSpreadsheet,
  MoreHorizontal, // 3-dot icon
  IndianRupee,  // optional, replaces the 💰 emoji
} from "lucide-react";
import {
  useLeadColumns,
  type LeadColumn,
} from "../../leads/types/LeadsTable/leadTableColumns";
import { connectSocket } from "@/lib/socket";
import {
  listenToAdviserLeads,
  listenToLeadUpdated,
  removeLeadListeners,
} from "@/lib/socket/leadsocket";
import {
  formatFinancialYear,
  getFinancialYearOfDate,
  listFinancialYears,
} from "@/lib/financialYear";
import LeadStatsHeader from "./TelesalesLeadsTable/LeadStatsHeader";
import { AllRegionZoneCityFilter } from "@/components/ui/AllRegionZoneCityFilter";
import MultiSelectDropdown from "./TelesalesLeadsTable/TelesalesLeadsTableDropdown";
import {
  ageOptions,
  daysOptions,
  paxOptions,
} from "./TelesalesLeadsTable/TelesalesLeadsTableFilter";

// Restored: needed by the `cityFilter` type below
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
type ActionItem = {
  key: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  colorClass?: string;
  hidden?: boolean;
};

function ActionsMenu({ items }: { items: ActionItem[] }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const MENU_WIDTH = 190;
  const visibleItems = items.filter((i) => !i.hidden);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) return setOpen(false);

    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const estimatedHeight = visibleItems.length * 36 + 8;
      const openUp = rect.bottom + estimatedHeight > window.innerHeight;
      setPos({
        top: openUp ? rect.top - estimatedHeight : rect.bottom + 4,
        left: Math.max(8, rect.right - MENU_WIDTH), // right-align to button
      });
    }
    setOpen(true);
  };

  // close on outside click / scroll / resize / Escape
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (
        !menuRef.current?.contains(e.target as Node) &&
        !btnRef.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);

    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true); // true = catches table scroll
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <>
     <button
  ref={btnRef}
  type="button"
  onClick={toggle}
  className="flex items-center justify-center w-9 h-9 rounded-lg text-white shadow-sm transition-colors bg-[#3F6212] hover:bg-[#365314]"
  style={open ? { backgroundColor: "#365314" } : undefined}
  title="Actions"
  aria-haspopup="menu"
  aria-expanded={open}
>
  <MoreHorizontal size={24} strokeWidth={3} />
</button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: MENU_WIDTH,
              zIndex: 9999,
            }}
            className="py-1 bg-white border rounded-lg shadow-lg border-slate-200"
          >
            {visibleItems.map((item) => (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  item.onClick();
                }}
                className="flex items-center w-full gap-2 px-3 py-2 text-sm font-semibold text-left text-slate-700 hover:bg-slate-100"
              >
                <span className={item.colorClass}>{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
export default function LeadsTable() {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cityFilter] = useState<"All" | (typeof CITY_OPTIONS)[number]>("All");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [yearFilter, setYearFilter] =
    useState<string>("All");
  const [selectedAdvisorId, setSelectedAdvisorId] = useState<number | null>(
    null,
  );
  // DSR full-page mode state
  const [dsrLead, setDsrLead] = useState<LeadRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    "All" | LeadRecord["status"]
  >("All");

  const [startMonth, setStartMonth] = useState("");
  const [endMonth, setEndMonth] = useState("");
  const [startType, setStartType] = useState("text");
  const [endType, setEndType] = useState("text");
  const [selectedPax] = useState<number[]>([]);
  const [selectedDays] = useState<number[]>([]);
  const [detailLead, setDetailLead] = useState<LeadRecord | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [freezeKey, setFreezeKey] = useState<string | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 50;

  // Rate Quotation full-page mode state
  const [rateQuotationLead, setRateQuotationLead] = useState<LeadRecord | null>(
    null,
  );

  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);

  const [, setIsAssignModalOpen] = useState(false);

  const [followUpLead, setFollowUpLead] = useState<LeadRecord | null>(null);
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);

  // ─── Live/Expiry filter state ──────────────────────────────────────────────
  const [liveorexpiryFilter, setLiveorexpiryFilter] = useState<string>("All");

  // Age/Days/Pax filters are arrays (multi-select, backend builds OR across ranges)
  const [ageFilter, setAgeFilter] = useState<string[]>([]);
  const [daysFilter, setDaysFilter] = useState<string[]>([]);
  const [paxFilter, setPaxFilter] = useState<string[]>([]);

  // ─── Region / Zone / City ──────────────────────────────────────────────────
  const [selectedRegion, setSelectedRegion] = useState("");
  const [selectedRegionId, setSelectedRegionId] = useState<number | null>(null);
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedCityId, setSelectedCityId] = useState<number | null>(null);

  const [selectedZone, setSelectedZone] = useState("");
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);

  const dispatch = useDispatch<AppDispatch>();

  const { assignedLeads } = useSelector(
    (state: RootState) => state.travelAdvisor,
  );
  const { currentUser } = useSelector((state: RootState) => state.user);
  const {
    leads,
    loading,
    error,
    totalPages,
    total,
    statusCounts,
    monthlyStats,
    zonesAdvisors,
  } = assignedLeads;

  // ─── Search debounce (400ms) ───────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 400);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // ─── Socket listeners ──────────────────────────────────────────────────────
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

  // ─── buildFetchArgs ────────────────────────────────────────────────────────
  const buildFetchArgs = useCallback(
    (page: number) => ({
      page,
      search: debouncedSearch.trim() || undefined,
      cityIds: selectedCityId
        ? [selectedCityId]
        : cityFilter !== "All" && CITY_ID_MAP[cityFilter]
          ? [CITY_ID_MAP[cityFilter]]
          : undefined,
      month: selectedMonth ? parseInt(selectedMonth) : null,
      year: yearFilter !== "All" ? parseInt(yearFilter) : null,
      advisorId: selectedAdvisorId ?? undefined,
      status: statusFilter !== "All" ? statusFilter : undefined,
      regionId: selectedRegionId ?? null,
      zoneId: selectedZoneId ?? null,
      ageFilter: ageFilter.length > 0 ? ageFilter : undefined,
      daysFilter: daysFilter.length > 0 ? daysFilter : undefined,
      paxFilter: paxFilter.length > 0 ? paxFilter : undefined,
      liveorexpiry: liveorexpiryFilter !== "All" ? liveorexpiryFilter : null,
    }),
    [
      debouncedSearch,
      cityFilter,
      selectedCityId,
      selectedRegionId,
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

  // ─── Page reset effect ─────────────────────────────────────────────────────
  useEffect(() => {
    setCurrentPage(1);
  }, [
    debouncedSearch,
    cityFilter,
    selectedCityId,
    selectedRegionId,
    selectedZoneId,
    selectedMonth,
    yearFilter,
    selectedAdvisorId,
    statusFilter,
    ageFilter,
    daysFilter,
    paxFilter,
  ]);

  // ─── Main fetch ────────────────────────────────────────────────────────────
  useEffect(() => {
    dispatch(fetchMyAssignedLeads(buildFetchArgs(currentPage)));
  }, [dispatch, currentPage, buildFetchArgs]);

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleRegionChange = (regionId: string) => {
    setSelectedRegion(regionId);
    setSelectedRegionId(regionId ? Number(regionId) : null);

    setSelectedZone("");
    setSelectedZoneId(null);

    setSelectedCity("");
    setSelectedCityId(null);

    setSelectedAdvisorId(null);
    setCurrentPage(1);
  };

  const handleZoneChange = (zone: string) => {
    setSelectedZone(zone);
    setSelectedZoneId(zone ? Number(zone) : null);
  };

  const handleCityChange = (city: string) => {
    setSelectedCity(city);
    setSelectedCityId(city ? Number(city) : null);
  };

  useEffect(() => {
    const handleLeadSubmitted = () => {
      dispatch(fetchMyAssignedLeads({ page: 1 }));
    };
    window.addEventListener("leadSubmitted", handleLeadSubmitted);
    return () =>
      window.removeEventListener("leadSubmitted", handleLeadSubmitted);
  }, [dispatch]);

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

  // ─── Stabilise callbacks passed to useLeadColumns ─────────────────────────
  const handleUnwantedClick = useCallback(() => {}, []);
  const handleViewLead = useCallback(() => {}, []);
  const setEditLead = useCallback(() => {}, []);

  // ─── Columns ───────────────────────────────────────────────────────────────
  const hookColumns = useLeadColumns({
    handleUnwantedClick,
    handleViewLead,
    setEditLead,
  });

  const handleCloseModal = () => {
    setIsAssignModalOpen(false);
    setIsSwapModalOpen(false);
    setSelectedLead(null);
  };

  const actionsColumn: LeadColumn = {
  key: "actions",
  label: "Actions",
  render: (lead: LeadRecord) => (
    <div className="flex justify-center">
      <ActionsMenu
        items={[
          {
            key: "rate",
            label: "Rate Quotation",
            icon: <IndianRupee size={14} />,
            colorClass: "text-green-600",
            onClick: () => setRateQuotationLead(lead),
          },
          {
            key: "dsr",
            label: "Add DSR",
            icon: <FileSpreadsheet size={14} />,
            colorClass: "text-purple-600",
            onClick: () => setDsrLead(lead),
          },
          {
            key: "view",
            label: "View",
            icon: <Eye size={14} />,
            colorClass: "text-blue-600",
            onClick: () => {
              setDetailLead(lead);
              setIsDetailModalOpen(true);
            },
          },
          {
            key: "edit",
            label: "Edit",
            icon: <Edit size={14} />,
            colorClass: "text-yellow-900",
            onClick: () => {
              setDetailLead(lead);
              setIsEditMode(true);
            },
          },
          {
            key: "followup",
            label: "Add FollowUp",
            icon: <MessageCirclePlus size={14} />,
            colorClass: "text-orange-600",
            onClick: () => {
              setFollowUpLead(lead);
              setIsFollowUpModalOpen(true);
            },
          },
          {
            key: "swap",
            label: "Swap Advisor",
            icon: <RefreshCw size={14} />,
            colorClass: "text-cyan-600",
            hidden: currentUser?.role_name !== "City Manager",
            onClick: () => {
              setSelectedLead(lead);
              setIsSwapModalOpen(true);
            },
          },
        ]}
      />
    </div>
  ),
  accessor: () => "",
  sticky: false,
};

  const columns: LeadColumn[] = useMemo(() => {
    const withoutActions = hookColumns.filter((col) => col.key !== "actions");
    return [actionsColumn, ...withoutActions];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hookColumns, currentUser?.role_name]);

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

  // ─── Column width measurement ──────────────────────────────────────────────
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
  }, [bannerColumnsMeta, freezeIndex]);

  const calcStickyLeft = useCallback(
    (colIndex: number): number => {
      if (colWidths.length === 0) return colIndex * 120;
      return colWidths.slice(0, colIndex).reduce((acc, w) => acc + w, 0);
    },
    [colWidths],
  );

  // ─── Banner group builder ──────────────────────────────────────────────────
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

  // ─── Stats ─────────────────────────────────────────────────────────────────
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

  // ─── Edit mode (full page) ─────────────────────────────────────────────────
  if (detailLead && isEditMode) {
    return (
      <div className="w-full">
        <SalesEditLeadForm
          initialData={detailLead}
          onSuccess={() => {
            setDetailLead(null);
            setIsEditMode(false);
            dispatch(fetchMyAssignedLeads({ page: 1 }));
          }}
          onCancel={() => {
            setDetailLead(null);
            setIsEditMode(false);
          }}
        />
      </div>
    );
  }

  // ─── Rate Quotation mode (full page, same as Edit) ─────────────────────────
  if (rateQuotationLead) {
    return (
      <div className="w-full">
        <RateQuotationModel
          lead={rateQuotationLead}
          isOpen={true}
          onClose={() => setRateQuotationLead(null)}
        />
      </div>
    );
  }

  // ─── DSR mode (full page, same as Rate Quotation) ──────────────────────────
  if (dsrLead) {
    return (
      <div className="w-full">
        <div className="mb-3">
          <button
            type="button"
            onClick={() => setDsrLead(null)}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-100"
          >
            ← Back to Leads
          </button>
        </div>
        <DsrForm leadData={dsrLead} onEditComplete={() => setDsrLead(null)} />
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
                onYearChange={(year) => {
                  setYearFilter(year || "All");
                  setCurrentPage(1);
                }}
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
              <MultiSelectDropdown
                label="Age"
                options={ageOptions}
                selected={ageFilter}
                onChange={(values: string[]) => {
                  setAgeFilter(values);
                  setCurrentPage(1);
                }}
              />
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

              <MultiSelectDropdown
                label="Days"
                options={daysOptions}
                selected={daysFilter}
                onChange={(values: string[]) => {
                  setDaysFilter(values);
                  setCurrentPage(1);
                }}
              />

              <MultiSelectDropdown
                label="Pax"
                options={paxOptions}
                selected={paxFilter}
                onChange={(values: string[]) => {
                  setPaxFilter(values);
                  setCurrentPage(1);
                }}
              />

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

      {/* Follow Up Modal */}
      {isFollowUpModalOpen && followUpLead && (
        <FollowUpTable
          lead={followUpLead}
          onClose={() => {
            setIsFollowUpModalOpen(false);
            setFollowUpLead(null);
          }}
        />
      )}

      {/* Swap Advisor Modal */}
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
