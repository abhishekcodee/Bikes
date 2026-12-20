import { Router } from 'express';
import fs from 'node:fs';
import { query } from '../db.js';
import { parse, z } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import { filePath } from '../lib/storage.js';

const router = Router();

// Streams a document to its owner or an admin. Files live outside any public directory.
router.get('/:id', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const { rows } = await query(
    `SELECT d.*, a.user_id FROM application_documents d JOIN applications a ON a.id=d.application_id WHERE d.id=$1`,
    [id],
  );
  const d = rows[0];
  if (!d || (req.user.role !== 'admin' && d.user_id !== req.user.id)) throw notFound('Document not found.');
  const p = filePath(d.stored_name);
  if (!fs.existsSync(p)) throw notFound('The file is no longer available.');
  const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
  res.setHeader('Content-Type', d.mime_type);
  res.setHeader('Content-Disposition', `${disposition}; filename="${d.original_name.replace(/"/g, '')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  fs.createReadStream(p).pipe(res);
});

export default router;
