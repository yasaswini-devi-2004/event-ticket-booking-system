import { Router } from "express";
import { create, listMine } from "../controllers/bookingControllers.js";
import authMiddleware from "../middleware/authMiddleware.js";
import authorizeRole from "../middleware/authorizeRole.js";

const router = Router();

router.post("/", authMiddleware, authorizeRole("USER"), create);
router.get("/me", authMiddleware, authorizeRole("USER"), listMine);

export default router;
