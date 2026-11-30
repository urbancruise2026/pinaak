"use client";

import { useState } from "react";
import { toast } from "react-toastify";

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

const inputCls =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";
const labelCls = "mb-1 block text-sm font-semibold text-gray-700";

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

  const set = (key: keyof OtherEnquiry, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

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