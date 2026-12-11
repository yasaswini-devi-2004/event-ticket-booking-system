import { Router } from "express";
import {
  create,
  getEvent,
  listEvents,
  remove,
  setAvailability,
  update,
} from "../controllers/eventControllers.js";
import authMiddleware from "../middleware/authMiddleware.js";
import authorizeRole from "../middleware/authorizeRole.js";

const router = Router();

router.get("/", listEvents);
router.get("/:eventId", getEvent);
router.post("/", authMiddleware, authorizeRole("ADMIN"), create);
router.patch(
  "/:eventId/availability",
  authMiddleware,
  authorizeRole("ADMIN"),
  setAvailability,
);
router.patch("/:eventId", authMiddleware, authorizeRole("ADMIN"), update);
router.delete("/:eventId", authMiddleware, authorizeRole("ADMIN"), remove);

export default router;
