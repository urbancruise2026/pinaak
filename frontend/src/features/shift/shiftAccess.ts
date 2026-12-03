/**
 * Who can see / change the Shift module.
 *  - Edit: admin only
 *  - View: admin + anyone in the "Pre-Sales" sub-department + the "SEO TL" role
 *
 * Used by the navbar button and the Shift page.
 * The backend (shift.route.js) enforces the same rules, so keep them in sync.
 */
const norm = (v: unknown) =>
  String(v ?? "")
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, " ");

export function getShiftAccess(currentUser: unknown) {
  const raw = (currentUser ?? {}) as Record<string, unknown>;
  const u = ((raw.data as Record<string, unknown>) ?? raw) as Record<
    string,
    unknown
  >;

  const role = norm(u.role_name);
  const access = norm(u.access_role);
  const sub = norm(u.subDepartment_name ?? u.subDepartment);

  const isAdminLike = (v: string) =>
    v === "admin" || v === "superadmin" || v === "super admin";

  const canEdit = isAdminLike(role) || isAdminLike(access);
  const canView = canEdit || sub === "pre sales" || role === "seo tl";

  return { canView, canEdit };
}