// Har field ka naam poore form me unique hai (section ke prefix ke saath).

export type CustomerAmountReceivedRow = {
  customerPaymentDate: string;
  customerUcBankName: string;
  customerBankName: string;
  customerTransactionId: string;
  customerBookingAmount: string;
  customerOtherAmount: string;
  customerPaymentRemarks: string;
  customerEnteredBy: string;
};

export type VendorAmountReceivedRow = {
  vendorPaymentDate: string;
  vendorUcBankName: string;
  vendorBankName: string;
  vendorTransactionId: string;
  vendorBookingAmount: string;
  vendorOtherAmount: string;
  vendorPaymentRemarks: string;
  vendorEnteredBy: string;
};

export const emptyCustomerRow = (): CustomerAmountReceivedRow => ({
  customerPaymentDate: "",
  customerUcBankName: "",
  customerBankName: "",
  customerTransactionId: "",
  customerBookingAmount: "",
  customerOtherAmount: "",
  customerPaymentRemarks: "",
  customerEnteredBy: "",
});

export const emptyVendorRow = (): VendorAmountReceivedRow => ({
  vendorPaymentDate: "",
  vendorUcBankName: "",
  vendorBankName: "",
  vendorTransactionId: "",
  vendorBookingAmount: "",
  vendorOtherAmount: "",
  vendorPaymentRemarks: "",
  vendorEnteredBy: "",
});

export interface DsrFormData {
  id: string;
  leadId: string;
  customerId: string;
  advisorId: string;
  dsrDate: string;
  fullName: string;
  companyName: string;
  bookingId: string;
  tripStartDate: string;
  tripEndDate: string;
  tripDays: string;
  pickupPoint: string;
  itineraryPoint: string;
  dropPoint: string;
  pickupPax: string;
  dsrVehicles: string;
  dsrCategory: string;
  vehNo: string;
  vehicleDriver: string;
  vehicleVendorName: string;
  quoteOccasion: string;
  quoteCustomerRate: string;
  quoteCustomerToll: string;
  quoteParkTax: string;
  quoteGstAmt: string;
  quoteTotal: string;
  quoteTds: string;
  quoteRemainingAmount: string;
  vendorRate: string;
  vendorGstAmt: string;
  vendorToll: string;
  vendorParkTax: string;
  customerToVendor: string;
  vendorOutstanding: string;
  vendorPaymentAmount: string;
  vendorBalanceAmount: string;
  taPaymentStatus: string;
  taRate: string;
  taPay: string;
  taBalanceAmount: string;
  ucPaymentStatus: string;
  ucFinalBalance: string;
  ucBeforeAmount: string;
  ucFinalAmount: string;
  ucGst: string;
  remarksTS: string;
  remarksMIS: string;
  remarksByAccounts: string;
  refundCancelShare: string;
  feedbackByOfcs: string;
  feedbackByCustomer: string;
  googleRating: string;
  mobileAppRating: string;
}

export const initialFormData: DsrFormData = {
  id: "",
  leadId: "",
  customerId: "",
  advisorId: "",
  dsrDate: new Date().toISOString().split("T")[0],
  fullName: "",
  companyName: "",
  bookingId: "",
  tripStartDate: "",
  tripEndDate: "",
  tripDays: "",
  pickupPoint: "",
  itineraryPoint: "",
  dropPoint: "",
  pickupPax: "",
  dsrVehicles: "",
  dsrCategory: "",
  vehNo: "",
  vehicleDriver: "",
  vehicleVendorName: "",
  quoteOccasion: "",
  quoteCustomerRate: "",
  quoteCustomerToll: "",
  quoteParkTax: "",
  quoteGstAmt: "",
  quoteTotal: "",
  quoteTds: "",
  quoteRemainingAmount: "",
  vendorRate: "",
  vendorGstAmt: "",
  vendorToll: "",
  vendorParkTax: "",
  customerToVendor: "",
  vendorOutstanding: "",
  vendorPaymentAmount: "",
  vendorBalanceAmount: "",
  taPaymentStatus: "",
  taRate: "",
  taPay: "",
  taBalanceAmount: "",
  ucPaymentStatus: "",
  ucFinalBalance: "",
  ucBeforeAmount: "",
  ucFinalAmount: "",
  ucGst: "",
  remarksTS: "",
  remarksMIS: "",
  remarksByAccounts: "",
  refundCancelShare: "",
  feedbackByOfcs: "",
  feedbackByCustomer: "",
  googleRating: "",
  mobileAppRating: "",
};

export const MAX_ROWS = 5;
