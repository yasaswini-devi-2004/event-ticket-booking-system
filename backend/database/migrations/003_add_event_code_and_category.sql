-- Adds unique event codes and supported categories to existing event records.
BEGIN;

ALTER TABLE events
  ADD COLUMN event_code VARCHAR(50),
  ADD COLUMN category VARCHAR(50);

UPDATE events
SET event_code = 'EVT-' || LPAD(id::TEXT, 6, '0'),
    category = 'Other';

ALTER TABLE events
  ALTER COLUMN event_code SET NOT NULL,
  ALTER COLUMN category SET NOT NULL,
  ADD CONSTRAINT events_event_code_not_blank
    CHECK (LENGTH(BTRIM(event_code)) > 0),
  ADD CONSTRAINT events_category_valid
    CHECK (category IN ('Music', 'Comedy', 'Sports', 'Theatre', 'Festival', 'Other'));

CREATE UNIQUE INDEX events_event_code_unique
ON events (LOWER(BTRIM(event_code)));

COMMIT;
