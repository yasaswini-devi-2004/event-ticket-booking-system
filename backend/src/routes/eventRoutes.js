// Exposes public event browsing and ADMIN-only event management routes.
import { Router } from "express";
import {
  addSeats,
  create,
  getEvent,
  listAdminEvents,
  listEvents,
  remove,
  setAvailability,
  update,
} from "../controllers/eventControllers.js";
import authMiddleware from "../middleware/authMiddleware.js";
import authorizeRole from "../middleware/authorizeRole.js";
import csrfProtection from "../middleware/csrfProtection.js";

const router = Router();

router.get("/admin", authMiddleware, authorizeRole("ADMIN"), listAdminEvents);
router.get("/", listEvents);
router.get("/:eventId", getEvent);
router.post(
  "/",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  create,
);
router.post(
  "/:eventId/add-seats",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  addSeats,
);
router.patch(
  "/:eventId/availability",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  setAvailability,
);
router.patch(
  "/:eventId",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  update,
);
router.delete(
  "/:eventId",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  remove,
);

export default router;
