"use client";

import { useState } from "react";
import { toast } from "react-toastify";

export type Vehicle = {
  vehicleType: string;
  vehicleNumber: string;
  seats: string;
};

export type OtherEnquiry = {
  id?: number;
  firstName: string;
  lastName: string;
  phone: string;
  callType: string;
  callTypeOther: string;
  purpose: string;
  action: string;
  actionOther: string;
  remarks: string;
  // edit-only: VENDOR
  travelCompanyName?: string;
  address?: string;
  vendorName?: string;
  vendorContactNo?: string;
  vehicles?: Vehicle[];
  // edit-only: JOB
  techStack?: string;
  jobRole?: string;
  // edit-only: COMPANY
  companyName?: string;
  companyAddress?: string;
  companyOtherInfo?: string;
  // edit-only: SERVICES
  clientName?: string;
  taName?: string;
  baName?: string;
  bookingId?: string;
  tripDate?: string;
  itinerary?: string;
  issues?: string;
  status?: "PENDING" | "COMPLETED";
};

export const CALL_TYPE_OPTIONS = [
  { value: "JOB", label: "Job" },
  { value: "COMPANY", label: "Company" },
  { value: "VENDOR", label: "Vendor" },
  { value: "SERVICES", label: "Services" },
  { value: "OTHER", label: "Other" },
];

export const ACTION_OPTIONS = [
  { value: "PRESALES", label: "Presales Team" },
  { value: "HR", label: "HR" },
  { value: "OTHER", label: "Other" },
];

export const API_BASE = "/api/v1/other-enquiry";

export const emptyEnquiry: OtherEnquiry = {
  firstName: "",
  lastName: "",
  phone: "",
  callType: "",
  callTypeOther: "",
  purpose: "",
  action: "",
  actionOther: "",
  remarks: "",
};

const emptyVehicle: Vehicle = { vehicleType: "", vehicleNumber: "", seats: "" };

const inputCls =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";
const labelCls = "mb-1 block text-sm font-semibold text-gray-700";

type FieldProps = {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: "text" | "tel" | "numeric";
  rows?: number; // if set, renders a textarea
  full?: boolean; // span both columns
};

function Field({ label, value, onChange, type = "text", inputMode, rows, full }: FieldProps) {
  return (
    <div className={full ? "md:col-span-2" : ""}>
      <label className={labelCls}>{label}</label>
      {rows ? (
        <textarea
          rows={rows}
          className={inputCls}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type={type}
          inputMode={inputMode}
          className={inputCls}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-lg border border-orange-200 bg-orange-50/40 p-4">
      <h3 className="text-base font-bold text-orange-600">{title}</h3>
      {children}
    </div>
  );
}

type Props = {
  initial?: OtherEnquiry;
  onSaved?: () => void;
  onCancel?: () => void;
};

export default function OtherEnquiryForm({
  initial,
  onSaved,
  onCancel,
}: Props) {
  const isEdit = !!initial?.id;
  const [form, setForm] = useState<OtherEnquiry>(initial ?? emptyEnquiry);
  const [saving, setSaving] = useState(false);

  const vehicles = form.vehicles ?? [];

  const set = (key: keyof OtherEnquiry, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const setVehicle = (i: number, key: keyof Vehicle, value: string) =>
    setForm((p) => ({
      ...p,
      vehicles: (p.vehicles ?? []).map((v, idx) =>
        idx === i ? { ...v, [key]: value } : v,
      ),
    }));

  const addVehicle = () =>
    setForm((p) => ({
      ...p,
      vehicles: [...(p.vehicles ?? []), { ...emptyVehicle }],
    }));

  const removeVehicle = (i: number) =>
    setForm((p) => ({
      ...p,
      vehicles: (p.vehicles ?? []).filter((_, idx) => idx !== i),
    }));

  const validate = (): string | null => {
    if (!form.firstName.trim()) return "First name is required";
    if (!form.phone.trim()) return "Phone number is required";
    if (!form.callType) return "Please select the type of call";
    if (form.callType === "OTHER" && !form.callTypeOther.trim())
      return "Please specify the type of call";
    if (!form.purpose.trim()) return "Purpose of call is required";
    if (!form.action) return "Please select an action";
    if (form.action === "OTHER" && !form.actionOther.trim())
      return "Please specify the action";
    if (
      isEdit &&
      form.callType === "VENDOR" &&
      form.vendorContactNo?.trim() &&
      !/^[0-9+\-\s()]{6,20}$/.test(form.vendorContactNo.trim())
    )
      return "Invalid vendor contact number";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = validate();
    if (error) {
      toast.error(error);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `${API_BASE}/${initial!.id}` : API_BASE, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Failed to save enquiry");

      toast.success(isEdit ? "Enquiry updated" : "Enquiry saved");
      if (!isEdit) setForm(emptyEnquiry);
      onSaved?.();
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-xl border border-orange-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-xl font-bold text-orange-600">
        {isEdit ? "Edit Other Enquiry" : "Other Enquiry"}
      </h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className={labelCls}>First Name *</label>
          <input
            className={inputCls}
            value={form.firstName}
            onChange={(e) => set("firstName", e.target.value)}
          />
        </div>
        <div>
          <label className={labelCls}>Last Name</label>
          <input
            className={inputCls}
            value={form.lastName}
            onChange={(e) => set("lastName", e.target.value)}
          />
        </div>
        <div>
          <label className={labelCls}>Phone Number *</label>
          <input
            className={inputCls}
            inputMode="tel"
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className={labelCls}>Type of Call *</label>
          <select
            className={inputCls}
            value={form.callType}
            onChange={(e) => set("callType", e.target.value)}
          >
            <option value="">Select type of call</option>
            {CALL_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {form.callType === "OTHER" && (
            <input
              className={`${inputCls} mt-2`}
              placeholder="Please specify"
              value={form.callTypeOther}
              onChange={(e) => set("callTypeOther", e.target.value)}
            />
          )}
        </div>

        <div>
          <label className={labelCls}>Action *</label>
          <select
            className={inputCls}
            value={form.action}
            onChange={(e) => set("action", e.target.value)}
          >
            <option value="">Select action</option>
            {ACTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {form.action === "OTHER" && (
            <input
              className={`${inputCls} mt-2`}
              placeholder="Please specify"
              value={form.actionOther}
              onChange={(e) => set("actionOther", e.target.value)}
            />
          )}
        </div>
      </div>

      <div>
        <label className={labelCls}>Purpose of Call *</label>
        <textarea
          rows={3}
          className={inputCls}
          value={form.purpose}
          onChange={(e) => set("purpose", e.target.value)}
        />
      </div>

      <div>
        <label className={labelCls}>Remarks</label>
        <textarea
          rows={3}
          className={inputCls}
          value={form.remarks}
          onChange={(e) => set("remarks", e.target.value)}
        />
      </div>

      {/* ---------- Edit-only, depends on Type of Call ---------- */}

      {isEdit && form.callType === "VENDOR" && (
        <Section title="Vendor / Travel Details">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Travel Company Name"
              value={form.travelCompanyName}
              onChange={(v) => set("travelCompanyName", v)}
            />
            <Field
              label="Vendor Name"
              value={form.vendorName}
              onChange={(v) => set("vendorName", v)}
            />
            <Field
              label="Contact No"
              inputMode="tel"
              value={form.vendorContactNo}
              onChange={(v) => set("vendorContactNo", v)}
            />
            <Field
              label="Address"
              rows={2}
              value={form.address}
              onChange={(v) => set("address", v)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className={labelCls}>Vehicle Details</label>
              <button
                type="button"
                onClick={addVehicle}
                className="rounded-lg border border-orange-300 px-3 py-1 text-xs font-semibold text-orange-600 hover:bg-orange-100"
              >
                + Add vehicle
              </button>
            </div>

            {vehicles.length === 0 && (
              <p className="text-xs text-gray-500">No vehicles added.</p>
            )}

            {vehicles.map((v, i) => (
              <div
                key={i}
                className="grid grid-cols-1 gap-2 md:grid-cols-[2fr_2fr_1fr_auto]"
              >
                <input
                  className={inputCls}
                  placeholder="Vehicle type / model"
                  value={v.vehicleType}
                  onChange={(e) => setVehicle(i, "vehicleType", e.target.value)}
                />
                <input
                  className={inputCls}
                  placeholder="Vehicle number"
                  value={v.vehicleNumber}
                  onChange={(e) => setVehicle(i, "vehicleNumber", e.target.value)}
                />
                <input
                  className={inputCls}
                  placeholder="Seats"
                  inputMode="numeric"
                  value={v.seats}
                  onChange={(e) => setVehicle(i, "seats", e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => removeVehicle(i)}
                  className="rounded-lg border border-red-200 px-3 text-sm text-red-600 hover:bg-red-50"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </Section>
      )}

      {isEdit && form.callType === "SERVICES" && (
        <Section title="Service Details">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Client Name"
              value={form.clientName}
              onChange={(v) => set("clientName", v)}
            />
            <Field
              label="TA Name"
              value={form.taName}
              onChange={(v) => set("taName", v)}
            />
            <Field
              label="BA Name"
              value={form.baName}
              onChange={(v) => set("baName", v)}
            />
            <Field
              label="Booking ID"
              value={form.bookingId}
              onChange={(v) => set("bookingId", v)}
            />
            <Field
              label="Trip Date"
              type="date"
              value={form.tripDate}
              onChange={(v) => set("tripDate", v)}
            />
            <Field
              label="Itinerary"
              rows={3}
              full
              value={form.itinerary}
              onChange={(v) => set("itinerary", v)}
            />
            <Field
              label="Issues"
              rows={3}
              full
              value={form.issues}
              onChange={(v) => set("issues", v)}
            />
          </div>
        </Section>
      )}

      {isEdit && form.callType === "JOB" && (
        <Section title="Job Details">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Tech Stack"
              value={form.techStack}
              onChange={(v) => set("techStack", v)}
            />
            <Field
              label="Job Role"
              value={form.jobRole}
              onChange={(v) => set("jobRole", v)}
            />
          </div>
        </Section>
      )}

      {isEdit && form.callType === "COMPANY" && (
        <Section title="Company Details">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Company Name"
              value={form.companyName}
              onChange={(v) => set("companyName", v)}
            />
            <Field
              label="Company Address"
              rows={2}
              value={form.companyAddress}
              onChange={(v) => set("companyAddress", v)}
            />
            <Field
              label="Other Info"
              rows={3}
              full
              value={form.companyOtherInfo}
              onChange={(v) => set("companyOtherInfo", v)}
            />
          </div>
        </Section>
      )}

      <div className="flex justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-gradient-to-r from-orange-600 to-amber-600 px-6 py-2 text-sm font-bold text-white shadow-md hover:from-orange-700 hover:to-amber-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : isEdit ? "Update" : "Submit"}
        </button>
      </div>
    </form>
  );
}