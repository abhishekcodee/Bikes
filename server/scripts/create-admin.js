// Usage: npm run create-admin -- --email admin@example.com --name "Registry Admin" --mobile 9876543210
// The password is read from ADMIN_PASSWORD or prompted interactively; it is never hardcoded.
import readline from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';
import { password as passwordRule } from '../src/lib/validate.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith('--') ? [...acc, [v.slice(2), arr[i + 1]]] : acc), []));
if (!args.email) { console.error('Missing --email'); process.exit(1); }

let pw = process.env.ADMIN_PASSWORD;
if (!pw) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  pw = await rl.question('Admin password: ');
  rl.close();
}
const check = passwordRule.safeParse(pw);
if (!check.success) { console.error(check.error.issues[0].message); process.exit(1); }

const hash = await bcrypt.hash(pw, 12);
const email = args.email.toLowerCase();
const { rows } = await pool.query(
  `INSERT INTO users (full_name, email, mobile, password_hash, date_of_birth, address, city, state, pin_code, role, email_verified)
   VALUES ($1,$2,$3,$4,'1990-01-01','Registry office','—','—','000000','admin',TRUE)
   ON CONFLICT (LOWER(email)) DO UPDATE SET role='admin', password_hash=EXCLUDED.password_hash, email_verified=TRUE,
     is_active=TRUE, token_version=users.token_version+1
   RETURNING id, email`,
  [args.name || 'Registry Admin', email, args.mobile || '9000000000', hash],
);
console.log(`Admin ready: ${rows[0].email}`);
await pool.end();
