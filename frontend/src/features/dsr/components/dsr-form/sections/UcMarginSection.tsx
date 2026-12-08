import { DollarSign } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField, SelectField } from "../FormField";
import { PAYMENT_STATUS_OPTIONS } from "./constants";

export default function UcMarginSection({ number }: { number: string }) {
  const icon = <DollarSign size={20} />;
  return (
    <SectionCard number={number} title="UC Margin" theme="pink" columns="lg:grid-cols-5">
      <SelectField name="ucPaymentStatus" label="Payment Status" options={PAYMENT_STATUS_OPTIONS} />
      <FormField name="ucFinalBalance" label="Final Balance" placeholder="Final balance" icon={icon} />
      <FormField name="ucBeforeAmount" label="Before Amount" placeholder="Before amount" icon={icon} />
      <FormField name="ucFinalAmount" label="Final Amount" placeholder="Final amount" icon={icon} />
      <FormField name="ucGst" label="GST" placeholder="GST" icon={icon} />
    </SectionCard>
  );
}
