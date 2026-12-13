-- Existing bookings were committed immediately and are therefore confirmed.
ALTER TABLE bookings
  ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'CONFIRMED'
  CHECK (status IN ('CONFIRMED', 'CANCELLED'));
