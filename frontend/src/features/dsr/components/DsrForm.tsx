"use client";

import React, { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Loader2,
  CheckCircle,
  XCircle,
  Edit3,
  FileSpreadsheet,
} from "lucide-react";
import type { LeadRecord } from "@/types/types";
import { AppDispatch, RootState } from "@/store/store";
import {
  createDsr,
  updateDsr,
  resetCreateState,
  resetUpdateState,
  clearCurrentDsr,
} from "../dsrSlice";

import { DsrFormProvider, FieldChangeHandler } from "./dsr-form/DsrFormContext";
import {
  CustomerAmountReceivedRow,
  VendorAmountReceivedRow,
  DsrFormData,
  initialFormData,
  emptyCustomerRow,
  emptyVendorRow,
  MAX_ROWS,
} from "./dsr-form/types";
import {
  parseJsonArray,
  mapEditDataToForm,
  normalizeCustomerRow,
  normalizeVendorRow,
  buildDsrPayload,
} from "./dsr-form/utils";
import {
  CustomerInfoSection,
  TripInfoSection,
  PickupDetailsSection,
  VehicleDetailsSection,
  CustomerQuoteSection,
  CustomerPaymentSection,
  VendorFinancialSection,
  VendorPaymentSection,
  TaMarginSection,
  UcMarginSection,
  RemarksSection,
  AccountRemarksSection,
  FeedbackSection,
} from "./dsr-form/sections";

interface DsrFormProps {
  leadData?: LeadRecord | null;
  editData?: any | null;
  onEditComplete?: () => void;
}

export default function DsrForm({
  leadData,
  editData,
  onEditComplete,
}: DsrFormProps) {
  const dispatch = useDispatch<AppDispatch>();
  const {
    createLoading,
    updateLoading,
    createSuccess,
    updateSuccess,
    createError,
    updateError,
  } = useSelector((state: RootState) => state.dsr);

  const [formData, setFormData] = useState<DsrFormData>(initialFormData);
  const [amountRows, setAmountRows] = useState<CustomerAmountReceivedRow[]>([
    emptyCustomerRow(),
  ]);
  const [vendorAmountRows, setVendorAmountRows] = useState<
    VendorAmountReceivedRow[]
  >([emptyVendorRow()]);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const isEditMode = Boolean(formData.id);
  const isLoading = createLoading || updateLoading;

  // ─── Edit mode pre-fill ───────────────────────────────────────────────────
  useEffect(() => {
    if (!editData) return;

    const customerRows = parseJsonArray(
      editData.customer_amount || editData.amountReceivedRows,
      [],
    ).map(normalizeCustomerRow);
    const vendorRows = parseJsonArray(
      editData.vendor_amount || editData.vendorAmountReceivedRows,
      [],
    ).map(normalizeVendorRow);

    setFormData(mapEditDataToForm(editData));
    setAmountRows(
      customerRows.length > 0 ? customerRows : [emptyCustomerRow()],
    );
    setVendorAmountRows(
      vendorRows.length > 0 ? vendorRows : [emptyVendorRow()],
    );
  }, [editData]);

  // ─── leadData se IDs + naam pre-fill ──────────────────────────────────────
  useEffect(() => {
    if (leadData && !editData) {
      const l = leadData as any;
      setFormData((prev) => ({
        ...prev,
        leadId: l.id || l.leadId || l.lead_id || "",
        customerId: l.customerId || l.customer_id || "",
        advisorId: l.advisorId || l.advisor_id || "",
        fullName: l.fullName || l.full_name || "",
      }));
    }
  }, [leadData, editData]);

  useEffect(() => {
    if (createSuccess || updateSuccess) {
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        dispatch(resetCreateState());
        dispatch(resetUpdateState());
        if (updateSuccess && onEditComplete) onEditComplete();
      }, 3000);
      if (!updateSuccess) handleReset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createSuccess, updateSuccess, dispatch, onEditComplete]);

  useEffect(() => {
    const err = createError || updateError;
    if (err) {
      setErrorMessage(err);
      setShowError(true);
      setTimeout(() => {
        setShowError(false);
        dispatch(resetCreateState());
        dispatch(resetUpdateState());
      }, 5000);
    }
  }, [createError, updateError, dispatch]);

  // ─── Handlers ─────────────────────────────────────────────────────────────
  const handleFieldChange: FieldChangeHandler = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleCustomerRowChange = (
    index: number,
    field: keyof CustomerAmountReceivedRow,
    value: string,
  ) =>
    setAmountRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)),
    );

  const handleAddCustomerRow = () =>
    setAmountRows((prev) =>
      prev.length < MAX_ROWS ? [...prev, emptyCustomerRow()] : prev,
    );

  const handleRemoveCustomerRow = (index: number) =>
    setAmountRows((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : prev,
    );

  const handleVendorRowChange = (
    index: number,
    field: keyof VendorAmountReceivedRow,
    value: string,
  ) =>
    setVendorAmountRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)),
    );

  const handleAddVendorRow = () =>
    setVendorAmountRows((prev) =>
      prev.length < MAX_ROWS ? [...prev, emptyVendorRow()] : prev,
    );

  const handleRemoveVendorRow = (index: number) =>
    setVendorAmountRows((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : prev,
    );

  const handleReset = () => {
    setFormData(initialFormData);
    setAmountRows([emptyCustomerRow()]);
    setVendorAmountRows([emptyVendorRow()]);
    dispatch(clearCurrentDsr());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.fullName) return alert("Please fill Customer Name");
    if (!formData.leadId) return alert("Lead ID is required");
    if (!formData.customerId) return alert("Customer ID is required");
    if (!formData.dsrDate) return alert("DSR Date is required");

    const payload = buildDsrPayload(formData, amountRows, vendorAmountRows);
    console.log("DSR payload:", payload);
    try {
      if (formData.id) {
        await dispatch(updateDsr({ id: formData.id, data: payload })).unwrap();
      } else {
        await dispatch(createDsr(payload)).unwrap();
      }
    } catch (err) {
      console.error("Submit error:", err);
    }
  };

  // ─── Sections: yahi order screen par dikhega, numbers apne-aap lagenge ────
  // `sub: true` wale section ko pichle section ka letter milta hai (5 -> 5 A)
  const sections: {
    id: string;
    sub?: boolean;
    render: (number: string) => React.ReactNode;
  }[] = [
    { id: "customer", render: (n) => <CustomerInfoSection number={n} /> },
    { id: "trip", render: (n) => <TripInfoSection number={n} /> },
    { id: "pickup", render: (n) => <PickupDetailsSection number={n} /> },
    { id: "vehicle", render: (n) => <VehicleDetailsSection number={n} /> },
    { id: "quote", render: (n) => <CustomerQuoteSection number={n} /> },
    {
      id: "customerPayment",
      sub: true,
      render: (n) => (
        <CustomerPaymentSection
          number={n}
          rows={amountRows}
          disabled={isLoading}
          onAdd={handleAddCustomerRow}
          onRemove={handleRemoveCustomerRow}
          onChange={handleCustomerRowChange}
        />
      ),
    },
    {
      id: "vendorFinancial",
      render: (n) => <VendorFinancialSection number={n} />,
    },
    {
      id: "vendorPayment",
      sub: true,
      render: (n) => (
        <VendorPaymentSection
          number={n}
          rows={vendorAmountRows}
          disabled={isLoading}
          onAdd={handleAddVendorRow}
          onRemove={handleRemoveVendorRow}
          onChange={handleVendorRowChange}
        />
      ),
    },
    { id: "ta", render: (n) => <TaMarginSection number={n} /> },
    { id: "uc", render: (n) => <UcMarginSection number={n} /> },
    { id: "remarks", render: (n) => <RemarksSection number={n} /> },
    {
      id: "accountRemarks",
      render: (n) => <AccountRemarksSection number={n} />,
    },
    { id: "feedback", render: (n) => <FeedbackSection number={n} /> },
  ];

  let mainCount = 0;
  const sectionList = sections.map((s) => {
    if (!s.sub) mainCount += 1;
    return { ...s, number: s.sub ? `${mainCount} A` : String(mainCount) };
  });

  return (
    <div className="w-full bg-white rounded-xl shadow-lg overflow-hidden relative">
      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 flex flex-col items-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
            <p className="text-gray-700 font-medium">
              {updateLoading ? "Updating DSR..." : "Saving DSR..."}
            </p>
          </div>
        </div>
      )}

      {/* Success Toast */}
      {showSuccess && (
        <div className="fixed top-4 right-4 z-50">
          <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-lg shadow-lg flex items-center gap-3">
            <CheckCircle className="h-5 w-5 text-green-500" />
            <div>
              <p className="font-medium text-green-800">Success!</p>
              <p className="text-sm text-green-700">
                DSR {updateSuccess ? "updated" : "saved"} successfully
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {showError && (
        <div className="fixed top-4 right-4 z-50">
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-lg shadow-lg flex items-center gap-3">
            <XCircle className="h-5 w-5 text-red-500" />
            <div>
              <p className="font-medium text-red-800">Error!</p>
              <p className="text-sm text-red-700">{errorMessage}</p>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="sticky top-0 z-30 bg-orange-100 p-3 rounded-md">
        <div className="flex justify-between items-center">
          <div className="pl-4 border-l-8 border-orange-500 bg-white px-3 rounded-md shadow-md flex items-center gap-3">
            <h2 className="text-4xl font-bold text-left py-4 text-orange-600"></h2>
            {isEditMode && (
              <span className="flex items-center gap-1.5 bg-blue-100 text-blue-700 border border-blue-300 px-3 py-1 rounded-full text-sm font-semibold">
                <Edit3 size={14} />
                Edit Mode
              </span>
            )}
          </div>
          {formData.fullName && (
            <div className="bg-white border border-orange-300 rounded-lg px-4 py-2 shadow-sm">
              <p className="text-sm text-gray-500 font-medium">Customer</p>
              <p className="text-lg font-bold text-orange-700">
                {formData.fullName}
              </p>
            </div>
          )}
        </div>
      </div>

      <DsrFormProvider
        value={{ formData, onChange: handleFieldChange, disabled: isLoading }}
      >
        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-8">
            {sectionList.map((s) => (
              <React.Fragment key={s.id}>{s.render(s.number)}</React.Fragment>
            ))}
          </div>

          {/* Footer Buttons */}
          <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-200">
            {isEditMode && onEditComplete && (
              <button
                type="button"
                onClick={() => {
                  handleReset();
                  onEditComplete();
                }}
                disabled={isLoading}
                className="px-5 py-2 text-blue-700 bg-blue-50 border border-blue-300 rounded-lg hover:bg-blue-100 transition-colors font-medium"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              disabled={isLoading}
              className="px-5 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors font-medium"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  {updateLoading ? "Updating..." : "Saving..."}
                </>
              ) : isEditMode ? (
                <>
                  <Edit3 size={18} />
                  Update DSR Form
                </>
              ) : (
                <>
                  <FileSpreadsheet size={18} />
                  Submit DSR Form
                </>
              )}
            </button>
          </div>
        </form>
      </DsrFormProvider>
    </div>
  );
}
