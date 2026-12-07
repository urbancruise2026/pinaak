import { Router } from "express";
import { verifyJWT } from "../../middlewares/auth.middleware.js";
import { createDsr, getAllDsr, updateDsr } from "./dsr.controller.js";

const router = Router();

// router.use(verifyJWT);

router.route("/create").post(createDsr);
router.route("/getAll").get(getAllDsr);
router.route("/update/:id").put(updateDsr);
export default router;
