# VANTA — Motorcycle Registration, Rental & Marketplace Platform

A full-stack motorcycle platform with three parts:

1. **Registration** – multi-step applications with secure document upload, a registry (admin) console with
   document verification, approvals, analytics and Excel/PDF exports, and public application tracking.
2. **Rentals** – owners list bikes (photos, prices, deposit, availability, pickup point), riders search by
   city/dates, get a live quote and request a booking; hosts accept, hand over and settle the deposit;
   online payments via Razorpay once configured; invoices, refunds, disputes and admin oversight.
3. **Marketplace** – the cinematic catalogue of real motorcycles (`/motorcycles`), linked to rental listings
   of the same model.

```
client/   React 19 + TypeScript + Vite + Tailwind CSS v4 + React Three Fiber + Framer Motion  → Vercel
server/   Node.js + Express 5 REST API + PostgreSQL (pg) + JWT cookie sessions               → Render
```

Nothing in the UI is mocked: every list, count and chart comes from the database, and every button calls
the API. The only seeded content is the showroom catalogue — real motorcycles (Royal Enfield Himalayan 450,
KTM 390 Duke, Royal Enfield Classic 350, Yamaha R15 V4) with manufacturer-published specifications — which
is ordinary website content editable or deletable from **Admin → Motorcycles**. Photos are real, freely
licensed photographs with on-image credits. No users, applications, rental listings, bookings, payments or
statistics are seeded: the rental pages show honest empty states until real hosts list real bikes.

---

## 1. Architecture

```
Browser ──► Vercel (static SPA) ──/api/* rewrite──► Render (Express API) ──► PostgreSQL
                                                         │
                                                         └──► private upload disk (/var/data/uploads)
                                                         └──► SMTP (email OTP, status emails)
                                                         └──► Twilio (optional SMS OTP)
                                                         └──► Razorpay (optional rental payments, webhooks)
```

* The SPA calls a relative `/api`. Vercel rewrites it to the API, so the session cookie is first-party
  (`SameSite=Lax`, `HttpOnly`, `Secure`). Locally, Vite proxies `/api` to `localhost:4000`.
* **server/src**
  * `app.js` – middleware chain: helmet → CORS → JSON (100 kB) → cookies → rate limit → origin guard (CSRF) → session loader → routes → error handler
  * `routes/` – `auth`, `me`, `applications`, `documents`, `public` (catalogue, content, tracking, config), `admin`,
    `rentals` (public search/quote), `host` (listings, photos, blocked dates, earnings), `bookings` (lifecycle, payments,
    invoices, disputes), `admin-rentals`, `payments-webhook` (Razorpay, raw body)
  * `lib/` – validation (zod), errors, storage (multer + magic-byte checks), mailer, SMS, PDF generation,
    `rentals.js` (pricing, availability, serializers, expiry sweeper, refunds), `razorpay.js` (gateway client + signatures)
  * `services/` – OTP issuing/consumption, notifications
  * `migrations/` – plain SQL, applied in order by `scripts/migrate.js` (tracked in `schema_migrations`)
* **client/src**
  * `components/three/` – `HeroScene` (3D registration plate + documents), `BikeModel` (licensed GLB loader), `Studio` (lighting), `Viewer`
  * `components/ui/` – design-system primitives (Button, Field, Status, Timeline, Stepper, Modal, Feedback/skeleton/empty states, Reveal)
  * `components/layout/` – site header/footer, dashboard/admin shell, route guards
  * `components/rentals/` – tilt/photo-scrub listing card, availability calendar, status badges, booking rows
  * `pages/` – public, `rent/` (browse, bike page, host landing), `rentals/` (rider bookings, payments, shared booking page),
    `host/` (overview, listings, editor, requests), `auth/`, `dashboard/`, `admin/` (+ `admin/rentals/`)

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
| Browse rental listings, live quotes, availability | ✓ | ✓ | ✓ |
| Request / cancel bookings, pay, invoices, disputes | | own | |
| List bikes (host profile), accept/decline, handover, return, deposit settlement | | own bikes | |
| Approve/reject listings, monitor bookings, cancel, refund, resolve disputes, rental analytics | | | ✓ |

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
Rentals (public): `/rent` (search + filters) · `/rent/:id` (gallery, specs, host, calendar, booking panel) · `/host` (list your bike)
Rentals (rider): `/dashboard/rentals[/:id]` · `/dashboard/payments` — Hosting: `/dashboard/host` · `/dashboard/host/bikes[/new|/:id]` · `/dashboard/host/bookings[/:id]`
Rentals (admin): `/admin/rentals` · `/admin/rentals/listings` · `/admin/rentals/bookings[/:id]` · `/admin/rentals/disputes` · `/admin/rentals/hosts`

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

## 7. Bike rentals

### Data model (`server/migrations/003_rentals.sql`)

| Table | Purpose |
|---|---|
| `host_profiles` | A user becomes a host by creating one: public name, individual/business, about |
| `rental_bikes` | Listing: specs, category (sports/cruiser/adventure/scooter/commuter), registration number (private), city/area (public) + pickup address (private), hourly/daily/weekly price, deposit, km limit, minimum hours, availability window, review status, pause flag. Optional links to a catalogue model and to an approved VANTA registration ("Registry verified") |
| `rental_bike_images` | Up to 10 photos per listing, ordered (first = cover); magic-byte checked |
| `rental_blackouts` | Periods the host blocked (service, personal use) |
| `rental_bookings` | Unique `booking_no` (`VRB-2026-XXXXXX`), window, status, payment mode, a price snapshot (lines, rental, fee, deposit, total, commission), licence number, notes, deposit deduction + reason, lifecycle timestamps |
| `rental_booking_events` | Append-only timeline |
| `rental_payments` | One row per gateway order or per offline collection recorded by the host |
| `rental_refunds` | Refunds per payment: cancellation, deposit, dispute, admin; gateway status (`pending`/`processed`/`failed`) or `recorded` for offline |
| `rental_disputes` | Raised by rider or host; reviewed and resolved by admin |

**Platform fleet.** Admins can rent out bikes the platform owns from *Admin → Our rental fleet*. It reuses the host
screens (profile, listings, photos, requests, handover, return); an admin-owned listing goes live as soon as it has a
photo, without the review queue, and on its bookings the admin acts as the host.

### Booking lifecycle

```
requested ──host accepts──► accepted (pay online within RENTAL_PAYMENT_WINDOW_HOURS) ──paid──► confirmed ──handover──► active ──return──► completed
    │                       └──────────── gateway not configured: accept goes straight to confirmed (pay at pickup)
    ├─► rejected (host, reason required) · cancelled (rider/host/admin) · expired (no answer before pickup / unpaid in time)
```

* **No double booking.** A PostgreSQL exclusion constraint (`btree_gist`, `tstzrange && `) rejects two `accepted/confirmed/active`
  bookings of the same bike that overlap, whatever the application does. On top, accepts and new requests lock the bike row,
  availability is re-checked server-side (listing state, window, holding bookings, blackouts), and overlapping requests from
  other riders are declined automatically when one is accepted. Requests themselves do not hold the bike.
* **Pricing** is computed on the server: cheapest mix of week/day/hour rates (leftover hours ≤ one day, leftover days ≤ one week),
  minimum hours applied, optional service fee (`RENTAL_SERVICE_FEE_PCT`) on top, platform commission (`RENTAL_COMMISSION_PCT`) taken
  from the host's share. The quote is snapshotted on the booking.
* **Privacy.** The public sees city/area and the host's public profile. The rider gets the host's phone, pickup address and
  registration number only once the booking is confirmed; the host gets the rider's phone and licence number once they accept.
* **Cancellation.** Riders get a full refund up to `RENTAL_FREE_CANCEL_HOURS` before pickup, then the deposit only. Host or admin
  cancellations refund in full. Deposit deductions at return need a written reason and can be disputed.
* **Expiry.** A sweeper runs every 2 minutes (and before accepts/requests) to expire unanswered requests and unpaid acceptances.

### Payments (Razorpay)

Online payment is **off until configured** – the UI says so and bookings are paid to the host at pickup, recorded by the host
at handover. Nothing ever shows a payment that did not happen.

1. Create a Razorpay account, then set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` on the API.
2. In the Razorpay dashboard → Webhooks, add `https://<your-api>/api/payments/razorpay/webhook` with the events
   `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed` and the same secret.
3. Checkout flow: `POST /api/bookings/:id/pay` creates an order for the amount due → Razorpay Checkout in the browser →
   `POST /api/bookings/:id/pay/verify` checks the HMAC signature **and** fetches the payment from Razorpay (order, amount,
   captured; authorized payments are captured) → booking confirmed. The webhook confirms the same payment idempotently if the
   rider closes the tab; a payment arriving after the booking closed is refunded automatically.
4. Refunds (cancellation, deposit, admin) go through the gateway; failures are stored as `failed` and can be retried from the admin booking page.

Payouts to hosts are not automated (Razorpay Route needs a separate KYC'd setup); host earnings are reported, settlement is manual.

## 8. Local setup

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
(`[dev-mail] …`). In production without SMTP, sign-up skips the email code so the site stays usable (accounts are
signed in straight away) and password reset returns 503; setting `BREVO_API_KEY` (Brevo's HTTPS API, for hosts
that block SMTP such as Render free) or `SMTP_HOST` switches sign-up codes back on by itself. `MAIL_FROM` must be a sender
verified with the provider.

## 9. Deployment

1. **Database** – create a hosted PostgreSQL (Render Postgres, Neon, Supabase…). Copy its connection string.
   *The brief mentions “MySQL-compatible”; this build targets PostgreSQL (also allowed by the brief), which hosted providers offer on free tiers.*
2. **API on Render** – “New → Blueprint” with `render.yaml`, or a Web Service with root `server`, build `npm ci`, start `npm start`.
   Set `DATABASE_URL`, `DATABASE_SSL=true`, `CLIENT_ORIGIN=https://<your-vercel-domain>`, SMTP variables.
   `MIGRATE_ON_START=true` applies migrations on boot. Attach a persistent disk and set `UPLOAD_DIR`/`MEDIA_DIR` to it, **or** set `FILE_STORAGE=db` to keep uploads in
   PostgreSQL (`004_media_store.sql`) – the option for free instances, whose disk is wiped on every restart.
   Then run `npm run create-admin` from the Render shell.
3. **Web on Vercel** – import the repo with root directory `client`. Edit `client/vercel.json` and replace
   `YOUR-RENDER-SERVICE.onrender.com` with your API host. Leave `VITE_API_URL` empty.

## 10. Security controls

* bcrypt (cost 12) password hashing; constant-time login for unknown emails; password policy (10+ chars, mixed case, digit)
* JWT in `HttpOnly` cookie, server-side revocation via `token_version`, 12 h expiry
* CSRF: `SameSite` cookie + Origin/Sec-Fetch-Site guard on all state-changing requests
* Rate limits: global API, auth/OTP endpoints, public tracking
* zod validation and control-character stripping on every input; parameterised SQL everywhere; escaped `LIKE` patterns
* Uploads: PDF/JPG/PNG only, verified by MIME **and** file signature, 5 MB each, random stored names, `0600` permissions, outside any public folder; served only to owner/admin with `nosniff`, `no-store` and a sandboxed CSP
* OTPs hashed, single-use, expiring, attempt-limited, with resend cooldown; forgot-password responses do not reveal whether an account exists
* Public tracking exposes no personal data; API responses never include hashes or tokens; generic 500 messages
* helmet security headers, JSON body limit, `x-powered-by` disabled
* **Rentals** – ownership checked on every host/booking action (other users get 404); listing photos validated by file
  signature; database-level exclusion constraint against double booking; per-bike row locks for accepts; per-booking
  advisory locks so refunds can never exceed what was paid; Razorpay checkout and webhook signatures verified with
  constant-time comparison and every payment re-fetched from the gateway; contact details, pickup address, registration and
  licence numbers revealed only to the counter-party once a booking is firm; suspended hosts' listings disappear from search.

## 11. API reference (summary)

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

# Rentals
GET  /api/rentals/meta                                   (cities, brands, price range, policies, paymentsEnabled)
GET  /api/rentals/bikes?city&q&brand&category&model&minDay&maxDay&start&end&sort&page
GET  /api/rentals/bikes/:id   GET /api/rentals/bikes/:id/availability?days   GET /api/rentals/bikes/:id/quote?start&end
GET|PUT /api/host/profile   GET /api/host/summary   GET /api/host/approved-registrations
GET|POST /api/host/bikes   GET|PUT|DELETE /api/host/bikes/:id   PATCH /api/host/bikes/:id/pause
POST /api/host/bikes/:id/images (multipart files[≤8])   PUT /api/host/bikes/:id/images/order   DELETE /api/host/bikes/:id/images/:imageId
GET|POST /api/host/bikes/:id/blackouts   DELETE /api/host/bikes/:id/blackouts/:bid   GET /api/host/bookings?group=requests|upcoming|active|history
POST /api/bookings   GET /api/bookings?group=upcoming|active|history   GET /api/bookings/payments   GET /api/bookings/:id
POST /api/bookings/:id/accept | reject | cancel | start | complete | disputes | pay | pay/verify     GET /api/bookings/:id/invoice (PDF)
POST /api/payments/razorpay/webhook                      (raw body, X-Razorpay-Signature)
GET  /api/admin/rentals/stats | bikes | bookings | disputes | hosts | reports/bookings.xlsx
PATCH /api/admin/rentals/bikes/:id/review   PATCH /api/admin/rentals/disputes/:id
POST /api/admin/rentals/bookings/:id/cancel | refund     POST /api/admin/rentals/refunds/:id/retry
```

## 12. Known limitations / next steps

* Uploaded files are stored on the API's disk. For multi-instance scaling, swap `lib/storage.js` for S3/R2/Blob (the interface is three functions).
* Email delivery requires your SMTP provider; SMS requires a Twilio account (other providers: replace `lib/sms.js`).
* No automated test suite in the repo yet; registration and rental flows (including concurrent accepts, the exclusion
  constraint, signed/forged webhooks and idempotency) were verified end-to-end against a local PostgreSQL with scripted API
  calls and a headless browser. Live Razorpay calls need real keys and were not exercised.
* Rentals: host payouts are manual; no map/geo search (city/area text match); no rider reviews yet; driving-licence images
  are not collected (the number is, and hosts check the original at handover).
