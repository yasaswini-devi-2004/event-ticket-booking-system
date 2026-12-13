import pool from "../config/db.js";
import { deletePoster } from "./posterStorage.js";

async function lockPoster(client, publicId) {
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
    [`event-poster:${publicId}`],
  );
}

export async function withPosterReferenceLock(publicId, action, requireTransaction = false) {
  if (!publicId && !requireTransaction) {
    return action(pool);
  }

  const client = await pool.connect();
  let started = false;
  try {
    await client.query("BEGIN");
    started = true;
    if (publicId) await lockPoster(client, publicId);
    const result = await action(client);
    await client.query("COMMIT");
    started = false;
    return result;
  } catch (error) {
    if (started) await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function removeUnusedPoster(publicId, context) {
  try {
    await withPosterReferenceLock(publicId, async (client) => {
      const references = await client.query(
        `SELECT id FROM events
         WHERE poster_public_id = $1 OR strpos(poster_url, '/' || $1 || '.') > 0
         LIMIT 1`,
        [publicId],
      );
      if (references.rows.length === 0) {
        await deletePoster(publicId);
      }
    });
  } catch (error) {
    console.error(`Could not ${context}:`, error);
  }
}
