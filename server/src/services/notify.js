import { query } from '../db.js';

export async function notify(db, userId, title, body, link = null) {
  await (db || { query }).query(
    `INSERT INTO notifications (user_id, title, body, link) VALUES ($1,$2,$3,$4)`,
    [userId, title, body, link],
  );
}
