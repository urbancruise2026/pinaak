import { asyncHandler } from "../../utils/asyncHandler.js"; // 👈 apna path
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import {
  getDsrByLeadId,
  createDsrModel,
  getAllDsrModel,
  getDsrById,
  updateDsrModel,
} from "./dsr.model.js";

const createDsr = asyncHandler(async (req, res) => {
  const payload = req.body;

  const { leadId, customerId, dsrDate, bookingId, tripStartDate, tripEndDate } =
    payload;

  if (!leadId || !customerId || !dsrDate) {
    throw new ApiError(400, "leadId, customerId, dsrDate are required");
  }

  // DB me ye columns NOT NULL hain
  if (!bookingId || !tripStartDate || !tripEndDate) {
    throw new ApiError(
      400,
      "bookingId, tripStartDate, tripEndDate are required",
    );
  }

  const existingDsr = await getDsrByLeadId(leadId);
  if (existingDsr) {
    throw new ApiError(409, "DSR already exists for this lead");
  }

  const result = await createDsrModel(payload);

  return res
    .status(201)
    .json(new ApiResponse(201, result, "DSR created successfully"));
});

// GET /getAll?page=1&limit=10&search=ABC&dateFrom=2026-12-01&dateTo=2026-12-31
const getAllDsr = asyncHandler(async (req, res) => {
  const { page, limit, search, dateFrom, dateTo } = req.query;

  const result = await getAllDsrModel({
    page,
    limit,
    search,
    dateFrom,
    dateTo,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, result, "DSR list fetched successfully"));
});

// PUT /update/:id  (body = create wala payload)
const updateDsr = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const payload = req.body;

  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, "Valid DSR id is required");
  }

  const { dsrDate, bookingId, tripStartDate, tripEndDate } = payload;

  if (!dsrDate || !bookingId || !tripStartDate || !tripEndDate) {
    throw new ApiError(
      400,
      "dsrDate, bookingId, tripStartDate, tripEndDate are required",
    );
  }

  const existingDsr = await getDsrById(id);
  if (!existingDsr) {
    throw new ApiError(404, "DSR not found");
  }

  const result = await updateDsrModel(id, payload);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "DSR updated successfully"));
});

export { createDsr, getAllDsr, updateDsr };
