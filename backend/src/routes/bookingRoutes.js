// Restricts ticket booking and booking history routes to authenticated users.
import { Router } from "express";
import { cancel, create, listMine } from "../controllers/bookingControllers.js";
import authMiddleware from "../middleware/authMiddleware.js";
import authorizeRole from "../middleware/authorizeRole.js";
import csrfProtection from "../middleware/csrfProtection.js";

const router = Router();

router.post("/", authMiddleware, csrfProtection, authorizeRole("USER"), create);
router.get("/me", authMiddleware, authorizeRole("USER"), listMine);
router.post("/:id/cancel", authMiddleware, csrfProtection, authorizeRole("USER"), cancel);

export default router;
