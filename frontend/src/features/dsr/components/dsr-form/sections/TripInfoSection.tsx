import { Calendar, FileText } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField } from "../FormField";

export default function TripInfoSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Trip Information" theme="orange">
      <FormField
        name="tripStartDate"
        label="Start Date"
        placeholder="Select date"
        icon={<Calendar size={20} />}
        type="date"
      />
      <FormField
        name="tripEndDate"
        label="End Date"
        placeholder="Select date"
        icon={<Calendar size={20} />}
        type="date"
      />
      <FormField
        name="tripDays"
        label="Days"
        placeholder="Number of days"
        icon={<FileText size={20} />}
      />
    </SectionCard>
  );
}
