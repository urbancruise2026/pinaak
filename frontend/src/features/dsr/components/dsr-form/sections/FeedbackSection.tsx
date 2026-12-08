import SectionCard from "../SectionCard";
import { TextAreaField } from "../FormField";

export default function FeedbackSection({ number }: { number: string }) {
  return (
    <SectionCard number={number} title="Ofs Feedback" theme="blue" columns="lg:grid-cols-2">
      <TextAreaField name="feedbackByOfcs" label="Feedback by Ofcs" placeholder="Feedback by ofcs" />
      <TextAreaField name="feedbackByCustomer" label="Feedback by Customer" placeholder="Feedback by Customer" />
      <TextAreaField name="googleRating" label="Google Rating" placeholder="Google Rating" />
      <TextAreaField name="mobileAppRating" label="Mobile App Rating" placeholder="Mobile App Rating" />
    </SectionCard>
  );
}
