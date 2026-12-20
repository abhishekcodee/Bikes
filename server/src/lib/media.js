import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';
import { badRequest } from './errors.js';

await fs.mkdir(config.mediaDir, { recursive: true });

const KINDS = {
  image: {
    maxMb: 8,
    types: {
      'image/jpeg': { ext: 'jpg', magic: [0xff, 0xd8, 0xff] },
      'image/png': { ext: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
      'image/webp': { ext: 'webp', magic: [0x52, 0x49, 0x46, 0x46], magic2: [8, [0x57, 0x45, 0x42, 0x50]] },
    },
  },
  model: {
    maxMb: config.maxModelMb,
    // Browsers report GLB as model/gltf-binary or application/octet-stream; the signature is what counts.
    types: { glb: { ext: 'glb', magic: [0x67, 0x6c, 0x54, 0x46] } },
  },
};

export const mediaUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxModelMb * 1024 * 1024, files: 1 } });

/** Validates by file signature (never trusting the extension) and writes to the public media dir. */
export async function saveMedia(file, kind) {
  if (!file) throw badRequest('Choose a file to upload.');
  const spec = KINDS[kind];
  const head = file.buffer;
  const match = Object.values(spec.types).find((t) =>
    t.magic.every((b, i) => head[i] === b) && (!t.magic2 || t.magic2[1].every((b, i) => head[t.magic2[0] + i] === b)));
  if (!match) throw badRequest(kind === 'model' ? 'Upload a binary glTF (.glb) file.' : 'Upload a JPG, PNG or WebP image.');
  if (file.size > spec.maxMb * 1024 * 1024) throw badRequest(`The file must be ${spec.maxMb} MB or smaller.`);
  const name = `${kind}-${crypto.randomUUID()}.${match.ext}`;
  await fs.writeFile(path.join(config.mediaDir, name), file.buffer, { mode: 0o644 });
  return `/api/media/${name}`;
}

/** Deletes a previously uploaded media file if the URL points at our media store. */
export async function removeMedia(url) {
  if (!url || !url.startsWith('/api/media/')) return;
  await fs.rm(path.join(config.mediaDir, path.basename(url)), { force: true });
}
