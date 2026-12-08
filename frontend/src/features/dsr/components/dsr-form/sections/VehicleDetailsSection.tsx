import { Car, Tag, User, UserCheck } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField } from "../FormField";

export default function VehicleDetailsSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Vehicle Details" theme="green" columns="lg:grid-cols-5">
      <FormField name="dsrVehicles" label="Vehicles" placeholder="Vehicle type" icon={<Car size={20} />} />
      <FormField name="dsrCategory" label="Category" placeholder="Vehicle category" icon={<Tag size={20} />} />
      <FormField name="vehNo" label="Vehicle No" placeholder="Vehicle number" icon={<Car size={20} />} />
      <FormField name="vehicleDriver" label="Driver" placeholder="Driver name" icon={<User size={20} />} />
      <FormField name="vehicleVendorName" label="Vendor Name" placeholder="Vendor name" icon={<UserCheck size={20} />} />
    </SectionCard>
  );
}
