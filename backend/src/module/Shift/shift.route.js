import { Router } from "express";
import { verifyJWT } from "../../middlewares/auth.middleware.js";
import {
  getAgents,
  saveAgent,
  addAgent,
  searchHrmsStaff,
  linkAgentStaff,
  getAbsences,
  getCallFlowData,
  getCallRangeData,
  pauseAgent,
  getCities,
  addCity,
  editCity,
} from "./shift.controller.js";

const router = Router();

/**
 * Access rules
 *  - Edit: admin only
 *  - View: admin + anyone in the "Pre-Sales" sub-department + the "SEO TL" role
 *
 * Keep this in sync with src/features/shift/shiftAccess.ts on the frontend.
 */
const norm = (v) =>
  String(v ?? "")
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, " ");

const getAccess = (user) => {
  const role = norm(user?.role_name);
  const access = norm(user?.access_role);
  const sub = norm(user?.subDepartment_name ?? user?.subDepartment);

  const isAdminLike = (v) =>
    v === "admin" || v === "superadmin" || v === "super admin";

  const canEdit = isAdminLike(role) || isAdminLike(access);
  const canView = canEdit || sub === "pre sales" || role === "seo tl";
  return { canView, canEdit };
};

const requireViewer = (req, res, next) => {
  if (!getAccess(req.user).canView) {
    return res.status(403).json({ message: "You do not have access to Shift" });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (!getAccess(req.user).canEdit) {
    return res.status(403).json({ message: "Only admin can change shift data" });
  }
  next();
};

router.use(verifyJWT);

// View
router.get("/agents", requireViewer, getAgents);
router.get("/cities", requireViewer, getCities);
router.get("/absences", requireViewer, getAbsences);
router.get("/call-flow", requireViewer, getCallFlowData);
router.get("/call-flow/range", requireViewer, getCallRangeData);

// Edit (admin only)
router.get("/hrms-staff", requireAdmin, searchHrmsStaff);
router.post("/agents", requireAdmin, addAgent);
router.put("/agents/:agentId/pause", requireAdmin, pauseAgent);
router.put("/agents/:agentId/link", requireAdmin, linkAgentStaff);
router.put("/agents/:agentId", requireAdmin, saveAgent);
router.post("/cities", requireAdmin, addCity);
router.put("/cities/:id", requireAdmin, editCity);

export default router;