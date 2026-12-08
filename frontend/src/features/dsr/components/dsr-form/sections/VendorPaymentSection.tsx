import { Building, Calendar, CreditCard, DollarSign, MessageCircle, User } from "lucide-react";
import AmountRowsSection, { RowFieldConfig } from "../AmountRowsSection";
import { VendorAmountReceivedRow, MAX_ROWS } from "../types";

const FIELDS: RowFieldConfig<VendorAmountReceivedRow>[] = [
  { name: "vendorPaymentDate", label: "Vendor Amount Received Date", placeholder: "Date of vendor amount received", icon: <Calendar size={16} />, type: "date" },
  { name: "vendorUcBankName", label: "UC Bank Name", placeholder: "UC Bank name", icon: <Building size={16} /> },
  { name: "vendorBankName", label: "Vendor Bank Name", placeholder: "Vendor Bank name", icon: <Building size={16} /> },
  { name: "vendorTransactionId", label: "Transaction ID", placeholder: "Transaction ID", icon: <CreditCard size={16} /> },
  { name: "vendorBookingAmount", label: "Booking Amount", placeholder: "Booking amount", icon: <CreditCard size={16} /> },
  { name: "vendorOtherAmount", label: "Other Amount", placeholder: "Other amount", icon: <DollarSign size={16} /> },
  { name: "vendorPaymentRemarks", label: "Remarks - Amount Received", placeholder: "Remarks for amount received", icon: <MessageCircle size={16} /> },
  { name: "vendorEnteredBy", label: "Entered By", placeholder: "Person who entered the details", icon: <User size={16} /> },
];

interface Props {
  number: string;
  rows: VendorAmountReceivedRow[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, field: keyof VendorAmountReceivedRow, value: string) => void;
}

export default function VendorPaymentSection(props: Props) {
  return (
    <AmountRowsSection<VendorAmountReceivedRow>
      title="Vendor Amount Received"
      theme="green"
      maxRows={MAX_ROWS}
      fields={FIELDS}
      {...props}
    />
  );
}
