import { AlertCircle, DollarSign } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField } from "../FormField";

export default function VendorFinancialSection({ number }: { number: string }) {
  const icon = <DollarSign size={20} />;
  return (
    <SectionCard number={number} title="Vendor Financial Details" theme="cyan" columns="lg:grid-cols-5">
      <FormField name="vendorRate" label="Vendor Rate" placeholder="Vendor rate" icon={icon} />
      <FormField name="vendorGstAmt" label="GST Amount" placeholder="GST amount" icon={icon} />
      <FormField name="vendorToll" label="Vendor Toll" placeholder="Vendor toll" icon={icon} />
      <FormField name="vendorParkTax" label="Vendor Park Tax" placeholder="Vendor park tax" icon={icon} />
      <FormField name="customerToVendor" label="Customer To Vendor" placeholder="Customer to vendor" icon={icon} />
      <FormField name="vendorOutstanding" label="Outstanding" placeholder="Outstanding amount" icon={<AlertCircle size={20} />} />
      <FormField name="vendorPaymentAmount" label="Payment Amount" placeholder="Payment amount" icon={icon} />
      <FormField name="vendorBalanceAmount" label="Balance Amount" placeholder="Balance amount" icon={icon} />
    </SectionCard>
  );
}
