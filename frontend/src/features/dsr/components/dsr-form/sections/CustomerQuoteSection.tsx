import { DollarSign } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField } from "../FormField";

export default function CustomerQuoteSection({ number }: { number: string }) {
  const icon = <DollarSign size={20} />;
  return (
    <SectionCard number={number} title="Customer Quote" theme="purple" columns="lg:grid-cols-5">
      <FormField name="quoteOccasion" label="Occasion" placeholder="Occasion" icon={icon} />
      <FormField name="quoteCustomerRate" label="Customer Rate" placeholder="Customer rate" icon={icon} />
      <FormField name="quoteCustomerToll" label="Customer Toll" placeholder="Customer toll" icon={icon} />
      <FormField name="quoteParkTax" label="Parking / Tax" placeholder="Park tax" icon={icon} />
      <FormField name="quoteGstAmt" label="GST Amount" placeholder="GST amount" icon={icon} />
      <FormField name="quoteTotal" label="Total" placeholder="Total amount" icon={icon} />
      <FormField name="quoteTds" label="TDS" placeholder="TDS" icon={icon} />
      <FormField name="quoteRemainingAmount" label="Remaining Amount" placeholder="Remaining amount" icon={icon} />
    </SectionCard>
  );
}
