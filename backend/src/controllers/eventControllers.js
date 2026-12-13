// Validates event API requests and maps event service results to HTTP responses.
import {
  EventConflictError,
  EventDataConflictError,
  EventNotFoundError,
} from "../services/eventErrors.js";
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  getPublishedEvent,
  listManageableEvents,
  listPublishedEvents,
  searchPublishedEvents,
  setEventAvailability,
  updateEvent,
} from "../services/eventService.js";
import {
  PosterStorageConfigurationError,
  PosterValidationError,
  uploadPoster,
  validatePosterFile,
} from "../services/posterStorage.js";
import { removeUnusedPoster } from "../services/posterReferences.js";
import {
  isValidId,
  validateAddSeatsInput,
  validateAvailabilityInput,
  validateEventInput,
  validateEventSearch,
} from "../validators/eventValidation.js";

function handleEventError(res, error) {
  if (error instanceof PosterStorageConfigurationError) {
    return res.status(503).json({
      message:
        "Poster uploads are unavailable. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the backend.",
    });
  }
  if (error instanceof PosterValidationError) {
    return res.status(error.status).json({ message: error.message });
  }
  if (error instanceof EventNotFoundError) {
    return res.status(404).json({ message: error.message });
  }
  if (error instanceof EventConflictError) {
    return res.status(409).json({ message: error.message });
  }
  if (error instanceof EventDataConflictError) {
    return res.status(400).json({ message: error.message });
  }
  console.error("Event request failed:", error);
  return res.status(500).json({ message: "Internal server error" });
}

export async function uploadEventPoster(req, res) {
  try {
    const mimeType = validatePosterFile(req.body, req.get("content-type"));
    const poster = await uploadPoster(req.body, mimeType);
    return res.status(201).json({ poster });
  } catch (error) {
    return handleEventError(res, error);
  }
}

export async function listEvents(_req, res) {
  try {
    const events = await listPublishedEvents();
    return res.status(200).json({ events });
  } catch (error) {
    return handleEventError(res, error);
  }
}

export async function searchEvents(req, res) {
  const { data, error } = validateEventSearch(req.query);
  if (error) return res.status(400).json({ message: error });
  try {
    return res.status(200).json({ events: await searchPublishedEvents(data) });
  } catch (serviceError) {
    return handleEventError(res, serviceError);
  }
}

export async function listAdminEvents(_req, res) {
  try {
    const events = await listManageableEvents();
    return res.status(200).json({ events });
  } catch (error) {
    return handleEventError(res, error);
  }
}

export async function getEvent(req, res) {
  if (!isValidId(req.params.eventId)) {
    return res.status(400).json({ message: "Invalid event ID" });
  }

  try {
    const event = await getPublishedEvent(req.params.eventId);
    return res.status(200).json({ event });
  } catch (error) {
    return handleEventError(res, error);
  }
}

export async function create(req, res) {
  const { data, error } = validateEventInput(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const event = await createEvent(data);
    return res.status(201).json({ event });
  } catch (serviceError) {
    if (data.poster_public_id) {
      await removeUnusedPoster(
        data.poster_public_id,
        "clean up an unused event poster",
      );
    }
    return handleEventError(res, serviceError);
  }
}

export async function update(req, res) {
  if (!isValidId(req.params.eventId)) {
    return res.status(400).json({ message: "Invalid event ID" });
  }

  const { data, error } = validateEventInput(req.body, { partial: true });
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const event = await updateEvent(req.params.eventId, data);
    return res.status(200).json({ event });
  } catch (serviceError) {
    return handleEventError(res, serviceError);
  }
}

export async function setAvailability(req, res) {
  if (!isValidId(req.params.eventId)) {
    return res.status(400).json({ message: "Invalid event ID" });
  }

  const { data, error } = validateAvailabilityInput(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const event = await setEventAvailability(
      req.params.eventId,
      data.isAvailable,
    );
    return res.status(200).json({ event });
  } catch (serviceError) {
    return handleEventError(res, serviceError);
  }
}

export async function addSeats(req, res) {
  if (!isValidId(req.params.eventId)) {
    return res.status(400).json({ message: "Invalid event ID" });
  }

  const { data, error } = validateAddSeatsInput(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const event = await addEventSeats(req.params.eventId, data.seats);
    return res.status(200).json({ event });
  } catch (serviceError) {
    return handleEventError(res, serviceError);
  }
}

export async function remove(req, res) {
  if (!isValidId(req.params.eventId)) {
    return res.status(400).json({ message: "Invalid event ID" });
  }

  try {
    await deleteEvent(req.params.eventId);
    return res.status(204).end();
  } catch (serviceError) {
    return handleEventError(res, serviceError);
  }
}
