import SectionCard from "../SectionCard";
import { TextAreaField } from "../FormField";

export default function AccountRemarksSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Account Remarks" theme="yellow" columns="lg:grid-cols-2">
      <TextAreaField name="remarksByAccounts" label="Remarks by Accounts" placeholder="Remarks by Accounts" />
      <TextAreaField name="refundCancelShare" label="Refund / Cancel / Share" placeholder="Refund / Cancel / Share" />
    </SectionCard>
  );
}
