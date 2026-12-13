-- Stores persistent Cloudinary references without storing image data in PostgreSQL.
ALTER TABLE events
  ADD COLUMN poster_url TEXT,
  ADD COLUMN poster_public_id TEXT;
