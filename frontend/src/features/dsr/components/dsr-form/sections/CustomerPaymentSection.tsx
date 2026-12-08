import { Building, Calendar, CreditCard, DollarSign, MessageCircle, User } from "lucide-react";
import AmountRowsSection, { RowFieldConfig } from "../AmountRowsSection";
import { CustomerAmountReceivedRow, MAX_ROWS } from "../types";

const FIELDS: RowFieldConfig<CustomerAmountReceivedRow>[] = [
  { name: "customerPaymentDate", label: "Amount Received Date", placeholder: "Date of amount received", icon: <Calendar size={16} />, type: "date" },
  { name: "customerUcBankName", label: "UC Bank Name", placeholder: "UC Bank name", icon: <Building size={16} /> },
  { name: "customerBankName", label: "Customer Bank Name", placeholder: "Customer Bank name", icon: <Building size={16} /> },
  { name: "customerTransactionId", label: "Transaction ID", placeholder: "Transaction ID", icon: <CreditCard size={16} /> },
  { name: "customerBookingAmount", label: "Booking Amount", placeholder: "Booking amount", icon: <CreditCard size={16} /> },
  { name: "customerOtherAmount", label: "Other Amount", placeholder: "Other amount", icon: <DollarSign size={16} /> },
  { name: "customerPaymentRemarks", label: "Amount Received", placeholder: "Remarks for amount received", icon: <MessageCircle size={16} /> },
  { name: "customerEnteredBy", label: "Entered By", placeholder: "Person who entered the details", icon: <User size={16} /> },
];

interface Props {
  number: string;
  rows: CustomerAmountReceivedRow[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, field: keyof CustomerAmountReceivedRow, value: string) => void;
}

export default function CustomerPaymentSection(props: Props) {
  return (
    <AmountRowsSection<CustomerAmountReceivedRow>
      title="Customer Payment"
      theme="yellow"
      maxRows={MAX_ROWS}
      fields={FIELDS}
      {...props}
    />
  );
}
