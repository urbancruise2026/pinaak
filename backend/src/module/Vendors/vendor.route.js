import {
  createVendorController,
  getAllVendorsController,
  getVendorByIdController,
  updateVendorController,
  updateVendorStatusController,
  deleteVendorController,
  updateVendorVerificationController,
  getRegionByStateIdController,
  getVendorsMissingFieldsController,
  getVendorMissingFieldsController,
} from "./vendor.controller.js";
import { getAllAccessCitiesController } from "./vendor.controller.js";
import { Router } from "express";

const router = Router();

// Static routes pehle (taki /:id se clash na ho)
router.route("/access-cities").get(getAllAccessCitiesController);
router.get("/missing-fields", getVendorsMissingFieldsController); // <-- add

router.get("/states/:stateId/region", getRegionByStateIdController);
router.route("/").post(createVendorController).get(getAllVendorsController);

router
  .route("/:id")
  .get(getVendorByIdController)
  .put(updateVendorController)
  .delete(deleteVendorController);

router.get("/:id/missing-fields", getVendorMissingFieldsController); // <-- add

router.route("/:id/status").patch(updateVendorStatusController);
router.route("/:id/verification").patch(updateVendorVerificationController);

export default router;
