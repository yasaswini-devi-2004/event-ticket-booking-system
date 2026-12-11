// Validates booking requests and returns the booking or history response.
import {
  EventConflictError,
  EventNotFoundError,
} from "../services/eventErrors.js";
import {
  createBooking,
  listUserBookings,
} from "../services/bookingService.js";
import { validateBookingInput } from "../validators/bookingValidation.js";

function handleBookingError(res, error) {
  if (error instanceof EventNotFoundError) {
    return res.status(404).json({ message: error.message });
  }
  if (error instanceof EventConflictError) {
    return res.status(409).json({ message: error.message });
  }

  console.error("Booking request failed:", error);
  return res.status(500).json({ message: "Internal server error" });
}

export async function create(req, res) {
  const { data, error } = validateBookingInput(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const booking = await createBooking(req.user.id, data);
    return res.status(201).json({ booking });
  } catch (serviceError) {
    return handleBookingError(res, serviceError);
  }
}

export async function listMine(req, res) {
  try {
    const bookings = await listUserBookings(req.user.id);
    return res.status(200).json({ bookings });
  } catch (error) {
    return handleBookingError(res, error);
  }
}
