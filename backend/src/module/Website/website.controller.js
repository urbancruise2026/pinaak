// controllers/websiteGac.controller.js

import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { verifyMathCaptcha } from "../../utils/mathCaptcha.js";
import { emitWebsiteEnquiry } from "../../socket/events/website.socket.js";
import {
  createWebsiteGac,
  getAllTripBookings,
  getAllWebsiteGac,
  getWebsiteGacStats,
  getPendingEnquiries,
  updateWebsiteGacAction,
  syncGacReadFromIvr,
  toStoredCity,
} from "./website.model.js";
import {
  createTripBooking,
  markTripBookingRead,
} from "./website.service.js";

// ================= ADMIN CHECK =================
// Frontend (lib/roles.ts) jaisa hi: role_name pehle, nahi to access_role.
// "Super Admin" / "super_admin" / "admin" -> admin (sab cities dikhengi)
const ADMIN_ROLES = ["superadmin", "admin"];

const isAdminUser = (user) => {
  const raw = String(user?.role_name ?? "").trim() || user?.access_role;
  const role = String(raw ?? "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return ADMIN_ROLES.includes(role);
};

const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

// ================= CREATE WEBSITE GAC =================
export const createWebsiteGacController = asyncHandler(async (req, res) => {
  const {
    name,
    phone,
    country_code = "+91",
    city,
    captcha_id,
    captcha_answer,
  } = req.body;

  if (!name || !phone || !city) {
    throw new ApiError(400, "Name, Phone and City are required");
  }

  const isValid = verifyMathCaptcha(captcha_id, captcha_answer);
  if (!isValid) {
    throw new ApiError(
      400,
      "Captcha is incorrect or expired. Please try again.",
    );
  }

  const data = await createWebsiteGac({
    name,
    phone,
    country_code,
    city: toStoredCity(city),
  });

  // 🔔 realtime popup (fail ho to bhi request fail nahi hoti)
  emitWebsiteEnquiry("GAC", data);

  return res
    .status(201)
    .json(new ApiResponse(201, data, "Website GAC submitted successfully"));
});

// ================= GET WEBSITE GAC (list + stats) =================

export const getWebsiteGacController = asyncHandler(async (req, res) => {
  const { city, date, stats_date } = req.query;
  const userCities = req.user?.city_names || [];
  const isAdmin = isAdminUser(req.user);

  const statsAnchor = isDate(stats_date)
    ? stats_date
    : isDate(date)
      ? date
      : undefined;

  await syncGacReadFromIvr(); // pehle IVR se read sync

  const [list, stats] = await Promise.all([
    getAllWebsiteGac(city, userCities, date, isAdmin),
    getWebsiteGacStats(userCities, statsAnchor, 7, isAdmin),
  ]);

  return res
    .status(200)
    .json(
      new ApiResponse(200, { list, stats }, "Website GAC fetched successfully"),
    );
});

// ================= PENDING / UNREAD (reminder popup) =================

export const getPendingEnquiriesController = asyncHandler(async (req, res) => {
  // GAC ka unread IVR se decide hota hai, isliye pehle sync
  await syncGacReadFromIvr();

  const data = await getPendingEnquiries(
    req.user?.city_names || [],
    isAdminUser(req.user),
  );

  return res
    .status(200)
    .json(new ApiResponse(200, data, "Pending enquiries fetched"));
});

// ================= CREATE TRIP BOOKING =================

export const createTripBookingController = asyncHandler(async (req, res) => {
  const {
    pickup_address,
    pickup_date,
    drop_address,
    drop_date,
    travel_itinerary,
    passengers,
    baggages,
    vehicle_category,
    vehicle_model,
    full_name,
    phone,
    country_code,
    city,
    captcha_id,
    captcha_answer,
  } = req.body;

  if (
    !pickup_address ||
    !pickup_date ||
    !drop_address ||
    !drop_date ||
    !travel_itinerary ||
    !passengers ||
    !baggages ||
    !vehicle_category ||
    !vehicle_model ||
    !full_name ||
    !phone ||
    !city
  ) {
    throw new ApiError(400, "Please fill all required fields");
  }

  const isValid = verifyMathCaptcha(captcha_id, captcha_answer);
  if (!isValid) {
    throw new ApiError(
      400,
      "Captcha is incorrect or expired. Please try again.",
    );
  }

  // city model me bhi normalize hoti hai ("India" -> "global"), yahan response/socket ke liye
  const storedCity = toStoredCity(city);

  // createTripBooking => { id, ...data }
  const booking = await createTripBooking({ ...req.body, city: storedCity });

  // 🔔 realtime popup
  emitWebsiteEnquiry("GAQ", {
    id: booking.id,
    name: full_name,
    phone,
    country_code,
    city: storedCity,
    pickup_address,
    drop_address,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, booking, "Trip booking created successfully"));
});

// ================= GET ALL TRIP BOOKINGS =================

export const getTripBookingsController = asyncHandler(async (req, res) => {
  const { city, date } = req.query;
  const userCities = req.user?.city_names || [];

  const bookings = await getAllTripBookings(
    city,
    userCities,
    date,
    isAdminUser(req.user),
  );

  return res
    .status(200)
    .json(new ApiResponse(200, bookings, "Trip bookings fetched successfully"));
});

export const markTripBookingReadController = asyncHandler(async (req, res) => {
  const { id } = req.params;

  await markTripBookingRead(id);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Trip booking marked as read"));
});

// ================= UPDATE GAC ACTION =================

export const updateWebsiteGacActionController = asyncHandler(
  async (req, res) => {
    const { id } = req.params;
    const { action } = req.body;
    const userCities = req.user?.city_names || [];

    if (!id || !action) {
      throw new ApiError(400, "id and action are required");
    }

    const result = await updateWebsiteGacAction(
      id,
      action,
      userCities,
      isAdminUser(req.user),
    );

    if (result.affectedRows === 0) {
      throw new ApiError(404, "Record not found or you don't have access");
    }

   return res.status(200).json(
  new ApiResponse(
    200,
    { id, action, is_read: result.is_read },
    "Action updated successfully",
  ),
);
  },
);