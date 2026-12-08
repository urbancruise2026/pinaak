import SectionCard from "../SectionCard";
import { TextAreaField } from "../FormField";

export default function RemarksSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Remarks" theme="indigo" columns="lg:grid-cols-2">
      <TextAreaField name="remarksTS" label="Remarks TS" placeholder="Remarks by TS" />
      <TextAreaField name="remarksMIS" label="Remarks MIS" placeholder="Remarks MIS" />
    </SectionCard>
  );
}
