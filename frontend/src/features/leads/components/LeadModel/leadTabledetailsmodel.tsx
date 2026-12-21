import { useEffect, useState } from "react";
import {
  X,
  User,
  Building2,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Car,
  Users,
  Package,
  Flag,
  Clock,
  FileText,
  Tag,
  PhoneCall,
  Star,
  AlertCircle,
} from "lucide-react";

interface LeadDetailsModelProps {
  lead: any;
  isOpen: boolean;
  onClose: () => void;
}

/* ───────────────────────── Tabs config ───────────────────────── */

type TabId =
  | "customer"
  | "travel"
  | "passengers"
  | "vehicles"
  | "itinerary"
  | "additional";

const TAB_STYLES: Record<
  TabId,
  { active: string; iconBox: string; border: string }
> = {
  customer: {
    active: "border-blue-600 text-blue-700 bg-blue-50",
    iconBox: "bg-blue-100 text-blue-600",
    border: "border-blue-200",
  },
  travel: {
    active: "border-pink-600 text-pink-700 bg-pink-50",
    iconBox: "bg-pink-100 text-pink-600",
    border: "border-pink-200",
  },
  passengers: {
    active: "border-green-600 text-green-700 bg-green-50",
    iconBox: "bg-green-100 text-green-600",
    border: "border-green-200",
  },
  vehicles: {
    active: "border-purple-600 text-purple-700 bg-purple-50",
    iconBox: "bg-purple-100 text-purple-600",
    border: "border-purple-200",
  },
  itinerary: {
    active: "border-amber-600 text-amber-700 bg-amber-50",
    iconBox: "bg-amber-100 text-amber-600",
    border: "border-amber-200",
  },
  additional: {
    active: "border-slate-700 text-slate-800 bg-slate-100",
    iconBox: "bg-slate-200 text-slate-700",
    border: "border-slate-200",
  },
};

/* ───────────────────────── Small components ───────────────────────── */

const DetailRow = ({
  label,
  value,
  icon,
}: {
  label: string;
  value?: string | number | null;
  icon?: React.ReactNode;
}) => (
  <div className="flex flex-col gap-1.5 p-3 bg-white border border-gray-200 rounded-lg">
    <div className="flex items-center gap-1.5 text-sm font-medium text-gray-600">
      {icon && <span className="text-gray-500">{icon}</span>}
      <span>{label}</span>
    </div>
    <div className="text-base font-semibold text-black break-words">
      {value || <span className="font-normal text-gray-400">—</span>}
    </div>
  </div>
);

const StatusBadge = ({ status }: { status: string }) => {
  const statusConfig: Record<string, string> = {
    NEW: "bg-blue-100 text-blue-800 border-blue-300",
    KYC: "bg-amber-100 text-amber-800 border-amber-300",
    RFQ: "bg-red-100 text-red-800 border-red-300",
    HOT: "bg-pink-100 text-pink-800 border-pink-300",
    "VEH-N": "bg-orange-100 text-orange-800 border-orange-300",
    BOOK: "bg-green-100 text-green-800 border-green-300",
    LOST: "bg-gray-200 text-gray-800 border-gray-300",
  };

  const key = (status || "").toUpperCase();
  const cls =
    statusConfig[key] || "bg-gray-100 text-gray-800 border-gray-300";

  return (
    <span
      className={`inline-block px-3 py-1 text-sm font-bold border rounded-md ${cls}`}
    >
      {status || "N/A"}
    </span>
  );
};

const QuickCard = ({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl shadow-sm">
    <div className="flex items-center justify-center w-10 h-10 text-gray-600 bg-gray-100 rounded-lg shrink-0">
      {icon}
    </div>
    <div className="min-w-0">
      <div className="text-sm font-medium text-gray-600">{label}</div>
      <div className="text-base font-bold text-black truncate">{children}</div>
    </div>
  </div>
);

const SectionTitle = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <h4 className="flex items-center gap-2 mb-3 text-base font-bold text-black">
    {icon}
    {children}
  </h4>
);

const Chip = ({ children }: { children: React.ReactNode }) => (
  <span className="px-3 py-1.5 text-sm font-semibold text-black bg-white border border-green-300 rounded-md">
    {children}
  </span>
);

/* ───────────────────────── Main modal ───────────────────────── */

const LeadDetailsModel = ({ lead, isOpen, onClose }: LeadDetailsModelProps) => {
  const [activeTab, setActiveTab] = useState<TabId>("customer");

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEsc);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEsc);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  // always start on first tab when a lead is opened
  useEffect(() => {
    if (isOpen) setActiveTab("customer");
  }, [isOpen, lead?.id]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  const formatDateTime = (dateTime: string) => {
    if (!dateTime) return null;
    try {
      return new Date(dateTime).toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return null;
    }
  };

  if (!isOpen || !lead) return null;

  const hasItinerary =
    lead.itinerary && Array.isArray(lead.itinerary) && lead.itinerary.length > 0;

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "customer", label: "Customer", icon: <User size={18} /> },
    { id: "travel", label: "Travel", icon: <MapPin size={18} /> },
    { id: "passengers", label: "Passengers & Baggage", icon: <Users size={18} /> },
    { id: "vehicles", label: "Vehicles", icon: <Car size={18} /> },
    ...(hasItinerary
      ? [{ id: "itinerary" as TabId, label: "Itinerary", icon: <FileText size={18} /> }]
      : []),
    { id: "additional", label: "Additional", icon: <AlertCircle size={18} /> },
  ];

  const current = TAB_STYLES[activeTab];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={handleBackdropClick}
    >
      <div className="relative flex flex-col w-full max-w-6xl h-[92vh] bg-white border border-gray-200 shadow-2xl rounded-2xl overflow-hidden">
        {/* ── Header ── */}
        <div className="flex items-start justify-between px-6 py-5 bg-white border-b border-gray-200">
          <div>
            <h2 className="text-2xl font-bold text-black">Lead Details</h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 mt-1.5 text-base text-gray-700">
              <p>
                <span className="text-gray-500">ID:</span>{" "}
                <span className="font-semibold text-black">{lead.id || "—"}</span>
              </p>
              <p>
                <span className="text-gray-500">City:</span>{" "}
                <span className="font-semibold text-black">{lead.city || "—"}</span>
              </p>
              <p>
                <span className="text-gray-500">Date:</span>{" "}
                <span className="font-semibold text-black">
                  {lead.enquiryTime
                    ? new Date(lead.enquiryTime).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "—"}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-500 transition-colors rounded-lg hover:bg-gray-100 hover:text-black"
            aria-label="Close modal"
          >
            <X size={24} />
          </button>
        </div>

        {/* ── Quick info ── */}
        <div className="px-6 pt-5 pb-4 bg-white">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <QuickCard label="Status" icon={<Flag size={20} />}>
              <StatusBadge status={lead.status} />
            </QuickCard>
            <QuickCard label="Source" icon={<Tag size={20} />}>
              {lead.source || "—"}
            </QuickCard>
            <QuickCard label="Telecaller" icon={<PhoneCall size={20} />}>
              {lead.telecaller || "—"}
            </QuickCard>
            <QuickCard label="Follow Up" icon={<Clock size={20} />}>
              {lead.followup || "—"}
            </QuickCard>
          </div>
        </div>

        {/* ── Tab bar ── */}
        <div className="px-6 bg-white border-b border-gray-200">
          <div className="flex gap-1 overflow-x-auto" role="tablist">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 text-base font-semibold whitespace-nowrap border-b-4 rounded-t-lg transition-colors ${
                    isActive
                      ? TAB_STYLES[tab.id].active
                      : "border-transparent text-gray-600 hover:text-black hover:bg-gray-50"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Tab content (scrolls) ── */}
        <div className="flex-1 p-6 overflow-y-auto bg-white">
          <div className={`p-5 border rounded-xl bg-gray-50/60 ${current.border}`}>
            {/* CUSTOMER */}
            {activeTab === "customer" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <DetailRow label="Full Name" value={lead.fullName} icon={<User size={16} />} />
                <DetailRow label="Phone Number" value={lead.customerPhone} icon={<Phone size={16} />} />
                <DetailRow label="Alternate Phone" value={lead.alternatePhone} icon={<Phone size={16} />} />
                <DetailRow label="Customer Category" value={lead.customerType} icon={<Building2 size={16} />} />
                <DetailRow label="Customer Type" value={lead.customerCategoryType} icon={<Building2 size={16} />} />
                <DetailRow label="Company" value={lead.companyName} icon={<Building2 size={16} />} />
                <DetailRow label="Email Address" value={lead.customerEmail} icon={<Mail size={16} />} />
                <DetailRow label="Country" value={lead.countryName} icon={<Flag size={16} />} />
                <DetailRow label="Customer City" value={lead.customerCity} icon={<MapPin size={16} />} />
              </div>
            )}

            {/* TRAVEL */}
            {activeTab === "travel" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <DetailRow label="Trip Type" value={lead.tripType} />
                <DetailRow label="Service Type" value={lead.serviceType} />
                <DetailRow
                  label="Pickup Date & Time"
                  value={formatDateTime(lead.pickupDateTime)}
                  icon={<Calendar size={16} />}
                />
                <DetailRow
                  label="Drop Date & Time"
                  value={formatDateTime(lead.dropDateTime)}
                  icon={<Calendar size={16} />}
                />
                <DetailRow label="Pickup City" value={lead.pickupcity} icon={<MapPin size={16} />} />
                <DetailRow label="Drop City" value={lead.dropcity} icon={<MapPin size={16} />} />
                <DetailRow label="Duration (Days)" value={lead.days} />
                <DetailRow label="Distance (KM)" value={lead.km} />
                <div className="sm:col-span-2">
                  <DetailRow label="Pickup Address" value={lead.pickupAddress} />
                </div>
                <div className="sm:col-span-2">
                  <DetailRow label="Drop Address" value={lead.dropAddress} />
                </div>
              </div>
            )}

            {/* PASSENGERS & BAGGAGE */}
            {activeTab === "passengers" && (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <SectionTitle icon={<Users size={18} className="text-green-600" />}>
                    Passenger Information
                  </SectionTitle>
                  <div className="space-y-3">
                    <DetailRow label="Total Passengers" value={lead.passengerTotal} />
                    {lead.petsNumber && (
                      <DetailRow
                        label="Pets"
                        value={`${lead.petsNumber} ${lead.petsNames ? `(${lead.petsNames})` : ""}`}
                      />
                    )}
                  </div>
                </div>

                <div>
                  <SectionTitle icon={<Package size={18} className="text-green-600" />}>
                    Baggage Details
                  </SectionTitle>
                  <div className="space-y-3">
                    <DetailRow label="Total Baggage" value={lead.totalBaggage} />
                    {(lead.smallBaggage ||
                      lead.mediumBaggage ||
                      lead.largeBaggage ||
                      lead.airportBaggage) && (
                      <div className="flex flex-wrap gap-2">
                        {lead.smallBaggage && <Chip>Small: {lead.smallBaggage}</Chip>}
                        {lead.mediumBaggage && <Chip>Medium: {lead.mediumBaggage}</Chip>}
                        {lead.largeBaggage && <Chip>Large: {lead.largeBaggage}</Chip>}
                        {lead.airportBaggage && <Chip>Airport: {lead.airportBaggage}</Chip>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* VEHICLES */}
            {activeTab === "vehicles" &&
              (lead.vehicles &&
              Array.isArray(lead.vehicles) &&
              lead.vehicles.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {lead.vehicles.map((vehicle: any, index: number) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-4 bg-white border border-purple-200 rounded-lg"
                    >
                      <span className="flex items-center gap-2 text-base font-semibold text-black">
                        <Car size={18} className="text-purple-600" />
                        {vehicle.type}
                      </span>
                      <span className="px-2.5 py-1 text-sm font-bold text-purple-800 bg-purple-100 rounded-md">
                        {vehicle.quantity}x
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-base text-gray-500">No vehicles specified</p>
              ))}

            {/* ITINERARY */}
            {activeTab === "itinerary" && hasItinerary && (
              <div className="space-y-3">
                {lead.itinerary.map((item: string, index: number) => (
                  <div
                    key={index}
                    className="flex items-start gap-3 p-4 bg-white border border-amber-200 rounded-lg"
                  >
                    <span className="flex items-center justify-center w-7 h-7 text-sm font-bold text-amber-800 bg-amber-100 rounded-full shrink-0">
                      {index + 1}
                    </span>
                    <p className="flex-1 text-base text-black">{item}</p>
                  </div>
                ))}
              </div>
            )}

            {/* ADDITIONAL */}
            {activeTab === "additional" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <DetailRow label="Occasion" value={lead.occasion} icon={<Star size={16} />} />
                <DetailRow label="Remarks" value={lead.remarks} />
                {lead.lost_reason && (
                  <>
                    <DetailRow label="Lost Reason" value={lead.lost_reason} />
                    <DetailRow label="Lost Reason Details" value={lead.message} />
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="flex justify-end px-6 py-4 bg-white border-t border-gray-200">
          <button
            onClick={onClose}
            className="px-8 py-2.5 text-base font-semibold text-white transition-colors bg-gray-900 rounded-lg hover:bg-black"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default LeadDetailsModel;