import {
  CustomerAmountReceivedRow,
  VendorAmountReceivedRow,
  DsrFormData,
  initialFormData,
} from "./types";

// Pehli key jiski value mile wahi leta hai (naya naam, purana naam, snake_case)
const pick = (d: any, keys: string[]): string => {
  for (const k of keys) if (d?.[k] !== undefined && d[k] !== null && d[k] !== "") return String(d[k]);
  return "";
};

export const parseJsonArray = (data: any, defaultValue: any[]): any[] => {
  if (Array.isArray(data)) return data;
  if (typeof data === "string" && data) {
    try {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : defaultValue;
    } catch (e) {
      console.error("Failed to parse JSON:", e);
      return defaultValue;
    }
  }
  return defaultValue;
};

// Purane aur naye key names dono se rows normalize hote hain
export const normalizeCustomerRow = (r: any): CustomerAmountReceivedRow => ({
  customerPaymentDate: pick(r, ["customerPaymentDate", "customerAmountReceivedDate", "customer_payment_date", "customer_amount_received_date"]),
  customerUcBankName: pick(r, ["customerUcBankName", "cusomerUcBankName", "customer_uc_bank_name", "cusomer_uc_bank_name"]),
  customerBankName: pick(r, ["customerBankName", "customer_bank_name"]),
  customerTransactionId: pick(r, ["customerTransactionId", "customer_transaction_id"]),
  customerBookingAmount: pick(r, ["customerBookingAmount", "customerAmount_received", "customer_booking_amount", "customer_amount_received"]),
  customerOtherAmount: pick(r, ["customerOtherAmount", "customerAtherAmount", "customer_other_amount", "customer_ather_amount"]),
  customerPaymentRemarks: pick(r, ["customerPaymentRemarks", "customerRemarksAmountReceived", "customer_payment_remarks", "customer_remarks_amount_received"]),
  customerEnteredBy: pick(r, ["customerEnteredBy", "customer_entered_by"]),
});

export const normalizeVendorRow = (r: any): VendorAmountReceivedRow => ({
  vendorPaymentDate: pick(r, ["vendorPaymentDate", "vendorAmountReceivedDate", "vendor_payment_date", "vendor_amount_received_date"]),
  vendorUcBankName: pick(r, ["vendorUcBankName", "vendor_uc_bank_name"]),
  vendorBankName: pick(r, ["vendorBankName", "vendorCustomerBankName", "vendor_bank_name", "vendor_customer_bank_name"]),
  vendorTransactionId: pick(r, ["vendorTransactionId", "vendor_transaction_id"]),
  vendorBookingAmount: pick(r, ["vendorBookingAmount", "vendor_booking_amount"]),
  vendorOtherAmount: pick(r, ["vendorOtherAmount", "vendor_other_amount"]),
  vendorPaymentRemarks: pick(r, ["vendorPaymentRemarks", "vendorRemarksAmountReceived", "vendor_payment_remarks", "vendor_remarks_amount_received"]),
  vendorEnteredBy: pick(r, ["vendorEnteredBy", "vendor_entered_by"]),
});

export const mapEditDataToForm = (d: any): DsrFormData => ({
  ...initialFormData,
  id: pick(d, ["id"]),
  leadId: pick(d, ["leadId", "lead_id"]),
  customerId: pick(d, ["customerId", "customer_id"]),
  advisorId: pick(d, ["advisorId", "advisor_id"]),
  dsrDate: pick(d, ["dsrDate", "dsr_date"]) || initialFormData.dsrDate,
  fullName: pick(d, ["fullName", "full_name"]),
  companyName: pick(d, ["companyName", "company_name"]),
  bookingId: pick(d, ["bookingId", "booking_id"]),
  tripStartDate: pick(d, ["tripStartDate", "startDate", "trip_start_date", "start_date"]),
  tripEndDate: pick(d, ["tripEndDate", "endDate", "trip_end_date", "end_date"]),
  tripDays: pick(d, ["tripDays", "days", "trip_days"]),
  pickupPoint: pick(d, ["pickupPoint", "pickup_point"]),
  itineraryPoint: pick(d, ["itineraryPoint", "itinerary_point"]),
  dropPoint: pick(d, ["dropPoint", "drop_point"]),
  pickupPax: pick(d, ["pickupPax", "pax", "pickup_pax"]),
  dsrVehicles: pick(d, ["dsrVehicles", "dsr_vehicles"]),
  dsrCategory: pick(d, ["dsrCategory", "dsr_category"]),
  vehNo: pick(d, ["vehNo", "veh_no"]),
  vehicleDriver: pick(d, ["vehicleDriver", "driver", "vehicle_driver"]),
  vehicleVendorName: pick(d, ["vehicleVendorName", "vendorName", "vehicle_vendor_name", "vendor_name"]),
  quoteOccasion: pick(d, ["quoteOccasion", "occasion", "quote_occasion"]),
  quoteCustomerRate: pick(d, ["quoteCustomerRate", "customerRate", "quote_customer_rate", "customer_rate"]),
  quoteCustomerToll: pick(d, ["quoteCustomerToll", "customerToll", "quote_customer_toll", "customer_toll"]),
  quoteParkTax: pick(d, ["quoteParkTax", "parkTax", "quote_park_tax", "park_tax"]),
  quoteGstAmt: pick(d, ["quoteGstAmt", "gstAmt", "quote_gst_amt", "gst_amt"]),
  quoteTotal: pick(d, ["quoteTotal", "total", "quote_total"]),
  quoteTds: pick(d, ["quoteTds", "tds", "quote_tds"]),
  quoteRemainingAmount: pick(d, ["quoteRemainingAmount", "remainingAmount", "quote_remaining_amount", "remaining_amount"]),
  vendorRate: pick(d, ["vendorRate", "vendor_rate"]),
  vendorGstAmt: pick(d, ["vendorGstAmt", "vendor_gst_amt"]),
  vendorToll: pick(d, ["vendorToll", "vendor_toll"]),
  vendorParkTax: pick(d, ["vendorParkTax", "vendor_park_tax"]),
  customerToVendor: pick(d, ["customerToVendor", "customer_to_vendor"]),
  vendorOutstanding: pick(d, ["vendorOutstanding", "outstanding", "vendor_outstanding"]),
  vendorPaymentAmount: pick(d, ["vendorPaymentAmount", "vendor_payment_amount"]),
  vendorBalanceAmount: pick(d, ["vendorBalanceAmount", "vendor_balance_amount"]),
  taPaymentStatus: pick(d, ["taPaymentStatus", "paymentStatus", "ta_payment_status", "payment_status"]),
  taRate: pick(d, ["taRate", "rate", "ta_rate"]),
  taPay: pick(d, ["taPay", "pay", "ta_pay"]),
  taBalanceAmount: pick(d, ["taBalanceAmount", "balanceAmount", "ta_balance_amount", "balance_amount"]),
  ucPaymentStatus: pick(d, ["ucPaymentStatus", "uc_payment_status"]),
  ucFinalBalance: pick(d, ["ucFinalBalance", "finalBalance", "uc_final_balance", "final_balance"]),
  ucBeforeAmount: pick(d, ["ucBeforeAmount", "before", "uc_before_amount"]),
  ucFinalAmount: pick(d, ["ucFinalAmount", "final", "uc_final_amount"]),
  ucGst: pick(d, ["ucGst", "gst", "uc_gst"]),
  remarksTS: pick(d, ["remarksTS", "remarks_t_s"]),
  remarksMIS: pick(d, ["remarksMIS", "remarks_m_i_s"]),
  remarksByAccounts: pick(d, ["remarksByAccounts", "remarksbyAccounts", "remarks_by_accounts", "remarksby_accounts"]),
  refundCancelShare: pick(d, ["refundCancelShare", "refund_cancel_share"]),
  feedbackByOfcs: pick(d, ["feedbackByOfcs", "feedback_by_ofcs"]),
  feedbackByCustomer: pick(d, ["feedbackByCustomer", "feedback_by_customer"]),
  googleRating: pick(d, ["googleRating", "google_rating"]),
  mobileAppRating: pick(d, ["mobileAppRating", "mobile_app_rating"]),
});

export const filterNonEmptyRows = <T extends Record<string, string>>(
  rows: T[],
): T[] => rows.filter((row) => Object.values(row).some(Boolean));

// Backend ko jaane wala poora payload - har field yahan explicitly likha hai.
// Backend ke key names alag hon to sirf yahin badalna hai.
export const buildDsrPayload = (
  f: DsrFormData,
  customerRows: CustomerAmountReceivedRow[],
  vendorRows: VendorAmountReceivedRow[],
) => ({
  id: f.id,
  leadId: f.leadId,
  customerId: f.customerId,
  advisorId: f.advisorId,
  dsrDate: f.dsrDate,
  fullName: f.fullName,
  companyName: f.companyName,
  bookingId: f.bookingId,
  tripStartDate: f.tripStartDate,
  tripEndDate: f.tripEndDate,
  tripDays: f.tripDays,
  pickupPoint: f.pickupPoint,
  itineraryPoint: f.itineraryPoint,
  dropPoint: f.dropPoint,
  pickupPax: f.pickupPax,
  dsrVehicles: f.dsrVehicles,
  dsrCategory: f.dsrCategory,
  vehNo: f.vehNo,
  vehicleDriver: f.vehicleDriver,
  vehicleVendorName: f.vehicleVendorName,
  quoteOccasion: f.quoteOccasion,
  quoteCustomerRate: f.quoteCustomerRate,
  quoteCustomerToll: f.quoteCustomerToll,
  quoteParkTax: f.quoteParkTax,
  quoteGstAmt: f.quoteGstAmt,
  quoteTotal: f.quoteTotal,
  quoteTds: f.quoteTds,
  quoteRemainingAmount: f.quoteRemainingAmount,
  vendorRate: f.vendorRate,
  vendorGstAmt: f.vendorGstAmt,
  vendorToll: f.vendorToll,
  vendorParkTax: f.vendorParkTax,
  customerToVendor: f.customerToVendor,
  vendorOutstanding: f.vendorOutstanding,
  vendorPaymentAmount: f.vendorPaymentAmount,
  vendorBalanceAmount: f.vendorBalanceAmount,
  taPaymentStatus: f.taPaymentStatus,
  taRate: f.taRate,
  taPay: f.taPay,
  taBalanceAmount: f.taBalanceAmount,
  ucPaymentStatus: f.ucPaymentStatus,
  ucFinalBalance: f.ucFinalBalance,
  ucBeforeAmount: f.ucBeforeAmount,
  ucFinalAmount: f.ucFinalAmount,
  ucGst: f.ucGst,
  remarksTS: f.remarksTS,
  remarksMIS: f.remarksMIS,
  remarksByAccounts: f.remarksByAccounts,
  refundCancelShare: f.refundCancelShare,
  feedbackByOfcs: f.feedbackByOfcs,
  feedbackByCustomer: f.feedbackByCustomer,
  googleRating: f.googleRating,
  mobileAppRating: f.mobileAppRating,
  customer_amount: JSON.stringify(filterNonEmptyRows(customerRows)),
  vendor_amount: JSON.stringify(filterNonEmptyRows(vendorRows)),
});
