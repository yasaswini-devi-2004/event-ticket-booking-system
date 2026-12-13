// Exposes public event browsing and ADMIN-only event management routes.
import express, { Router } from "express";
import {
  addSeats,
  create,
  getEvent,
  listAdminEvents,
  listEvents,
  remove,
  searchEvents,
  setAvailability,
  update,
  uploadEventPoster,
} from "../controllers/eventControllers.js";
import { createForEvent } from "../controllers/bookingControllers.js";
import authMiddleware from "../middleware/authMiddleware.js";
import authorizeRole from "../middleware/authorizeRole.js";
import csrfProtection from "../middleware/csrfProtection.js";
import { MAX_POSTER_BYTES } from "../services/posterStorage.js";

const router = Router();
const parsePosterBody = express.raw({
  type: () => true,
  limit: MAX_POSTER_BYTES,
});

function readPosterBody(req, res, next) {
  parsePosterBody(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error.status === 413) {
      return res.status(413).json({
        message: "Poster image must be 5 MB or smaller.",
      });
    }
    return res.status(400).json({ message: "Unable to read the poster image." });
  });
}

router.get("/admin", authMiddleware, authorizeRole("ADMIN"), listAdminEvents);
router.get("/", authMiddleware, listEvents);
router.get("/search", authMiddleware, searchEvents);
router.get("/:eventId", getEvent);
router.post(
  "/poster",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  readPosterBody,
  uploadEventPoster,
);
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
router.post(
  "/:eventId/book",
  authMiddleware,
  csrfProtection,
  authorizeRole("USER"),
  createForEvent,
);
router.patch(
  "/:eventId/availability",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  setAvailability,
);
router.put(
  "/:eventId",
  authMiddleware,
  csrfProtection,
  authorizeRole("ADMIN"),
  update,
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
