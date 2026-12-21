// Who may receive GAC / GAQ popups (realtime + reminder)

const roleKey = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z]/g, ""); // "Pre-Sales Executive" -> "presalesexecutive"

// same order as the frontend: role_name first, then access_role
const userRoleKey = (user) =>
  roleKey(String(user?.role_name ?? "").trim() || user?.access_role);

const ADMIN_KEYS = ["superadmin", "admin"];
const PRESALES_KEYS = ["presalesexecutive", "presales", "presale"];

export const isAdminUser = (user) => ADMIN_KEYS.includes(userRoleKey(user));

export const canReceiveWebsiteAlerts = (user) => {
  const role = userRoleKey(user);

  if (ADMIN_KEYS.includes(role)) return true;
  if (PRESALES_KEYS.includes(role)) return true;

  // SEO TL: only Digital Marketing (same as the navbar). Remove the department check to allow all SEO TL.
  if (role === "seotl") {
    return (
      String(user?.department ?? "")
        .toLowerCase()
        .trim() === "digital marketing"
    );
  }

  return false;
};

// Admin + superadmin + presales roles (same as the popup rules, without SEO TL)
export const canSeeAdvisorLeadCount = (user) => {
  const role = userRoleKey(user);
  return ADMIN_KEYS.includes(role) || PRESALES_KEYS.includes(role);
};