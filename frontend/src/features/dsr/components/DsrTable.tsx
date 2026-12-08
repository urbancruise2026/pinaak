"use client";

import React, { useState, useEffect } from "react";
import { DsrRecord } from "@/types/types";
import { useDispatch, useSelector } from "react-redux";
import { AppDispatch, RootState } from "@/store/store";
import { fetchAllDsr } from "@/features/dsr/dsrSlice";
import Pagination from "@/components/ui/pagination";
import ViewDsrModal from "./viewDsrModel";
import DsrForm from "./DsrForm";
import {
  MoreVertical,
  ReceiptText,
  Share2,
  Printer,
  Eye,
  Edit,
  Trash2,
  Search,
  Download,
  RefreshCw,
  ArrowLeft,
} from "lucide-react";

// ─── Helpers ────────────────────────────────────────────────────────────────
const toNumber = (v: any) => {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
};

const formatCurrency = (v: any) => {
  const n = toNumber(v);
  if (!n) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
};

const formatDate = (v: any) => {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
};

// customer_amount / vendor_amount array ho ya JSON string, dono chalega
const parseList = (v: any): any[] => {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  try {
    const p = JSON.parse(v);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
};

// ─── Column config (payload ke keys) ────────────────────────────────────────
type ColType = "text" | "currency" | "date" | "actions";

type Column = {
  key: string;
  label: string;
  group: GroupName;
  type?: ColType;
  width?: string;
  sortable?: boolean; // sirf wahi jo backend SORT_MAP me hain
};

type GroupName =
  | "Basic Info"
  | "Vehicle"
  | "Customer Quote"
  | "Vendor Billing"
  | "TA"
  | "UC"
  | "Customer Payment"
  | "Vendor Payment"
  | "Remarks"
  | "Feedback"
  | "Actions";

// Colors hex me hain (inline style) taaki Tailwind config / purge pe depend na kare
const GROUP_COLORS: Record<GroupName, { dark: string; light: string }> = {
  "Basic Info": { dark: "#64748B", light: "#F1F5F9" },
  Vehicle: { dark: "#6366F1", light: "#EEF2FF" },
  "Customer Quote": { dark: "#EA8A45", light: "#FFF4E8" },
  "Vendor Billing": { dark: "#4F83CC", light: "#EFF6FF" },
  TA: { dark: "#269E91", light: "#E9F8F5" },
  UC: { dark: "#9670C9", light: "#F5F0FC" },
  "Customer Payment": { dark: "#C99535", light: "#FFF8E8" },
  "Vendor Payment": { dark: "#3995B8", light: "#EDF8FC" },
  Remarks: { dark: "#D66B83", light: "#FFF1F4" },
  Feedback: { dark: "#48A17A", light: "#EDF8F1" },
  Actions: { dark: "#596579", light: "#F1F3F6" },
};

const COLUMNS: Column[] = [
  // Basic
  {
    key: "dsrDate",
    label: "DSR Date",
    group: "Basic Info",
    type: "date",
    width: "min-w-[100px]",
    sortable: true,
  },
  {
    key: "bookingId",
    label: "Booking ID",
    group: "Basic Info",
    width: "min-w-[110px]",
    sortable: true,
  },
  {
    key: "fullName",
    label: "Full Name",
    group: "Basic Info",
    width: "min-w-[160px]",
    sortable: true,
  },
  {
    key: "companyName",
    label: "Company",
    group: "Basic Info",
    width: "min-w-[140px]",
    sortable: true,
  },
  {
    key: "tripStartDate",
    label: "Trip Start",
    group: "Basic Info",
    type: "date",
    width: "min-w-[100px]",
    sortable: true,
  },
  {
    key: "tripEndDate",
    label: "Trip End",
    group: "Basic Info",
    type: "date",
    width: "min-w-[100px]",
    sortable: true,
  },
  {
    key: "tripDays",
    label: "Days",
    group: "Basic Info",
    width: "min-w-[60px]",
  },
  {
    key: "pickupPoint",
    label: "Pickup Point",
    group: "Basic Info",
    width: "min-w-[140px]",
  },
  {
    key: "itineraryPoint",
    label: "Itinerary",
    group: "Basic Info",
    width: "min-w-[140px]",
  },
  {
    key: "dropPoint",
    label: "Drop Point",
    group: "Basic Info",
    width: "min-w-[140px]",
  },
  {
    key: "pickupPax",
    label: "Pax",
    group: "Basic Info",
    width: "min-w-[60px]",
  },
  {
    key: "quoteOccasion",
    label: "Occasion",
    group: "Basic Info",
    width: "min-w-[120px]",
  },

  // Vehicle
  {
    key: "dsrVehicles",
    label: "Vehicle",
    group: "Vehicle",
    width: "min-w-[110px]",
  },
  {
    key: "dsrCategory",
    label: "Category",
    group: "Vehicle",
    width: "min-w-[100px]",
  },
  {
    key: "vehNo",
    label: "Veh No",
    group: "Vehicle",
    width: "min-w-[120px]",
    sortable: true,
  },
  {
    key: "vehicleDriver",
    label: "Driver",
    group: "Vehicle",
    width: "min-w-[120px]",
  },
  {
    key: "vehicleVendorName",
    label: "Vendor Name",
    group: "Vehicle",
    width: "min-w-[120px]",
  },

  // Customer quote
  {
    key: "quoteCustomerRate",
    label: "Rate",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "quoteCustomerToll",
    label: "Toll",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "quoteParkTax",
    label: "Park Tax",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "quoteGstAmt",
    label: "GST",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "quoteTotal",
    label: "Total",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "quoteTds",
    label: "TDS",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "quoteRemainingAmount",
    label: "Remaining",
    group: "Customer Quote",
    type: "currency",
    width: "min-w-[100px]",
  },

  // Vendor billing
  {
    key: "vendorRate",
    label: "Vendor Rate",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "vendorGstAmt",
    label: "GST",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "vendorToll",
    label: "Toll",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "vendorParkTax",
    label: "Park Tax",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "customerToVendor",
    label: "Cust → Vendor",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[110px]",
  },
  {
    key: "vendorOutstanding",
    label: "Outstanding",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "vendorPaymentAmount",
    label: "Payment",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "vendorBalanceAmount",
    label: "Balance",
    group: "Vendor Billing",
    type: "currency",
    width: "min-w-[100px]",
  },

  // TA
  {
    key: "taPaymentStatus",
    label: "Status",
    group: "TA",
    width: "min-w-[90px]",
  },
  {
    key: "taRate",
    label: "Rate",
    group: "TA",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "taPay",
    label: "Pay",
    group: "TA",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "taBalanceAmount",
    label: "Balance",
    group: "TA",
    type: "currency",
    width: "min-w-[100px]",
  },

  // UC
  {
    key: "ucPaymentStatus",
    label: "Status",
    group: "UC",
    width: "min-w-[90px]",
  },
  {
    key: "ucFinalBalance",
    label: "Final Balance",
    group: "UC",
    type: "currency",
    width: "min-w-[110px]",
  },
  {
    key: "ucBeforeAmount",
    label: "Before Amt",
    group: "UC",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "ucFinalAmount",
    label: "Final Amt",
    group: "UC",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "ucGst",
    label: "GST",
    group: "UC",
    type: "currency",
    width: "min-w-[90px]",
  },

  // Customer payment (pehli entry; poori list Total pe hover karne se dikhegi)
  {
    key: "customerPaymentDate",
    label: "Received Date",
    group: "Customer Payment",
    type: "date",
    width: "min-w-[110px]",
  },
  {
    key: "customerUcBankName",
    label: "UC Bank",
    group: "Customer Payment",
    width: "min-w-[110px]",
  },
  {
    key: "customerBankName",
    label: "Customer Bank",
    group: "Customer Payment",
    width: "min-w-[120px]",
  },
  {
    key: "customerTransactionId",
    label: "Txn ID",
    group: "Customer Payment",
    width: "min-w-[120px]",
  },
  {
    key: "customerBookingAmount",
    label: "Booking Amt",
    group: "Customer Payment",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "customerOtherAmount",
    label: "Other Amt",
    group: "Customer Payment",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "customerPaymentRemarks",
    label: "Remarks",
    group: "Customer Payment",
    width: "min-w-[130px]",
  },
  {
    key: "customerEnteredBy",
    label: "Entered By",
    group: "Customer Payment",
    width: "min-w-[100px]",
  },

  // Vendor payment
  {
    key: "vendorPaymentDate",
    label: "Paid Date",
    group: "Vendor Payment",
    type: "date",
    width: "min-w-[110px]",
  },
  {
    key: "vendorUcBankName",
    label: "UC Bank",
    group: "Vendor Payment",
    width: "min-w-[110px]",
  },
  {
    key: "vendorBankName",
    label: "Vendor Bank",
    group: "Vendor Payment",
    width: "min-w-[120px]",
  },
  {
    key: "vendorTransactionId",
    label: "Txn ID",
    group: "Vendor Payment",
    width: "min-w-[120px]",
  },
  {
    key: "vendorBookingAmount",
    label: "Booking Amt",
    group: "Vendor Payment",
    type: "currency",
    width: "min-w-[100px]",
  },
  {
    key: "vendorOtherAmount",
    label: "Other Amt",
    group: "Vendor Payment",
    type: "currency",
    width: "min-w-[90px]",
  },
  {
    key: "vendorPaymentRemarks",
    label: "Remarks",
    group: "Vendor Payment",
    width: "min-w-[130px]",
  },
  {
    key: "vendorEnteredBy",
    label: "Entered By",
    group: "Vendor Payment",
    width: "min-w-[100px]",
  },

  // Remarks
  { key: "remarksTS", label: "TS", group: "Remarks", width: "min-w-[130px]" },
  { key: "remarksMIS", label: "MIS", group: "Remarks", width: "min-w-[130px]" },
  {
    key: "remarksByAccounts",
    label: "Accounts",
    group: "Remarks",
    width: "min-w-[130px]",
  },
  {
    key: "refundCancelShare",
    label: "Refund/Cancel",
    group: "Remarks",
    width: "min-w-[130px]",
  },

  // Feedback
  {
    key: "feedbackByOfcs",
    label: "By OFCS",
    group: "Feedback",
    width: "min-w-[130px]",
  },
  {
    key: "feedbackByCustomer",
    label: "By Customer",
    group: "Feedback",
    width: "min-w-[130px]",
  },
  {
    key: "googleRating",
    label: "Google ★",
    group: "Feedback",
    width: "min-w-[80px]",
  },
  {
    key: "mobileAppRating",
    label: "App ★",
    group: "Feedback",
    width: "min-w-[80px]",
  },

  // Actions
  {
    key: "actions",
    label: "Actions",
    group: "Actions",
    type: "actions",
    width: "min-w-[150px]",
  },
];

// Top banner groups (consecutive columns same group)
const BANNER_GROUPS = COLUMNS.reduce<{ label: GroupName; colSpan: number }[]>(
  (acc, col) => {
    const last = acc[acc.length - 1];
    if (last && last.label === col.group) last.colSpan += 1;
    else acc.push({ label: col.group, colSpan: 1 });
    return acc;
  },
  [],
);

// ─── Payment tooltip (customer / vendor) ────────────────────────────────────
function PaymentTooltip({
  records,
  type,
}: {
  records: any[];
  type: "customer" | "vendor";
}) {
  const p = type;
  const isCustomer = type === "customer";
  const gradient = isCustomer
    ? "from-orange-500 to-orange-600"
    : "from-blue-500 to-blue-600";
  const accent = isCustomer ? "text-orange-600" : "text-blue-600";

  const booking = (r: any) => toNumber(r[`${p}BookingAmount`]);
  const other = (r: any) => toNumber(r[`${p}OtherAmount`]);

  const totalBooking = records.reduce((s, r) => s + booking(r), 0);
  const totalOther = records.reduce((s, r) => s + other(r), 0);

  const th =
    "px-3 py-2.5 text-left font-semibold text-gray-700 border-r border-gray-200 whitespace-nowrap";
  const td =
    "px-3 py-2.5 text-gray-900 border-r border-gray-200 whitespace-nowrap";

  return (
    <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 hidden group-hover:block bg-white border border-gray-300 rounded-lg shadow-2xl w-auto">
      <div
        className={`p-2.5 bg-gradient-to-r ${gradient} text-white text-xs font-semibold rounded-t-lg`}
      >
        {isCustomer ? "Customer" : "Vendor"} Payment Details ({records.length}{" "}
        Records)
      </div>

      <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
        <table className="w-auto text-xs border-collapse table-auto">
          <thead className="bg-gray-100 sticky top-0">
            <tr className="border-b-2 border-gray-300">
              <th className={th}>S.No</th>
              <th className={th}>Booking Amt</th>
              <th className={th}>Other Amt</th>
              <th className={th}>Total</th>
              <th className={th}>Date</th>
              <th className={th}>Transaction ID</th>
              <th className={th}>UC Bank</th>
              <th className={th}>Bank</th>
              <th className={th}>Remarks</th>
              <th className="px-3 py-2.5 text-left font-semibold text-gray-700 whitespace-nowrap">
                Entered By
              </th>
            </tr>
          </thead>

          <tbody>
            {records.map((r, i) => (
              <tr key={i} className="border-b border-gray-200 hover:bg-gray-50">
                <td className={`${td} text-center bg-gray-50 font-medium`}>
                  {i + 1}
                </td>
                <td className={`${td} font-medium`}>
                  {formatCurrency(booking(r))}
                </td>
                <td className={`${td} font-medium`}>
                  {formatCurrency(other(r))}
                </td>
                <td className={`${td} font-bold ${accent}`}>
                  {formatCurrency(booking(r) + other(r))}
                </td>
                <td className={td}>{formatDate(r[`${p}PaymentDate`])}</td>
                <td className={`${td} font-mono`}>
                  {r[`${p}TransactionId`] || "—"}
                </td>
                <td className={td}>{r[`${p}UcBankName`] || "—"}</td>
                <td className={td}>{r[`${p}BankName`] || "—"}</td>
                <td className={`${td} max-w-[250px] truncate`}>
                  {r[`${p}PaymentRemarks`] || "—"}
                </td>
                <td className="px-3 py-2.5 text-gray-900 whitespace-nowrap">
                  {r[`${p}EnteredBy`] || "—"}
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot className="bg-gray-50 sticky bottom-0">
            <tr className="border-t-2 border-gray-300">
              <td className={`${td} font-bold`}>Total</td>
              <td className={`${td} font-bold`}>
                {formatCurrency(totalBooking)}
              </td>
              <td className={`${td} font-bold`}>
                {formatCurrency(totalOther)}
              </td>
              <td className={`${td} font-bold ${accent}`}>
                {formatCurrency(totalBooking + totalOther)}
              </td>
              <td colSpan={6} className="px-3 py-2.5 text-gray-500">
                Total Records: {records.length}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────
export default function DsrTable({
  onEdit,
  onView,
  onDelete,
  onRefund,
  onShare,
  onPrint,
}: {
  onEdit?: (dsr: DsrRecord) => void;
  onView?: (dsr: DsrRecord) => void;
  onDelete?: (id: string) => void;
  onRefund?: (dsr: DsrRecord) => void;
  onShare?: (dsr: DsrRecord) => void;
  onPrint?: (dsr: DsrRecord) => void;
}) {
  const dispatch = useDispatch<AppDispatch>();

  const { dsrList, listLoading, listError, totalCount } = useSelector(
    (state: RootState) => state.dsr,
  );
  const rows: any[] = Array.isArray(dsrList) ? (dsrList as any[]) : [];

  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortField, setSortField] = useState("dsrDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const total = totalCount ?? 0;
  const totalPages = Math.ceil(total / pageSize) || 1;

  const [showEditForm, setShowEditForm] = useState(false);
  const [selectedDsr, setSelectedDsr] = useState<DsrRecord | null>(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewDsr, setViewDsr] = useState<DsrRecord | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  // Outside click pe dropdown band
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-dropdown]")) {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const fetchData = () => {
    dispatch(
      fetchAllDsr({
        page: currentPage,
        limit: pageSize,
        search: searchTerm,
        sortField,
        sortOrder,
      }),
    );
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, pageSize, searchTerm, sortField, sortOrder]);

  const handleSort = (col: Column) => {
    if (!col.sortable) return;
    if (sortField === col.key) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(col.key);
      setSortOrder("asc");
    }
    setCurrentPage(1);
  };

  const handleEditClick = (dsr: DsrRecord) => {
    setSelectedDsr(dsr);
    setShowEditForm(true);
    onEdit?.(dsr);
  };

  const handleBackToList = () => {
    setShowEditForm(false);
    setSelectedDsr(null);
    fetchData();
  };

  // ── Cell renderer ──
  const renderCell = (dsr: any, col: Column) => {
    const customerList = parseList(dsr.customer_amount);
    const vendorList = parseList(dsr.vendor_amount);

    // payment columns pehli entry se aate hain
    let value = dsr[col.key];
    if (value === undefined) {
      if (col.key.startsWith("customer")) value = customerList[0]?.[col.key];
      else if (col.key.startsWith("vendor")) value = vendorList[0]?.[col.key];
    }

    // Actions
    if (col.type === "actions") {
      const rowId = String(dsr.id);
      return (
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={() => {
              setViewDsr(dsr);
              setViewModalOpen(true);
              onView?.(dsr);
            }}
            className="p-1 rounded text-blue-600 hover:bg-blue-100"
            title="View"
          >
            <Eye size={15} />
          </button>
          <button
            onClick={() => handleEditClick(dsr)}
            className="p-1 rounded text-orange-500 hover:bg-orange-100"
            title="Edit"
          >
            <Edit size={15} />
          </button>
          <button
            onClick={() => {
              if (window.confirm("Delete this DSR?")) onDelete?.(rowId);
            }}
            className="p-1 rounded text-red-500 hover:bg-red-100"
            title="Delete"
          >
            <Trash2 size={15} />
          </button>

          <div className="relative" data-dropdown>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setOpenDropdownId(openDropdownId === rowId ? null : rowId);
              }}
              className="p-1 rounded text-gray-500 hover:bg-gray-100"
              title="More options"
            >
              <MoreVertical size={15} />
            </button>

            {openDropdownId === rowId && (
              <div className="absolute right-0 top-full mt-1 w-36 bg-white border border-gray-200 rounded-md shadow-lg z-50">
                <button
                  onClick={() => {
                    onRefund?.(dsr);
                    setOpenDropdownId(null);
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-left hover:bg-gray-50 text-emerald-600 rounded-t-md"
                >
                  <ReceiptText size={14} /> Refund
                </button>
                <hr className="border-gray-100" />
                <button
                  onClick={() => {
                    onShare?.(dsr);
                    setOpenDropdownId(null);
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-left hover:bg-gray-50 text-indigo-600"
                >
                  <Share2 size={14} /> Share
                </button>
                <hr className="border-gray-100" />
                <button
                  onClick={() => {
                    onPrint?.(dsr);
                    setOpenDropdownId(null);
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-left hover:bg-gray-50 text-slate-500 rounded-b-md"
                >
                  <Printer size={14} /> Print
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Quote Total -> customer payments tooltip
    if (col.key === "quoteTotal") {
      return (
        <div className="relative group inline-block w-full">
          <span className="cursor-help font-medium">
            {formatCurrency(value)}
          </span>
          {customerList.length > 0 && (
            <PaymentTooltip records={customerList} type="customer" />
          )}
        </div>
      );
    }

    // Vendor Balance -> vendor payments tooltip
    if (col.key === "vendorBalanceAmount") {
      return (
        <div className="relative group inline-block w-full">
          <span className="cursor-help font-medium">
            {formatCurrency(value)}
          </span>
          {vendorList.length > 0 && (
            <PaymentTooltip records={vendorList} type="vendor" />
          )}
        </div>
      );
    }

    if (col.type === "currency") {
      return <span className="font-medium">{formatCurrency(value)}</span>;
    }

    if (col.type === "date") {
      return <>{formatDate(value)}</>;
    }

    return value !== undefined && value !== null && value !== "" ? (
      <>{String(value)}</>
    ) : (
      <span className="text-gray-400">—</span>
    );
  };

  // ── Edit mode ──
  if (showEditForm && selectedDsr) {
    return (
      <div className="w-full">
        <div className="mb-4">
          <button
            onClick={handleBackToList}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
          >
            <ArrowLeft size={18} />
            Back to DSR List
          </button>
        </div>
        <DsrForm editData={selectedDsr} onEditComplete={handleBackToList} />
      </div>
    );
  }

  // ── Table ──
  return (
    <div className="w-full bg-white rounded-xl shadow-lg overflow-hidden">
      {/* HEADER */}
      <div className="bg-gradient-to-r from-orange-50 to-orange-100 p-4">
        <div className="pl-4 border-l-8 border-orange-500 bg-white px-4 rounded-md shadow-sm">
          <h2 className="text-3xl font-bold py-3 text-orange-600">
            DSR Records
          </h2>
        </div>
      </div>

      {/* TOOLBAR */}
      <div className="p-4 border-b border-gray-200 bg-white">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 w-auto">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              size={18}
            />
            <input
              type="text"
              placeholder="Search by name, company, booking ID, vehicle no..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} rows
                </option>
              ))}
            </select>

            <button
              onClick={fetchData}
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 flex items-center gap-2"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 flex items-center gap-2">
              <Download size={16} />
              Export
            </button>
          </div>
        </div>
      </div>

      {/* ERROR */}
      {listError && (
        <div className="mx-4 mt-3 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm flex items-center gap-2">
          <span className="font-semibold">Error:</span>
          {listError}
          <button
            onClick={fetchData}
            className="ml-auto text-red-500 underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* TABLE */}
      <div
        className="overflow-x-auto"
        style={{ maxHeight: "calc(100vh - 300px)" }}
      >
        <table className="w-auto border-collapse">
          <thead className="sticky top-0 z-20">
            <tr>
              {BANNER_GROUPS.map((g, i) => (
                <th
                  key={`${g.label}-${i}`}
                  colSpan={g.colSpan}
                  style={{ backgroundColor: GROUP_COLORS[g.label].dark }}
                  className="p-3 border-2 border-white"
                >
                  <div className="text-sm font-black uppercase tracking-wide text-white text-center">
                    {g.label}
                  </div>
                </th>
              ))}
            </tr>
            <tr>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  onClick={() => handleSort(col)}
                  style={{ backgroundColor: GROUP_COLORS[col.group].dark }}
                  className={`${col.width ?? ""} px-2 py-3 text-xs font-semibold text-white border border-white whitespace-nowrap text-left ${
                    col.sortable ? "cursor-pointer hover:brightness-95" : ""
                  }`}
                >
                  {col.label}
                  {sortField === col.key && (sortOrder === "asc" ? " ↑" : " ↓")}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {listLoading ? (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  className="text-center py-20 border border-white"
                >
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto" />
                  <p className="text-gray-400 mt-3 text-sm">
                    Loading DSR records...
                  </p>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  className="text-center py-12 border border-white"
                >
                  <Search size={32} className="text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500 text-lg">No DSR records found</p>
                  {searchTerm && (
                    <p className="text-gray-400 text-sm mt-1">
                      Try changing your search
                    </p>
                  )}
                </td>
              </tr>
            ) : (
              rows.map((dsr, idx) => (
                <tr
                  key={dsr.id ?? idx}
                  className="hover:shadow-md transition-all duration-200"
                >
                  {COLUMNS.map((col) => (
                    <td
                      key={col.key}
                      style={{ backgroundColor: GROUP_COLORS[col.group].light }}
                      className={`${col.width ?? ""} px-2 py-2 border border-gray-400 text-xs whitespace-nowrap text-black ${
                        col.type === "actions" ? "text-center" : ""
                      }`}
                    >
                      {renderCell(dsr, col)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* PAGINATION */}
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={total}
        rowsPerPage={pageSize}
        onPageChange={setCurrentPage}
      />

      {/* VIEW MODAL */}
      <ViewDsrModal
        dsr={viewDsr}
        isOpen={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setViewDsr(null);
        }}
      />
    </div>
  );
}
 