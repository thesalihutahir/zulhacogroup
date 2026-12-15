# Zulhaco Group website

Corporate website and operations platform for Zulhaco Group (Zulhaco Horizon Ltd).
Stack: Next.js (App Router, JavaScript) · Tailwind CSS · Firebase (Auth, Firestore, Storage) · Cloudflare Workers (OpenNext).

> **Status: first full draft, written without being able to run it.** Expect small build or runtime errors on the first run. Fix them one by one (see "First run").

## What is in here
- **Public site:** home, about, divisions, services, portfolio, insights, FAQ, contact, legal pages, donation page (hidden until switched on).
- **Quote requests:** multi-step form, file upload straight to Cloud Storage (quarantine), virus-scan gate, confirmation email, tracking link.
- **Customer accounts:** passwordless email-link sign-in; guests can use signed tracking links instead.
- **Admin (`/admin`):** requests queue with response-time clock, quotes and approvals (₦ threshold), orders, payments (manual), content editor (services, portfolio, insights, FAQs), users and roles, settings, activity log, donations.
- **Roles:** super_admin, group_admin, finance, division_manager, sales_support, content_editor (a person can hold several).

## Why there is no `firebase-admin` in the app
Cloudflare Workers do not provide the Node internals `firebase-admin` needs. `lib/firebase-admin.js` is a small REST client (Firestore, Cloud Storage, Identity Toolkit) with the same call style. `firebase-admin` is kept only as a dev dependency for the two setup scripts.

## Setup checklist
### 1. Firebase console
1. **Authentication → Sign-in method:** enable **Email/Password**, **Email link (passwordless)** and **Anonymous**.
2. **Authentication → Settings → Authorized domains:** add your site domain (and `localhost`).
3. **Firestore Database:** create (production mode). Deploy `firestore.rules` (all client access denied).
4. **Storage:** create the default bucket. Deploy `storage.rules`.
5. **Project settings → Your apps:** add a Web app and copy the config into the `NEXT_PUBLIC_FIREBASE_*` variables.
6. **Project settings → Service accounts → Generate new private key.** Keep the file private. Put its JSON (or base64 of it) in `FIREBASE_SERVICE_ACCOUNT_JSON`.
7. Deploy rules (on a PC): `npm i -g firebase-tools && firebase login && firebase deploy --only firestore:rules,storage`.

### 2. Secrets and variables
Copy `.env.example` to `.env.local` for local work. On Cloudflare, add the server values as **secrets** (Workers → Settings → Variables and Secrets): `FIREBASE_SERVICE_ACCOUNT_JSON`, `SESSION_SECRET`, `LINK_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`, `PAYSTACK_SECRET_KEY`, `CLOUDMERSIVE_API_KEY`. The `NEXT_PUBLIC_*` values are build-time variables.

### 3. Create the first admin
```
npm install
npm run bootstrap-admin -- you@example.com "Your Name"   # prints a password-setup link
npm run seed                                              # optional: default settings
```

### 4. Deploy to Cloudflare
- Local preview: `npm run preview` (needs a `.dev.vars` file).
- Deploy: `npm run deploy`, or connect this repo in Cloudflare (Workers & Pages → Create → Import a repository) with build command `npx opennextjs-cloudflare build` and deploy command `npx wrangler deploy`.

### 5. Scheduled jobs
`/api/cron/sla` (response-time reminders) and `/api/cron/scan` (retry virus scans) must be called every ~5 minutes with `Authorization: Bearer $CRON_SECRET`. A GitHub Actions workflow is included (`.github/workflows/cron.yml`): add repository secrets `SITE_URL` and `CRON_SECRET`.

### 6. Go-live items (not code)
- Domain and email sending domain (Resend); set `EMAIL_FROM`.
- Paystack business account; confirm donation handling; set the webhook to `https://YOURDOMAIN/api/paystack/webhook`; then switch **Donations open** on in Admin → Settings.
- Virus scanning: set `SCAN_PROVIDER=cloudmersive` and the API key. With `none`, uploaded files stay pending and cannot be opened (fail closed).
- Legal pages are drafts; have counsel review them.
- Staff two-factor sign-in is **not** implemented yet.

## First run
```
npm install
npm run dev
```
The public site works before Firebase is configured (it shows default content). Quote requests, accounts and admin need Firebase.

## Known gaps / things to verify
- Identity Toolkit admin endpoints and Cloudmersive's API shape were written from memory of the docs; verify on first use.
- No automated tests. Test: submit a request with a file, sign in as staff, create/approve/send a quote, accept it as a customer, create an order, record a payment.
- Firestore queries avoid composite indexes by filtering in memory (fine for hundreds of records, revisit at scale).

## Security, backups and scheduled jobs (Stage 8)

**Two-factor sign-in.** Staff turn it on under *Security*. The Super Admin can require it for the CEO, CFO and Super Admin, or for everyone, under *Settings → Security*. People set it up the next time they sign in.
If someone loses their phone *and* their recovery codes, delete their document in the Firestore collection `staffSecurity` (Firebase console). They can then sign in with a password and set it up again. Keep this to yourselves: it bypasses the protection.
"Sign out everywhere" (under *Security*) ends every session for that person.

**Backups.** Firestore data is not backed up automatically unless you turn that on.
1. In the Firebase console, open Firestore, then *Disaster recovery*, and switch on scheduled backups and point-in-time recovery (paid plan).
2. Also run `npm run backup` from time to time. It writes a copy of all data to `backups/<date>/` on your computer. Those files hold personal and financial data: encrypt them, store them safely, and never commit them (the folder is git-ignored).

**Daily reminders.** The GitHub workflow in `.github/workflows/cron.yml` now also calls `/api/cron/reminders` once a day (07:00 Nigerian time). It emails and notifies you about filing deadlines and expiring documents, and tidies old read notifications. The existing `SITE_URL` and `CRON_SECRET` secrets are used.

**Installable app.** The site installs on phones and computers (an "Install app" button appears in the footer when the browser allows it). Pages for staff, accounts, tracking and invoices are never stored on the device.

## Tests

`npm test` runs about 70 automated checks (Node 20.6 or newer). They cover roles and approvals, the dashboard maths, the double-entry ledger, invoices, pay calculation, two-factor codes (against the official RFC 6238 test values), deadline reminders, and, using an in-memory stand-in for Google's database, the real server code for money, payroll, notifications, privacy, sign-in guards and sign-in token checks. They do not need internet access or any secrets.
They do not replace trying the site yourself. Nothing here has been run in a browser or against live Firebase, Paystack or email services.

## Before you go live (a short checklist)

Do these once, on the real site, using test amounts. Most take a few minutes.

1. **Firebase:** deploy the rules (`firebase deploy --only firestore:rules,firestore:indexes,storage`), turn on email-link and password sign-in, add your domain under *Authentication → Settings → Authorized domains*, and switch on scheduled backups.
2. **Secrets:** set every value listed in the setup section above. Use long random values for `SESSION_SECRET`, `LINK_SECRET` and `CRON_SECRET`. Set `MFA_ENCRYPTION_KEY` too and never change it afterwards, or everyone has to set up two-factor again.
3. **Sign in** as the Super Admin, turn on two-factor, and save the recovery codes. Then check *Settings* (contact details, hours, quote limit).
4. **Email:** add your sending domain to Resend, then submit a test request and check that the confirmation and staff emails arrive.
5. **File scanning:** set the scanner key; until then uploads stay "pending" by design.
6. **Paystack:** use test keys first. Pay a small invoice and a small donation online, and check the webhook marks them paid and posts to the ledger. For payroll, send one real ₦100 transfer to yourself before a real run. Check whether transfer OTP must be switched off for API transfers on your account; the bank-file route always works.
7. **Money rules, with your accountant:** review the chart of accounts, when revenue is recognised, VAT, and the payroll deduction and tax settings. Run one test month and compare every figure with theirs.
8. **Look at everything on a real phone and a laptop:** the public pages, a quote request end to end, tracking, the account, and each admin role. Replace the placeholder legal text with your lawyer's.
9. **Cron jobs:** in GitHub, set `SITE_URL` and `CRON_SECRET` as repository secrets and run the *Scheduled jobs* workflow once by hand.
