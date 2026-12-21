"use client";

import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import type { RootState } from "@/store/store";
import { resolveRole } from "@/lib/roles";
import AuthInitializer from "@/features/auth/components/AuthInitializer";
import GlobalLeadPopup from "./GlobalLeadPopup";
import WebsiteEnquiryAlerts from "./WebsiteEnquiryAlerts";

const PUBLIC_ROUTES = ["/gac-form"];
const ADMIN_ROLES = ["superadmin", "admin"];
const PRESALES_ROLES = ["pre-sales executive", "presales", "presale"];

export default function GlobalWidgets() {
  const rawPathname = usePathname();
  const currentUser = useSelector((state: RootState) => state.user.currentUser);

  const pathname =
    rawPathname.length > 1 ? rawPathname.replace(/\/+$/, "") : rawPathname;

  if (PUBLIC_ROUTES.includes(pathname)) return null;

  const raw = (currentUser as any) ?? {};
  const data = raw?.data ?? raw;
  const role = resolveRole(currentUser);
  const department = String(data?.department ?? "")
    .toLowerCase()
    .trim();

  const isAdmin = ADMIN_ROLES.includes(role);

  const canSeeWebsiteAlerts =
    isAdmin ||
    PRESALES_ROLES.includes(role) ||
    // remove the department check to allow all SEO TL
    (role === "seo tl" && department === "digital marketing");

  return (
    <>
      <AuthInitializer />
      <GlobalLeadPopup />
      {data?.id && canSeeWebsiteAlerts && (
        <WebsiteEnquiryAlerts user={data} isAdmin={isAdmin} />
      )}
    </>
  );
}