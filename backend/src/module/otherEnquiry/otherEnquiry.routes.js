import { Router } from "express";
import { verifyJWT } from "../../middlewares/auth.middleware.js";
import {
  createOtherEnquiryController,
  listOtherEnquiriesController,
  getOtherEnquiryController,
  updateOtherEnquiryController,
  completeOtherEnquiryController 
} from "./otherEnquiry.controller.js";

const router = Router();

router.use(verifyJWT);

router.route("/").post(createOtherEnquiryController);
router.route("/").get(listOtherEnquiriesController);
router.route("/:id").get(getOtherEnquiryController);
router.route("/:id").put(updateOtherEnquiryController);
router.route("/:id/complete").patch(completeOtherEnquiryController);

export default router;