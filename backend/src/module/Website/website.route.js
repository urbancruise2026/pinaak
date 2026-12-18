// routes/websiteGac.routes.js

import express from "express";
import { getCaptchaController } from "./captcha.controller.js";

import {
  createTripBookingController,
  createWebsiteGacController,
  getTripBookingsController,
  getWebsiteGacController,
  markTripBookingReadController,
  getPendingEnquiriesController,
  // markWebsiteGacReadController,
  updateWebsiteGacActionController, // 🆕
} from "./website.controller.js";
import { verifyJWT } from "../../middlewares/auth.middleware.js";

const router = express.Router();

router.get("/captcha", getCaptchaController);

router.post("/gac", createWebsiteGacController);
router.get("/gac", verifyJWT, getWebsiteGacController);
// router.patch("/gac/:id/read", markWebsiteGacReadController);
router.patch("/gac/:id/action", verifyJWT, updateWebsiteGacActionController); // 🆕

router.post("/trip-bookings", createTripBookingController);
router.get("/trip-bookings", verifyJWT, getTripBookingsController);
router.patch("/trip-bookings/:id/read", markTripBookingReadController);
router.get("/pending", verifyJWT, getPendingEnquiriesController);

export default router;
