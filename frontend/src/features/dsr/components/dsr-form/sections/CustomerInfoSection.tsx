import { Building, Calendar, FileText, User } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField } from "../FormField";

export default function CustomerInfoSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Customer Information" theme="blue">
      <FormField name="dsrDate" label="Booking Date" placeholder="Select date" icon={<Calendar size={20} />} type="date" />
      <FormField name="fullName" label="Customer Name" placeholder="Enter customer name" icon={<User size={20} />} required />
      <FormField name="companyName" label="Company Name" placeholder="Enter company name" icon={<Building size={20} />} required />
      <FormField name="bookingId" label="Booking ID" placeholder="Booking ID" icon={<FileText size={20} />} />
    </SectionCard>
  );
}
