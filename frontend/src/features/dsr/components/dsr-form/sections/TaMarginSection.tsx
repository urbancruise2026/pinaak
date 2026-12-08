import { DollarSign } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField, SelectField } from "../FormField";
import { PAYMENT_STATUS_OPTIONS } from "./constants";

export default function TaMarginSection({ number }: { number: string }) {
  const icon = <DollarSign size={20} />;
  return (
    <SectionCard number={number} title="TA Margin" theme="pink">
      <SelectField name="taPaymentStatus" label="Payment Status" options={PAYMENT_STATUS_OPTIONS} />
      <FormField name="taRate" label="Rate" placeholder="Rate" icon={icon} />
      <FormField name="taPay" label="Pay" placeholder="Pay amount" icon={icon} />
      <FormField name="taBalanceAmount" label="Balance Amount" placeholder="Balance amount" icon={icon} />
    </SectionCard>
  );
}
