# VANTA Registry — 3D Motorcycle Registration Portal

A full-stack motorcycle registration platform: a cinematic 3D showroom, rider accounts with email OTP,
multi-step registration with secure document upload, a rider dashboard, a registry (admin) console with
document verification, approvals, analytics and Excel/PDF exports, and public application tracking.

```
client/   React 19 + TypeScript + Vite + Tailwind CSS v4 + React Three Fiber + Framer Motion  → Vercel
server/   Node.js + Express 5 REST API + PostgreSQL (pg) + JWT cookie sessions               → Render
```

Nothing in the UI is mocked: every list, count and chart comes from the database, and every button calls
the API. The only seeded content is the showroom catalogue — real motorcycles (Royal Enfield Himalayan 450,
KTM 390 Duke, Royal Enfield Classic 350, Yamaha R15 V4) with manufacturer-published specifications — which
is ordinary website content editable or deletable from **Admin → Motorcycles**. Photos are real, freely
licensed photographs with on-image credits. No users, applications or statistics are seeded.

---

## 1. Architecture

```
Browser ──► Vercel (static SPA) ──/api/* rewrite──► Render (Express API) ──► PostgreSQL
                                                         │
                                                         └──► private upload disk (/var/data/uploads)
                                                         └──► SMTP (email OTP, status emails)
                                                         └──► Twilio (optional SMS OTP)
```

* The SPA calls a relative `/api`. Vercel rewrites it to the API, so the session cookie is first-party
  (`SameSite=Lax`, `HttpOnly`, `Secure`). Locally, Vite proxies `/api` to `localhost:4000`.
* **server/src**
  * `app.js` – middleware chain: helmet → CORS → JSON (100 kB) → cookies → rate limit → origin guard (CSRF) → session loader → routes → error handler
  * `routes/` – `auth`, `me`, `applications`, `documents`, `public` (catalogue, content, tracking, config), `admin`
  * `lib/` – validation (zod), errors, storage (multer + magic-byte checks), mailer, SMS, PDF generation
  * `services/` – OTP issuing/consumption, notifications
  * `migrations/` – plain SQL, applied in order by `scripts/migrate.js` (tracked in `schema_migrations`)
* **client/src**
  * `components/three/` – `ProceduralBike` (placeholder model), `BikeModel` (GLB loader + fallback), `Studio` (lighting), `HeroCanvas`, `Viewer`, `Preview`
  * `components/ui/` – design-system primitives (Button, Field, Status, Timeline, Stepper, Modal, Feedback/skeleton/empty states, Reveal)
  * `components/layout/` – site header/footer, dashboard/admin shell, route guards
  * `pages/` – public, `auth/`, `dashboard/`, `admin/`

## 2. Roles & permissions

| Capability | Guest | Rider (`user`) | Registry officer (`admin`) |
|---|:-:|:-:|:-:|
| Browse showroom, 3D viewer, public tracking (status only, no personal data) | ✓ | ✓ | ✓ |
| Register / verify email / reset password | ✓ | | |
| Submit applications, upload & replace rejected documents | | own | |
| View applications, documents, receipts | | own | all |
| Notifications, profile, change password, mobile OTP | | ✓ | ✓ |
| Verify / reject documents, change application status, remarks | | | ✓ |
| Manage users (activate/deactivate, grant/revoke admin) | | | ✓ (not self) |
| Manage motorcycles catalogue & website content | | | ✓ |
| Analytics, Excel/PDF exports | | | ✓ |

Admins are created only from the command line (`npm run create-admin`) or promoted by another admin.
Role checks happen server-side on every request; the session is re-validated against the database
(`token_version`), so deactivation, role changes and password changes revoke existing sessions.

## 3. Database schema (PostgreSQL)

See `server/migrations/001_init.sql`.

| Table | Purpose |
|---|---|
| `users` | Profile fields, bcrypt hash, role, email/mobile verification flags, `is_active`, `token_version` |
| `otp_codes` | Hashed 6-digit codes per channel (`email`/`mobile`) and purpose (`verify`/`reset`), 10-min expiry, 5 attempts, 60 s resend cooldown |
| `motorcycle_models` | Showroom catalogue: specs, colours (JSONB), body style for the placeholder, optional `model_url` (GLB) |
| `applications` | Unique `application_no` (e.g. `VMR-2026-7KQ2XD`), applicant + vehicle data, status, remarks, registration number, decision metadata. Partial unique index prevents two active applications for one chassis number |
| `application_documents` | Document type, original/stored name, MIME, size, verification state and note |
| `application_events` | Append-only status history (drives timelines, receipts, tracking milestones) |
| `notifications` | Per-user inbox entries created on submission, status changes and document rejections |
| `site_content` | Admin-editable homepage text and support contacts |

**Status workflow** (enforced in `PATCH /api/admin/applications/:id/status`):

```
submitted ──► under_verification ──► verified ──► approved
    └──────────────┴──────────────────┴────────► rejected (remarks required)
```

Moving to `verified` requires every uploaded document to be verified and all required types present.

## 4. Pages

Public: `/` (hero, featured, why, how-it-works, track CTA) · `/motorcycles` · `/motorcycles/:slug` (full 3D viewer) · `/track`
Auth: `/register` (3-step) · `/verify-email` · `/login` · `/forgot-password` · `/reset-password`
Rider: `/dashboard` · `/dashboard/new` (4-step wizard) · `/dashboard/applications[/:id]` · `/dashboard/documents` · `/dashboard/notifications` · `/dashboard/profile`
Admin: `/admin` (analytics) · `/admin/applications[/:id]` · `/admin/users` · `/admin/motorcycles` · `/admin/content` · `/admin/reports`

## 5. Design system

* **Palette** – near-black inks (`#0a0a0b` → `#232328`), hairline borders (`#24242a`), off-white text (`#ededea`), one accent: signal orange `#ff5a1f`. Status colours are used only for status.
* **Type** – Barlow Condensed (display, uppercase), Manrope (body), JetBrains Mono (IDs, labels, specs).
* **Form language** – square corners, 1 px rules, spec-sheet tables, corner ticks, mono eyebrows; no gradients-as-decoration, no glass cards.
* **Motion** – one easing (`cubic-bezier(0.16,1,0.3,1)`), masked headline reveal, scroll reveals once, damped 3D pointer parallax. `prefers-reduced-motion` is respected.
* Tokens live in `client/src/index.css` (`@theme`).

## 6. Photos, 3D models and motion

**No drawn or generated motorcycles are shown.** Every bike on the site is a real photograph, or a real 3D model once one is uploaded.

* **Photos** – each catalogue entry has `image_url` + `image_credit`. Upload in **Admin → Motorcycles → Photo → Upload**
  (JPG/PNG/WebP ≤ 8 MB, checked by file signature), or import freely licensed photos from Wikimedia Commons:
  ```bash
  cd server
  npm run fetch-photos -- --list x "KTM 390 Duke"                     # candidates (CC0 / PD / CC BY / CC BY-SA only)
  npm run fetch-photos -- --set ktm-390-duke "File:Some photo.jpg"   # download, resize to 2000 px, attach with credit
  npm run photos:bundle                                              # fetch the curated set in scripts/catalogue-photos.json
                                                                     # into client/public/images/bikes (commit them; seed picks them up)
  ```
  Set `WIKIMEDIA_CONTACT` (a URL or email) as Wikimedia's API etiquette asks; anonymous bulk clients get rate-limited.
  Credits ("photographer / Wikimedia Commons, licence") are displayed on every image, as the licences require.
  The four catalogue photos shipped in `client/public/images/bikes/` are from **Pexels** (Pexels License: free for commercial use,
  no attribution required, credited anyway). Sources are listed in `client/public/images/bikes/credits.json`. To swap one, replace the file
  (or upload in admin). Note: the KTM shot shows the previous-generation 390 Duke; replace it with a current-generation photo when you have one.
  Bikes without an image show a typographic placeholder that says "Photo coming soon", never a fake picture.
* **3D models** – upload a licensed binary glTF (`.glb`, ≤ 40 MB) in **Admin → Motorcycles → 3D model → Upload .GLB**. The
  motorcycle page then offers a **3D viewer** (orbit, zoom, front/side/rear/top, auto-rotate, live paint). `BikeModel` auto-scales the asset,
  sits it on the floor and recolours materials named `paint`, `body`, `tank`, `fairing`, `livery` or `color`. Good sources: manufacturer
  press kits, Sketchfab (check the licence; CC BY needs credit), CGTrader/TurboSquid (paid). Prefer Draco/Meshopt-compressed files under ~10 MB.
* **Video** – the hero plays real riding footage (`client/public/videos/hero-ride.mp4`, 1080p ≈ 8 MB; `hero-ride-sm.mp4` 480p ≈ 1.7 MB
  for screens under 768 px). The tracking section plays `rider.mp4`. All are Pexels clips, trimmed, muted and H.264 with faststart;
  see `client/public/videos/CREDITS.md`. `BgVideo` shows only the poster frame when reduced motion or Data Saver is on, and pauses
  videos that are off-screen. To replace a clip, keep it short (≤ 10 s), muted and loopable, then re-encode, e.g.
  `ffmpeg -i in.mp4 -t 10 -an -vf scale=1920:-2 -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart hero-ride.mp4`.
* **Hero 3D** – a floating, mouse- and scroll-reactive 3D registration plate and documents (`HeroScene.tsx`), rendered on a transparent
  canvas over the hero footage. Its textures are drawn on a canvas at runtime, so there are no extra downloads.
* **Motion** – Framer Motion for scroll-linked transforms (hero parallax, horizontal showroom, sticky process story, clip-reveal images),
  masked text reveals, counters, magnetic buttons, page transitions and a first-visit preloader. Lenis provides inertial smooth scrolling on
  mouse/trackpad only. Touch devices keep native scrolling, and `prefers-reduced-motion` turns smooth scrolling and the custom cursor off.
  GSAP was not added: Framer Motion already covers the same scroll effects, so a second animation library would only add weight.

## 7. Local setup

Requirements: Node 20+ (22 recommended), PostgreSQL 14+.

```bash
# database
createuser -P moto          # password: moto (or anything — match DATABASE_URL)
createdb -O moto moto

# API
cd server
cp .env.example .env        # edit DATABASE_URL; JWT_SECRET may stay empty in development only
npm install
npm run migrate
npm run seed                # optional: showroom catalogue
ADMIN_PASSWORD='ChooseAStr0ngOne' npm run create-admin -- --email you@example.com --name "Your Name"
npm run dev                 # http://localhost:4000

# Web (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Without SMTP configured in development, OTP codes and status emails are **printed in the API console**
(`[dev-mail] …`). In production the server refuses to pretend: email endpoints return 503 until SMTP is set.

## 8. Deployment

1. **Database** – create a hosted PostgreSQL (Render Postgres, Neon, Supabase…). Copy its connection string.
   *The brief mentions “MySQL-compatible”; this build targets PostgreSQL (also allowed by the brief), which hosted providers offer on free tiers.*
2. **API on Render** – “New → Blueprint” with `render.yaml`, or a Web Service with root `server`, build `npm ci`, start `npm start`.
   Set `DATABASE_URL`, `DATABASE_SSL=true`, `CLIENT_ORIGIN=https://<your-vercel-domain>`, SMTP variables.
   `MIGRATE_ON_START=true` applies migrations on boot. Attach a persistent disk and set `UPLOAD_DIR` to it (uploaded documents are lost on redeploy without one).
   Then run `npm run create-admin` from the Render shell.
3. **Web on Vercel** – import the repo with root directory `client`. Edit `client/vercel.json` and replace
   `YOUR-RENDER-SERVICE.onrender.com` with your API host. Leave `VITE_API_URL` empty.

## 9. Security controls

* bcrypt (cost 12) password hashing; constant-time login for unknown emails; password policy (10+ chars, mixed case, digit)
* JWT in `HttpOnly` cookie, server-side revocation via `token_version`, 12 h expiry
* CSRF: `SameSite` cookie + Origin/Sec-Fetch-Site guard on all state-changing requests
* Rate limits: global API, auth/OTP endpoints, public tracking
* zod validation and control-character stripping on every input; parameterised SQL everywhere; escaped `LIKE` patterns
* Uploads: PDF/JPG/PNG only, verified by MIME **and** file signature, 5 MB each, random stored names, `0600` permissions, outside any public folder; served only to owner/admin with `nosniff`, `no-store` and a sandboxed CSP
* OTPs hashed, single-use, expiring, attempt-limited, with resend cooldown; forgot-password responses do not reveal whether an account exists
* Public tracking exposes no personal data; API responses never include hashes or tokens; generic 500 messages
* helmet security headers, JSON body limit, `x-powered-by` disabled

## 10. API reference (summary)

```
GET  /api/health                     GET  /api/config        GET /api/content
GET  /api/motorcycles[?featured=1]   GET  /api/motorcycles/:slug
GET  /api/track/:applicationNo
POST /api/auth/register | verify-email | resend-email-otp | login | logout | forgot-password | reset-password
POST /api/auth/change-password | mobile-otp | verify-mobile          GET /api/auth/me
GET|PUT /api/me/profile   GET /api/me/documents   GET /api/me/notifications   POST /api/me/notifications/:id/read | read-all
POST /api/applications (multipart: fields + doc_invoice, doc_identity, doc_address, doc_photo, doc_insurance, doc_other[≤3])
GET  /api/applications[?status=]   GET /api/applications/:id   GET /api/applications/:id/receipt (PDF)
POST /api/applications/:id/documents (replace a rejected document)
GET  /api/documents/:id[?inline=1]
GET  /api/admin/stats   GET /api/admin/applications   PATCH /api/admin/applications/:id/status   PATCH /api/admin/documents/:id
GET  /api/admin/users   PATCH /api/admin/users/:id
GET|POST /api/admin/motorcycles   PUT|DELETE /api/admin/motorcycles/:id   PUT /api/admin/content
GET  /api/admin/reports/applications.xlsx | applications.pdf | users.xlsx   (filters: status, from, to, q)
```

## 11. Known limitations / next steps

* Uploaded files are stored on the API's disk. For multi-instance scaling, swap `lib/storage.js` for S3/R2/Blob (the interface is three functions).
* Email delivery requires your SMTP provider; SMS requires a Twilio account (other providers: replace `lib/sms.js`).
* No automated test suite yet; the flows were verified end-to-end against a local PostgreSQL with a headless browser.
