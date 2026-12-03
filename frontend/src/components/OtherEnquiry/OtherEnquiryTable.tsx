"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, Pencil, X } from "lucide-react";
import { toast } from "react-toastify";
import OtherEnquiryForm, {
  ACTION_OPTIONS,
  API_BASE,
  CALL_TYPE_OPTIONS,
  OtherEnquiry,
  Vehicle,
} from "./OtherEnquiryForm";

type Row = OtherEnquiry & {
  id: number;
  fullName: string;
  createdAt: string;
  status: "PENDING" | "COMPLETED";
  completedAt?: string | null;
};

const labelOf = (opts: { value: string; label: string }[], v: string) =>
  opts.find((o) => o.value === v)?.label ?? v;

const callTypeText = (r: Row) =>
  r.callType === "OTHER"
    ? `Other (${r.callTypeOther || "-"})`
    : labelOf(CALL_TYPE_OPTIONS, r.callType);

const actionText = (r: Row) =>
  r.action === "OTHER"
    ? `Other (${r.actionOther || "-"})`
    : labelOf(ACTION_OPTIONS, r.action);

const fmt = (d?: string | null) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "-";

const vehiclesText = (list?: Vehicle[]) =>
  list && list.length
    ? list
        .map((v) =>
          [v.vehicleType, v.vehicleNumber, v.seats && `${v.seats} seats`]
            .filter(Boolean)
            .join(" · "),
        )
        .join("\n")
    : "-";

const selectCls =
  "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none";

const HEADERS = [
  "Date",
  "Name",
  "Phone",
  "Type of Call",
  "Purpose",
  "Action",
  "Remarks",
  "Status",
  "Actions",
];

export default function OtherEnquiryTable() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [callType, setCallType] = useState("");
  const [action, setAction] = useState("");
  const [status, setStatus] = useState("");
  const [viewRow, setViewRow] = useState<Row | null>(null);
  const [editRow, setEditRow] = useState<Row | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page) });
      if (search.trim()) qs.set("search", search.trim());
      if (callType) qs.set("callType", callType);
      if (action) qs.set("action", action);
      if (status) qs.set("status", status);

      const res = await fetch(`${API_BASE}?${qs}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || "Failed to load");

      setRows(json.data.enquiries);
      setTotal(json.data.total);
      setTotalPages(json.data.totalPages || 1);
    } catch (err: any) {
      toast.error(err.message || "Failed to load enquiries");
    } finally {
      setLoading(false);
    }
  }, [page, search, callType, action, status]);

  // debounce so typing in search doesn't fire a request per keystroke
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const markComplete = async (r: Row) => {
    if (!window.confirm(`Mark enquiry from ${r.fullName} as complete?`)) return;
    setCompletingId(r.id);
    try {
      const res = await fetch(`${API_BASE}/${r.id}/complete`, {
        method: "PATCH",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Failed to update");
      toast.success("Marked as complete");
      load();
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-orange-600">
          Other Enquiries <span className="text-sm text-gray-500">({total})</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <input
            className={selectCls}
            placeholder="Search name / phone / purpose"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
          <select
            className={selectCls}
            value={callType}
            onChange={(e) => {
              setPage(1);
              setCallType(e.target.value);
            }}
          >
            <option value="">All call types</option>
            {CALL_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
          >
            <option value="">All actions</option>
            {ACTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All status</option>
            <option value="PENDING">Pending</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-300">
        <table className="min-w-full text-sm">
          <thead className="bg-orange-100 text-left uppercase tracking-wider text-gray-900">
            <tr>
              {HEADERS.map((h) => (
                <th key={h} className="px-4 py-3 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {loading ? (
              <tr>
                <td
                  colSpan={HEADERS.length}
                  className="px-4 py-8 text-center text-gray-500"
                >
                  Loading...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={HEADERS.length}
                  className="px-4 py-8 text-center text-gray-500"
                >
                  No enquiries found
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-orange-50">
                  <td className="whitespace-nowrap px-4 py-3">{fmt(r.createdAt)}</td>
                  <td className="px-4 py-3 font-medium">{r.fullName}</td>
                  <td className="whitespace-nowrap px-4 py-3">{r.phone}</td>
                  <td className="px-4 py-3">{callTypeText(r)}</td>
                  <td className="max-w-[220px] truncate px-4 py-3" title={r.purpose}>
                    {r.purpose}
                  </td>
                  <td className="px-4 py-3">{actionText(r)}</td>
                  <td className="max-w-[200px] truncate px-4 py-3" title={r.remarks}>
                    {r.remarks || "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        r.status === "COMPLETED"
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      {r.status === "COMPLETED" ? "Completed" : "Pending"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex gap-3">
                      <button
                        onClick={() => setViewRow(r)}
                        className="flex items-center text-blue-600 hover:text-blue-900"
                      >
                        <Eye size={16} className="mr-1" /> View
                      </button>
                      <button
                        onClick={() => setEditRow(r)}
                        className="flex items-center text-green-600 hover:text-green-900"
                      >
                        <Pencil size={16} className="mr-1" /> Edit
                      </button>
                      {r.status !== "COMPLETED" && (
                        <button
                          onClick={() => markComplete(r)}
                          disabled={completingId === r.id}
                          className="flex items-center text-emerald-600 hover:text-emerald-900 disabled:opacity-50"
                        >
                          <CheckCircle2 size={16} className="mr-1" />
                          {completingId === r.id ? "Saving..." : "Complete"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-3 text-sm">
        <button
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
          className="rounded border px-3 py-1 disabled:opacity-40"
        >
          Prev
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
          className="rounded border px-3 py-1 disabled:opacity-40"
        >
          Next
        </button>
      </div>

      {viewRow && (
        <Modal onClose={() => setViewRow(null)} title="Enquiry Details">
          <dl className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
            <Item label="Name" value={viewRow.fullName} />
            <Item label="Phone" value={viewRow.phone} />
            <Item label="Type of Call" value={callTypeText(viewRow)} />
            <Item label="Action" value={actionText(viewRow)} />
            <Item label="Date" value={fmt(viewRow.createdAt)} />
            <Item
              label="Status"
              value={
                viewRow.status === "COMPLETED"
                  ? `Completed (${fmt(viewRow.completedAt)})`
                  : "Pending"
              }
            />
            <div className="md:col-span-2">
              <Item label="Purpose of Call" value={viewRow.purpose} />
            </div>
            <div className="md:col-span-2">
              <Item label="Remarks" value={viewRow.remarks || "-"} />
            </div>

            {viewRow.callType === "VENDOR" && (
              <>
                <Item label="Travel Company" value={viewRow.travelCompanyName || "-"} />
                <Item label="Vendor Name" value={viewRow.vendorName || "-"} />
                <Item label="Vendor Contact No" value={viewRow.vendorContactNo || "-"} />
                <div className="md:col-span-2">
                  <Item label="Address" value={viewRow.address || "-"} />
                </div>
                <div className="md:col-span-2">
                  <Item label="Vehicles" value={vehiclesText(viewRow.vehicles)} />
                </div>
              </>
            )}

            {viewRow.callType === "SERVICES" && (
              <>
                <Item label="Client Name" value={viewRow.clientName || "-"} />
                <Item label="TA Name" value={viewRow.taName || "-"} />
                <Item label="BA Name" value={viewRow.baName || "-"} />
                <Item label="Booking ID" value={viewRow.bookingId || "-"} />
                <Item label="Trip Date" value={viewRow.tripDate || "-"} />
                <div className="md:col-span-2">
                  <Item label="Itinerary" value={viewRow.itinerary || "-"} />
                </div>
                <div className="md:col-span-2">
                  <Item label="Issues" value={viewRow.issues || "-"} />
                </div>
              </>
            )}

            {viewRow.callType === "JOB" && (
              <>
                <Item label="Tech Stack" value={viewRow.techStack || "-"} />
                <Item label="Job Role" value={viewRow.jobRole || "-"} />
              </>
            )}

            {viewRow.callType === "COMPANY" && (
              <>
                <Item label="Company Name" value={viewRow.companyName || "-"} />
                <Item label="Company Address" value={viewRow.companyAddress || "-"} />
                <div className="md:col-span-2">
                  <Item label="Other Info" value={viewRow.companyOtherInfo || "-"} />
                </div>
              </>
            )}
          </dl>
        </Modal>
      )}

      {editRow && (
        <Modal onClose={() => setEditRow(null)} title="">
          <OtherEnquiryForm
            initial={{
              ...editRow,
              lastName: editRow.lastName ?? "",
              callTypeOther: editRow.callTypeOther ?? "",
              actionOther: editRow.actionOther ?? "",
              remarks: editRow.remarks ?? "",
              travelCompanyName: editRow.travelCompanyName ?? "",
              address: editRow.address ?? "",
              vendorName: editRow.vendorName ?? "",
              vendorContactNo: editRow.vendorContactNo ?? "",
              vehicles: editRow.vehicles ?? [],
              techStack: editRow.techStack ?? "",
              jobRole: editRow.jobRole ?? "",
              companyName: editRow.companyName ?? "",
              companyAddress: editRow.companyAddress ?? "",
              companyOtherInfo: editRow.companyOtherInfo ?? "",
              clientName: editRow.clientName ?? "",
              taName: editRow.taName ?? "",
              baName: editRow.baName ?? "",
              bookingId: editRow.bookingId ?? "",
              tripDate: editRow.tripDate ?? "",
              itinerary: editRow.itinerary ?? "",
              issues: editRow.issues ?? "",
            }}
            onCancel={() => setEditRow(null)}
            onSaved={() => {
              setEditRow(null);
              load();
            }}
          />
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-4 shadow-xl">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-lg font-bold text-orange-600">{title}</h3>
          <button onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase text-gray-500">{label}</dt>
      <dd className="whitespace-pre-wrap text-gray-900">{value}</dd>
    </div>
  );
}