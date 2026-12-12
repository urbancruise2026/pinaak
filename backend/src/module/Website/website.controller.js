// controllers/websiteGac.controller.js

import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { verifyMathCaptcha } from "../../utils/mathCaptcha.js"; // 🆕
import {
  createWebsiteGac,
  getAllTripBookings,
  getAllWebsiteGac,
  getWebsiteGacStats,
  updateWebsiteGacAction,
  syncGacReadFromIvr,
} from "./website.model.js";
import {
  createTripBooking,
  getTripBookings,
  markTripBookingRead,
  // markWebsiteGacRead,
} from "./website.service.js";

// ================= CREATE WEBSITE GAC =================
export const createWebsiteGacController = asyncHandler(async (req, res) => {
  const {
    name,
    phone,
    country_code = "+91",
    city,
    captcha_id, // 🆕
    captcha_answer, // 🆕
  } = req.body;

  if (!name || !phone || !city) {
    throw new ApiError(400, "Name, Phone and City are required");
  }

  // 🆕 CAPTCHA verification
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
    city,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, data, "Website GAC submitted successfully"));
});

// ⚠️ Is controller ko apni existing controller file me replace kar do

// ✅ Naya controller — apni controller file me add karo
// (getWebsiteGacStats ko service file se import karna mat bhoolna)

const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const getWebsiteGacController = asyncHandler(async (req, res) => {
  const { city, date, stats_date } = req.query;
  const userCities = req.user?.city_names || [];

  const statsAnchor = isDate(stats_date)
    ? stats_date
    : isDate(date)
      ? date
      : undefined;

  await syncGacReadFromIvr(); // 🆕 pehle IVR se read sync

  const [list, stats] = await Promise.all([
    getAllWebsiteGac(city, userCities, date),
    getWebsiteGacStats(userCities, statsAnchor, 7),
  ]);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        /** @type {GacListPayload} */ ({ list, stats }),
        "Website GAC fetched successfully",
      ),
    );
});

/*
  ✅ Route (apni router file me) — IMPORTANT: "/gac/:id/..." wale routes se PEHLE rakhna

  router.get("/gac/stats", verifyJWT, getWebsiteGacStatsController);

  (middleware wahi lagana jo "/gac" GET route pe lagaya hai)
*/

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
    email,
    country_code,
    trip_message,
    city,
    captcha_id, // 🆕
    captcha_answer, // 🆕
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

  // 🆕 CAPTCHA verification
  const isValid = verifyMathCaptcha(captcha_id, captcha_answer);
  if (!isValid) {
    throw new ApiError(
      400,
      "Captcha is incorrect or expired. Please try again.",
    );
  }

  const booking = await createTripBooking(req.body);

  return res
    .status(201)
    .json(new ApiResponse(201, booking, "Trip booking created successfully"));
});

// ================= GET ALL TRIP BOOKINGS =================

export const getTripBookingsController = asyncHandler(async (req, res) => {
  const { city, date } = req.query;
  const userCities = req.user?.city_names || []; // ["Mumbai", "Thane", ...]

  const bookings = await getAllTripBookings(city, userCities, date);

  return res
    .status(200)
    .json(new ApiResponse(200, bookings, "Trip bookings fetched successfully"));
});

// export const markWebsiteGacReadController = asyncHandler(async (req, res) => {
//   const { id } = req.params;

//   await markWebsiteGacRead(id);

//   return res.status(200).json(new ApiResponse(200, {}, "Lead marked as read"));
// });

export const markTripBookingReadController = asyncHandler(async (req, res) => {
  const { id } = req.params;

  await markTripBookingRead(id);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Trip booking marked as read"));
});

export const updateWebsiteGacActionController = asyncHandler(
  async (req, res) => {
    const { id } = req.params;
    const { action } = req.body;
    const userCities = req.user?.city_names || [];

    if (!id || !action) {
      throw new ApiError(400, "id and action are required");
    }

    const result = await updateWebsiteGacAction(id, action, userCities);

    if (result.affectedRows === 0) {
      throw new ApiError(404, "Record not found or you don't have access");
    }

    return res
      .status(200)
      .json(
        new ApiResponse(200, { id, action }, "Action updated successfully"),
      );
  },
);
