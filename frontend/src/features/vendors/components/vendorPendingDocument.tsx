import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import { getVendorsMissingFieldsThunk } from "../vendorSlice";
import type { VendorMissingFields } from "../vendorApi";

/*
  NOTE:
  - Typed hooks (useAppDispatch / useAppSelector) hon to neeche ke 2 hooks unse replace kar do.
  - Sirf Tailwind classes use hui hain, koi UI library nahi.
  - Header sticky hai: agar app me upar fixed navbar hai to header ki `top-0` ko `top-16` jaisa kar do.
*/

/* ---------- Labels ---------- */

const SECTION_LABELS = {
  vendor: "Vendor Info",
  personal: "Personal Info",
  companies: "Companies",
  garages: "Garages",
  contacts: "Contacts",
  documents: "Documents",
} as const;

type SectionKey = keyof typeof SECTION_LABELS;
const SECTION_KEYS = Object.keys(SECTION_LABELS) as SectionKey[];

const CONTACT_LABELS: Record<string, string> = {
  owner: "Owner",
  ops_manager: "Ops Manager",
  accountant: "Accountant",
};

const CONTACT_FIELD_LABELS: Record<string, Record<string, string>> = {
  owner: { name: "Owner Name", phone: "Owner Phone", email: "Owner Email" },
  ops_manager: {
    name: "Ops Manager",
    phone: "Ops Mgr Number",
    email: "Ops Manager Email",
  },
  accountant: {
    name: "Accountant Name",
    phone: "Accountant Phone",
    email: "Accountant Email",
  },
};

// vendor_proof = Office Photo (Outside), vendor_proof_2 = Office Photo (Inside)
const DOC_LABELS: Record<string, string> = {
  passport_photo: "Passport Size Photo (Owner)",
  pan: "PAN Card (Company)",
  aadhaar: "Aadhaar Card (Owner)",
  gst: "GST Certificate (Company)",
  vendor_proof: "Office Photo (Outside)",
  vendor_proof_2: "Office Photo (Inside)",
  vehicle: "Vehicle Document",
};

const FIELD_LABELS: Record<string, string> = {
  vender_code: "Vendor Code",
  name: "Vendor Name",
  short_name: "Short Name",
  email: "Email",
  phone: "Phone",
  region: "Region",
  vendor_category: "Vendor Category",
  address: "Address",
  personal_address: "Personal Address",
  personal_city: "City",
  personal_state: "State",
  aadhaar_number: "Aadhaar Number",
  company_name: "Company Name",
  company_type: "Company Type",
  company_pan_number: "Company PAN",
  company_registered_number: "Registration Number",
  gst_number: "GST Number",
  business_number: "Landline Number",
  registered_address: "Registered Address",
  fleet_size: "Fleet Size (Total no. of Vehicles)",
  cooperative_name: "Cooperative Name",
  cooperative_number: "Cooperative Number",
  bank_name: "Bank Name",
  bank_account_number: "Bank Account Number",
  account_holder_name: "Account Holder Name",
  ifsc_code: "IFSC Code",
  cancelled_cheque: "Cancelled Cheque",
  garage_address: "Garage Address",
  garage_manager: "Garage Manager",
  garage_phone: "Garage Phone",
};

const humanize = (col: string) =>
  FIELD_LABELS[col] ??
  (col.startsWith("(")
    ? col
    : col
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" "));

/* ---------- Row na ho tab ke default fields ---------- */
// Backend "(row hi nahi hai)" jaisi string bheje to form ke saare fields dikhao.

const PERSONAL_COLS = [
  "address",
  "personal_address",
  "personal_city",
  "personal_state",
  "aadhaar_number",
];
const COMPANY_COLS = [
  "company_name",
  "company_type",
  "company_pan_number",
  "company_registered_number",
  "gst_number",
  "business_number",
  "registered_address",
  "fleet_size",
  "bank_name",
  "bank_account_number",
  "account_holder_name",
  "ifsc_code",
  "cancelled_cheque",
];
const GARAGE_COLS = ["garage_address", "garage_manager", "garage_phone"];
const CONTACT_COLS = ["name", "phone", "email"];

const onlyPlaceholder = (arr: string[]) =>
  arr.length > 0 && arr.every((x) => x.trim().startsWith("("));

/* ---------- Data shaping ---------- */

type Group = { title?: string; items: string[] };
type Section = {
  key: SectionKey;
  title: string;
  groups: Group[];
  count: number;
};

const buildSections = (v: VendorMissingFields): Section[] => {
  const sections: Section[] = [];

  const push = (key: SectionKey, groups: Group[]) => {
    const cleaned = groups.filter((g) => g.items.length > 0);
    if (!cleaned.length) return;
    sections.push({
      key,
      title: SECTION_LABELS[key],
      groups: cleaned,
      count: cleaned.reduce((s, g) => s + g.items.length, 0),
    });
  };

  const { vendor, personal, companies, garages, contacts, documents } =
    v.missing;

  push("vendor", [{ items: vendor.map(humanize) }]);
  push("personal", [
    {
      items: (onlyPlaceholder(personal) ? PERSONAL_COLS : personal).map(
        humanize,
      ),
    },
  ]);

  push(
    "companies",
    Array.isArray(companies) && companies.length
      ? companies.map((c, i) => ({
          title: c.companyName || `Company ${i + 1}`,
          items: c.missing.map(humanize),
        }))
      : [{ title: "Company 1", items: COMPANY_COLS.map(humanize) }],
  );

  push(
    "garages",
    Array.isArray(garages) && garages.length
      ? garages.map((g, i) => ({
          title: g.garageAddress || `Garage ${i + 1}`,
          items: g.missing.map(humanize),
        }))
      : [{ title: "Garage 1", items: GARAGE_COLS.map(humanize) }],
  );

  push(
    "contacts",
    Object.entries(contacts ?? {}).map(([role, fields]) => ({
      title: CONTACT_LABELS[role] ?? humanize(role),
      items: (onlyPlaceholder(fields) ? CONTACT_COLS : fields).map(
        (f) => CONTACT_FIELD_LABELS[role]?.[f] ?? humanize(f),
      ),
    })),
  );

  push("documents", [
    { items: documents.map((d) => DOC_LABELS[d] ?? humanize(d)) },
  ]);

  return sections;
};

/* ---------- Styling helpers ---------- */

const THEME: Record<
  SectionKey,
  { tile: string; bar: string; panel: string; head: string; icon: string }
> = {
  vendor: {
    tile: "from-sky-400 to-blue-600",
    bar: "bg-sky-400",
    panel: "border-emerald-200 bg-emerald-50/30",
    head: "bg-emerald-100/70 text-emerald-900",
    icon: "text-emerald-600",
  },
  personal: {
    tile: "from-violet-400 to-purple-600",
    bar: "bg-violet-400",
    panel: "border-sky-200 bg-sky-50/30",
    head: "bg-sky-100/70 text-sky-900",
    icon: "text-sky-600",
  },
  companies: {
    tile: "from-lime-400 to-green-600",
    bar: "bg-lime-400",
    panel: "border-violet-200 bg-violet-50/30",
    head: "bg-violet-100/70 text-violet-900",
    icon: "text-violet-600",
  },
  garages: {
    tile: "from-amber-400 to-orange-500",
    bar: "bg-orange-400",
    panel: "border-orange-200 bg-orange-50/30",
    head: "bg-orange-100/70 text-orange-900",
    icon: "text-orange-500",
  },
  contacts: {
    tile: "from-sky-400 to-blue-600",
    bar: "bg-sky-400",
    panel: "border-emerald-200 bg-emerald-50/30",
    head: "bg-emerald-100/70 text-emerald-900",
    icon: "text-emerald-600",
  },
  documents: {
    tile: "from-violet-400 to-purple-600",
    bar: "bg-violet-400",
    panel: "border-rose-200 bg-rose-50/30",
    head: "bg-rose-100/70 text-rose-900",
    icon: "text-rose-500",
  },
};

const severity = (n: number) =>
  n >= 15
    ? { pill: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" }
    : n >= 8
      ? {
          pill: "bg-orange-50 text-orange-700 ring-orange-200",
          dot: "bg-orange-500",
        }
      : {
          pill: "bg-amber-50 text-amber-700 ring-amber-200",
          dot: "bg-amber-400",
        };

const initials = (name?: string | null) => {
  const p = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return p.length ? (p[0][0] + (p[1]?.[0] ?? "")).toUpperCase() : "?";
};

const PILL_BTN =
  "inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-50";

/* ---------- Icons (ek hi component, paths ek jagah) ---------- */

const ICONS = {
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  building: (
    <>
      <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
      <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4" />
    </>
  ),
  car: (
    <>
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2M9 17h6" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
    </>
  ),
  folder: (
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
  ),
  handshake: (
    <>
      <path d="m11 17 2 2a1 1 0 1 0 3-3" />
      <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
      <path d="m21 3 1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8" />
    </>
  ),
  mail: (
    <>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </>
  ),
  phone: (
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
  home: (
    <>
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M9 22V12h6v10" />
    </>
  ),
  id: (
    <>
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <circle cx="8.5" cy="11" r="2" />
      <path d="M13 10h5M13 14h5M5.5 16a3 3 0 0 1 6 0" />
    </>
  ),
  tag: (
    <>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7" cy="7" r="1" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5M12 15V3" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  refresh: (
    <>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </>
  ),
};

type IconName = keyof typeof ICONS;

const Icon = ({
  n,
  className = "h-4 w-4",
}: {
  n: IconName;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {ICONS[n]}
  </svg>
);

const SECTION_ICON: Record<SectionKey, IconName> = {
  vendor: "user",
  personal: "user",
  companies: "building",
  garages: "car",
  contacts: "users",
  documents: "file",
};
const TILE_ICON: Record<SectionKey, IconName> = {
  ...SECTION_ICON,
  contacts: "file",
  documents: "folder",
};
const FIELD_ICON: Record<string, IconName> = {
  Email: "mail",
  Phone: "phone",
  Address: "home",
  "Personal Address": "home",
  "Aadhaar Number": "id",
};

/* ---------- Component ---------- */

const VendorPendingData = () => {
  const dispatch = useDispatch<any>();
  const { missingFields, missingFieldsLoading, error } = useSelector(
    (s: any) => s.vendor,
  ) as {
    missingFields: VendorMissingFields[];
    missingFieldsLoading: boolean;
    error: string | null;
  };

  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState<"all" | SectionKey>("all");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const load = () => dispatch(getVendorsMissingFieldsThunk(true));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo(
    () => missingFields.map((v) => ({ vendor: v, sections: buildSections(v) })),
    [missingFields],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(({ vendor, sections }) => {
      const hit =
        !q ||
        (vendor.name ?? "").toLowerCase().includes(q) ||
        (vendor.venderCode ?? "").toLowerCase().includes(q);
      if (!hit) return false;
      return sectionFilter === "all"
        ? sections.length > 0
        : sections.some((s) => s.key === sectionFilter);
    });
  }, [rows, search, sectionFilter]);

  // section-wise kitne vendors incomplete hain
  const sectionCounts = useMemo(() => {
    const counts = Object.fromEntries(
      SECTION_KEYS.map((k) => [k, 0]),
    ) as Record<SectionKey, number>;
    rows.forEach(({ sections }) =>
      sections.forEach((s) => (counts[s.key] += 1)),
    );
    return counts;
  }, [rows]);

  const toggle = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allOpen =
    filtered.length > 0 &&
    filtered.every(({ vendor }) => expanded.has(vendor.vendorId));

  const toggleAll = () =>
    setExpanded(
      allOpen
        ? new Set()
        : new Set(filtered.map(({ vendor }) => vendor.vendorId)),
    );

  // filtered list ko Excel me khulne wali .xls file bana do
  const exportXls = () => {
    const out: string[][] = [
      [
        "Vendor Code",
        "Vendor Name",
        "Total Pending",
        "Section",
        "Group",
        "Missing Fields",
      ],
    ];
    filtered.forEach(({ vendor: v, sections }) =>
      sections
        .filter((s) => sectionFilter === "all" || s.key === sectionFilter)
        .forEach((sec) =>
          sec.groups.forEach((g) =>
            out.push([
              v.venderCode ?? `ID ${v.vendorId}`,
              v.name ?? "",
              String(v.totalMissing),
              sec.title,
              g.title ?? "",
              g.items.join(", "),
            ]),
          ),
        ),
    );

    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const table = out
      .map(
        (r, i) =>
          `<tr>${r.map((c) => `<${i ? "td" : "th"}>${esc(c)}</${i ? "td" : "th"}>`).join("")}</tr>`,
      )
      .join("");

    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          `<html><head><meta charset="utf-8"></head><body><table border="1">${table}</table></body></html>`,
        ],
        {
          type: "application/vnd.ms-excel",
        },
      ),
    );
    a.download = `vendor-pending-data-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const total = rows.length;

  return (
    <div className="min-h-full bg-gradient-to-b from-emerald-50/80 via-white to-white">
      {/* Sticky: header + overview banner */}
      <div className="sticky top-0 z-30 border-b border-emerald-100 bg-white/90 backdrop-blur-md">
        <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 md:px-8">
          <div className="flex items-stretch gap-3.5">
            <span
              className="w-1.5 shrink-0 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-700"
              aria-hidden
            />
            <div className="py-0.5">
              <h1 className="text-2xl font-bold leading-tight text-slate-900 md:text-[28px]">
                Vendor Pending Data
              </h1>
              <p className="mt-0.5 text-sm leading-snug text-slate-500">
                See which vendors still have empty fields or missing documents,
                and what exactly needs to be filled in.
              </p>
            </div>
          </div>
          <button
            onClick={load}
            disabled={missingFieldsLoading}
            className={PILL_BTN}
          >
            <Icon
              n="refresh"
              className={`h-4 w-4 ${missingFieldsLoading ? "animate-spin" : ""}`}
            />
            {missingFieldsLoading ? "Refreshing" : "Refresh"}
          </button>
        </header>
        <div className="px-4 pb-3 md:px-8">
          <section className="rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-800 to-emerald-900 p-3 shadow-xl shadow-emerald-900/20 ring-1 ring-emerald-400/20 md:p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
              <button
                onClick={() => setSectionFilter("all")}
                className="flex items-center gap-4 text-left focus:outline-none lg:border-r lg:border-emerald-400/30 lg:pr-7"
              >
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-lg ring-4 ring-white/10">
                  <Icon n="handshake" className="h-8 w-8" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-emerald-100">
                    Incomplete Vendors
                  </span>
                  <span className="block text-5xl font-bold tabular-nums leading-tight text-white">
                    {total}
                  </span>
                </span>
              </button>

              <div className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                {SECTION_KEYS.map((key) => {
                  const active = sectionFilter === key;
                  const t = THEME[key];
                  const pct = total
                    ? Math.round((sectionCounts[key] / total) * 100)
                    : 0;
                  return (
                    <button
                      key={key}
                      onClick={() => setSectionFilter(active ? "all" : key)}
                      aria-pressed={active}
                      className={`rounded-2xl px-3 pb-3 pt-3.5 text-center ring-1 backdrop-blur transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        active
                          ? "bg-white/20 ring-white/60"
                          : "bg-white/10 ring-white/15 hover:bg-white/15"
                      }`}
                    >
                      <span
                        className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-white ring-2 ring-white/30 ${t.tile}`}
                      >
                        <Icon n={TILE_ICON[key]} className="h-5 w-5" />
                      </span>
                      <span className="mt-2 block text-2xl font-bold tabular-nums leading-none text-white">
                        {sectionCounts[key]}
                      </span>
                      <span className="mt-1 block truncate text-xs font-medium text-emerald-50">
                        {SECTION_LABELS[key]}
                      </span>
                      <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-white/15">
                        <span
                          className={`block h-full rounded-full transition-all duration-500 ${t.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="space-y-5 p-4 md:p-8">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <b className="font-medium">Couldn’t load pending data.</b> {error}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-400">
              <Icon n="search" />
            </span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by vendor name or code..."
              className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
            />
          </div>

          <select
            value={sectionFilter}
            onChange={(e) =>
              setSectionFilter(e.target.value as "all" | SectionKey)
            }
            className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
          >
            <option value="all">All sections</option>
            {SECTION_KEYS.map((key) => (
              <option key={key} value={key}>
                {SECTION_LABELS[key]}
              </option>
            ))}
          </select>

          <div className="ml-auto flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-600">
              Showing{" "}
              <b className="font-bold text-emerald-700">{filtered.length}</b> of{" "}
              <b className="font-bold text-emerald-700">{total}</b>
            </span>
            <button
              onClick={exportXls}
              disabled={!filtered.length}
              className={PILL_BTN}
            >
              <Icon n="download" /> Export .xls
            </button>
            <button
              onClick={toggleAll}
              disabled={!filtered.length}
              className={PILL_BTN}
            >
              {allOpen ? "Collapse All" : "Expand All"}
              <Icon
                n="chevron"
                className={`h-4 w-4 transition-transform ${allOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* List */}
        {missingFieldsLoading && !rows.length ? (
          <div className="space-y-3" aria-busy>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : !filtered.length ? (
          <div className="rounded-2xl border border-dashed border-emerald-200 bg-white px-6 py-14 text-center">
            <div className="text-base font-semibold text-slate-800">
              No pending data found
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Try a different search or clear the section filter.
            </p>
            {(search || sectionFilter !== "all") && (
              <button
                onClick={() => {
                  setSearch("");
                  setSectionFilter("all");
                }}
                className="mt-4 rounded-full bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(({ vendor, sections }) => {
              const isOpen = expanded.has(vendor.vendorId);
              const sev = severity(vendor.totalMissing);
              const visible =
                sectionFilter === "all"
                  ? sections
                  : sections.filter((s) => s.key === sectionFilter);

              return (
                <div
                  key={vendor.vendorId}
                  className={`overflow-hidden rounded-2xl border border-l-4 border-slate-200 border-l-emerald-500 bg-white transition-shadow ${
                    isOpen
                      ? "shadow-lg shadow-emerald-900/5"
                      : "shadow-sm hover:shadow-md"
                  }`}
                >
                  <button
                    onClick={() => toggle(vendor.vendorId)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left focus:outline-none focus-visible:bg-emerald-50/50 md:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-lg font-bold text-emerald-800 ring-2 ring-emerald-200">
                        {initials(vendor.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="truncate text-lg font-bold text-slate-900">
                            {vendor.name || "(no name)"}
                          </span>
                          <span className="rounded-md bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-600">
                            Incomplete
                          </span>
                          <span className="text-xs text-slate-400">
                            {vendor.venderCode ?? `ID ${vendor.vendorId}`}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {sections.map((s) => (
                            <span
                              key={s.key}
                              className={`rounded-full border px-3 py-0.5 text-xs font-medium ${
                                sectionFilter === s.key
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-slate-200 bg-white text-slate-700"
                              }`}
                            >
                              {s.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${sev.pill}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${sev.dot}`} />
                        <span className="tabular-nums">
                          {vendor.totalMissing}
                        </span>
                        <span className="hidden sm:inline">pending</span>
                      </span>
                      <Icon
                        n="chevron"
                        className={`h-5 w-5 text-slate-500 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="grid gap-3 border-t border-slate-100 p-4 md:grid-cols-2 md:p-5 lg:grid-cols-3">
                      {visible.map((section) => {
                        const t = THEME[section.key];
                        const asRows =
                          section.key === "vendor" ||
                          section.key === "personal";
                        const isDoc = section.key === "documents";

                        return (
                          <div
                            key={section.key}
                            className={`overflow-hidden rounded-xl border ${t.panel}`}
                          >
                            <div
                              className={`flex items-center gap-2 px-3.5 py-2.5 text-sm font-bold ${t.head}`}
                            >
                              <Icon
                                n={SECTION_ICON[section.key]}
                                className={`h-4 w-4 ${t.icon}`}
                              />
                              {section.title}
                              <span className="font-medium tabular-nums opacity-70">
                                ({section.count})
                              </span>
                            </div>

                            <div className="space-y-3 p-3.5">
                              {section.groups.map((g, gi) => (
                                <div key={gi}>
                                  {g.title && (
                                    <div className="mb-2 truncate text-sm font-semibold text-slate-800">
                                      {g.title}
                                    </div>
                                  )}
                                  {asRows ? (
                                    <ul className="divide-y divide-slate-200/70">
                                      {g.items.map((item) => (
                                        <li
                                          key={item}
                                          className="grid grid-cols-[1.25rem_8.5rem_1fr] items-center gap-2 py-2 text-sm"
                                        >
                                          <Icon
                                            n={FIELD_ICON[item] ?? "tag"}
                                            className={`h-4 w-4 ${t.icon}`}
                                          />
                                          <span className="truncate font-medium text-slate-800">
                                            {item}
                                          </span>
                                          <span className="text-slate-400">
                                            —
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <div className="flex flex-wrap gap-2">
                                      {g.items.map((item) => (
                                        <span
                                          key={item}
                                          className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${
                                            isDoc
                                              ? "bg-rose-100 text-rose-700 ring-rose-300"
                                              : "bg-slate-50 text-slate-700 ring-slate-300"
                                          }`}
                                        >
                                          {item}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default VendorPendingData;
