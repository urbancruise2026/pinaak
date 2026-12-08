import { FileText, User } from "lucide-react";
import SectionCard from "../SectionCard";
import { FormField } from "../FormField";

export default function PickupDetailsSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Pick-Up Details" theme="pink">
      <FormField
        name="pickupPoint"
        label="Pickup Point"
        placeholder="Enter Pickup Point"
        icon={<User size={20} />}
        required
      />
      <FormField
        name="itineraryPoint"
        label="Itinerary Point"
        placeholder="Enter Itinerary Point"
        icon={<User size={20} />}
        required
      />
      <FormField
        name="dropPoint"
        label="Drop Point"
        placeholder="Enter Drop Point"
        icon={<User size={20} />}
        required
      />
      <FormField
        name="pickupPax"
        label="Pax"
        placeholder="Pax"
        icon={<FileText size={20} />}
      />
    </SectionCard>
  );
}
