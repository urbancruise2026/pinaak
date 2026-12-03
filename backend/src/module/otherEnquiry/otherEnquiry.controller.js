import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  ACTIONS,
  CALL_TYPES,
  getOtherEnquiries,
  getOtherEnquiryById,
  insertOtherEnquiry,
  updateOtherEnquiry,
  markOtherEnquiryComplete
} from "./otherEnquiry.model.js";

// Same normalisation idea as the frontend Navbar
const normalizeRole = (role) => {
  const v = String(role ?? "")
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  const map = {
    "super admin": "superadmin",
    superadmin: "superadmin",
    "team leader sales": "team leader-sales",
    "pre sales executive": "pre-sales executive",
  };
  return map[v] ?? v;
};

// Who can submit the form (same roles as the "New Lead" button)
const CREATE_ROLES = [
  "superadmin",
  "manager",
  "city manager",
  "team leader",
  "team leader-sales",
  "pre-sales executive",
  "seo executive",
];

// Who can see / edit the table (managers, TLs, admins only)
const VIEW_ROLES = [
  "superadmin",
  "admin",
  "manager",
  "city manager",
  "team leader",
  "team leader-sales",
];

const getRole = (req) => normalizeRole(req.user?.role_name ?? req.user?.access_role);

const requireRole = (req, allowed) => {
  if (!allowed.includes(getRole(req))) {
    throw new ApiError(403, "You are not allowed to perform this action");
  }
};

const validate = (data) => {
  if (!data.firstName?.trim()) throw new ApiError(400, "First name is required");
  if (!data.phone?.trim()) throw new ApiError(400, "Phone number is required");
  if (!CALL_TYPES.includes(data.callType)) {
    throw new ApiError(400, "Invalid type of call");
  }
  if (data.callType === "OTHER" && !data.callTypeOther?.trim()) {
    throw new ApiError(400, "Please specify the type of call");
  }
  if (!data.purpose?.trim()) throw new ApiError(400, "Purpose of call is required");
  if (!ACTIONS.includes(data.action)) throw new ApiError(400, "Invalid action");
  if (data.action === "OTHER" && !data.actionOther?.trim()) {
    throw new ApiError(400, "Please specify the action");
  }
};


export const createOtherEnquiryController = asyncHandler(async (req, res) => {
  requireRole(req, CREATE_ROLES);
  validate(req.body);
  const enquiry = await insertOtherEnquiry(req.body, req.user?.id);
  return res
    .status(201)
    .json(new ApiResponse(201, enquiry, "Enquiry saved successfully"));
});

export const listOtherEnquiriesController = asyncHandler(async (req, res) => {
  requireRole(req, VIEW_ROLES);
  const data = await getOtherEnquiries({
    page: req.query.page,
    limit: 50,
    search: req.query.search || "",
    callType: req.query.callType || "",
    action: req.query.action || "",
    month: req.query.month || null,
    year: req.query.year || null,
  });
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Enquiries fetched successfully"));
});

export const getOtherEnquiryController = asyncHandler(async (req, res) => {
  requireRole(req, VIEW_ROLES);
  const enquiry = await getOtherEnquiryById(req.params.id);
  if (!enquiry) throw new ApiError(404, "Enquiry not found");
  return res.status(200).json(new ApiResponse(200, enquiry, "Enquiry fetched"));
});

export const updateOtherEnquiryController = asyncHandler(async (req, res) => {
  requireRole(req, VIEW_ROLES);
  validate(req.body);
  const enquiry = await updateOtherEnquiry(req.params.id, req.body, req.user?.id);
  if (!enquiry) throw new ApiError(404, "Enquiry not found");
  return res
    .status(200)
    .json(new ApiResponse(200, enquiry, "Enquiry updated successfully"));
});
const validateExtras = (data) => {
  if (
    data.callType === "VENDOR" &&
    data.vendorContactNo &&
    !/^[0-9+\-\s()]{6,20}$/.test(String(data.vendorContactNo).trim())
  ) {
    throw new ApiError(400, "Invalid vendor contact number");
  }
  if (
    data.callType === "VENDOR" &&
    data.vehicles !== undefined &&
    data.vehicles !== null &&
    !Array.isArray(data.vehicles)
  ) {
    throw new ApiError(400, "Vehicle details must be a list");
  }
  if (
    data.callType === "SERVICES" &&
    data.tripDate &&
    !/^\d{4}-\d{2}-\d{2}$/.test(String(data.tripDate).trim())
  ) {
    throw new ApiError(400, "Invalid trip date");
  }
};

export const completeOtherEnquiryController = asyncHandler(async (req, res) => {
  requireRole(req, VIEW_ROLES);
  const { updated, enquiry } = await markOtherEnquiryComplete(req.params.id, req.user?.id);
  if (!enquiry) throw new ApiError(404, "Enquiry not found");
  return res
    .status(200)
    .json(new ApiResponse(200, enquiry, updated ? "Marked as complete" : "Already completed"));
});

