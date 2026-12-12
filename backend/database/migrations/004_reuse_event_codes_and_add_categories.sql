-- Releases event codes after soft deletion and adds supported event categories.
BEGIN;

DROP INDEX IF EXISTS events_event_code_unique;
CREATE UNIQUE INDEX events_event_code_unique
ON events (LOWER(BTRIM(event_code)))
WHERE deleted_at IS NULL;

ALTER TABLE events
  DROP CONSTRAINT IF EXISTS events_category_valid,
  ADD CONSTRAINT events_category_valid
    CHECK (
      category IN (
        'Music',
        'Comedy',
        'Sports',
        'Theatre',
        'Festival',
        'Skit',
        'Workshops',
        'Other'
      )
    );

COMMIT;
