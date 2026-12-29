// Row is "urgent" when pickup is 0, 1 or 2 days after the lead's registration date
export const URGENT_ROW_HEX = "#e11d48"; // change this one color to restyle both tables

const toDay = (value?: string | null) => {
  if (!value) return null;
  // date-only strings ("2026-12-26") parse as UTC, so force local midnight
  const d = new Date(value.length === 10 ? `${value}T00:00` : value);
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};

export const isUrgentLead = (lead: any) => {
  const enquiry = toDay(lead.date ?? lead.enquiryTime);
  const pickup = toDay(lead.pickupDateTime);
  if (!enquiry || !pickup) return false;
  const diffDays = Math.round(
    (pickup.getTime() - enquiry.getTime()) / (1000 * 60 * 60 * 24),
  );
  return diffDays >= 0 && diffDays <= 2;
};