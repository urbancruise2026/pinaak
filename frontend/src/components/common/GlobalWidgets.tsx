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

export default function GlobalWidgets() {
  const rawPathname = usePathname();
  const currentUser = useSelector((state: RootState) => state.user.currentUser);

  const pathname =
    rawPathname.length > 1 ? rawPathname.replace(/\/+$/, "") : rawPathname;

  if (PUBLIC_ROUTES.includes(pathname)) return null;

  const isAdmin = ADMIN_ROLES.includes(resolveRole(currentUser));

  return (
    <>
      <AuthInitializer />
      <GlobalLeadPopup />
      {currentUser?.id && (
        <WebsiteEnquiryAlerts user={currentUser} isAdmin={isAdmin} />
      )}
    </>
  );
}