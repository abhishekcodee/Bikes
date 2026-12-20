import { Router } from 'express';
import { query } from '../db.js';
import { parse, z, text, mobile, pinCode } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import { USER_COLUMNS, publicUser } from '../lib/users.js';
import { serializeDoc } from '../lib/applications.js';

const router = Router();

router.get('/profile', async (req, res) => {
  const { rows } = await query(`SELECT ${USER_COLUMNS} FROM users WHERE id=$1`, [req.user.id]);
  res.json({ user: publicUser(rows[0]) });
});

router.put('/profile', async (req, res) => {
  const d = parse(z.object({
    fullName: text(2, 120),
    mobile,
    address: text(5, 300),
    city: text(2, 80),
    state: text(2, 80),
    pinCode,
  }), req.body);
  const { rows } = await query(
    `UPDATE users SET full_name=$1,
       mobile_verified = CASE WHEN mobile=$2 THEN mobile_verified ELSE FALSE END,
       mobile=$2, address=$3, city=$4, state=$5, pin_code=$6, updated_at=now()
     WHERE id=$7 RETURNING ${USER_COLUMNS}`,
    [d.fullName, d.mobile, d.address, d.city, d.state, d.pinCode, req.user.id],
  );
  res.json({ message: 'Profile updated.', user: publicUser(rows[0]) });
});

router.get('/documents', async (req, res) => {
  const { rows } = await query(
    `SELECT d.id, d.doc_type, d.original_name, d.mime_type, d.size_bytes, d.verification, d.note, d.verified_at, d.created_at,
            a.id AS application_id, a.application_no
     FROM application_documents d JOIN applications a ON a.id=d.application_id
     WHERE a.user_id=$1 ORDER BY d.created_at DESC`, [req.user.id]);
  res.json({ documents: rows.map((r) => ({ ...serializeDoc(r), applicationId: r.application_id, applicationNo: r.application_no })) });
});

router.get('/notifications', async (req, res) => {
  const { rows } = await query(
    `SELECT id, title, body, link, read_at, created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [req.user.id],
  );
  const unread = rows.filter((r) => !r.read_at).length;
  res.json({ notifications: rows, unread });
});

router.post('/notifications/read-all', async (req, res) => {
  await query(`UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL`, [req.user.id]);
  res.json({ message: 'All notifications marked as read.' });
});

router.post('/notifications/:id/read', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const r = await query(`UPDATE notifications SET read_at=COALESCE(read_at, now()) WHERE id=$1 AND user_id=$2`, [id, req.user.id]);
  if (!r.rowCount) throw notFound('Notification not found.');
  res.json({ ok: true });
});

export default router;
