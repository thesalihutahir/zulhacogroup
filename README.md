# Zulhaco Group website and operations platform

Corporate website and internal operations platform for Zulhaco Group (Zulhaco Horizon Ltd, RC 7960361).
Stack: Next.js (App Router, JavaScript) · Tailwind CSS · Firebase (Auth, Firestore, Storage) · hosted on Vercel or Cloudflare Workers.

**Status:** all nine build stages are complete. It has been checked with automated tests (`npm test`) and code audits, but it has **not yet been run end to end** against live Firebase, Paystack, email or virus-scanning services. Expect a few small fixes on first real use. Sections 5 and 6 below are the plan for that.

## 1. What is in it

- **Public site:** home, about, four division "worlds" (Prints, Multimedia, Apparel, Aid), services, portfolio, insights, FAQ, contact, careers, legal pages, donations (off until switched on), installable as an app.
- **Customers:** quote requests with file upload, tracking links, email-link accounts, saved details, quote approval, invoices with online payment, feedback.
- **Admin (`/admin`):** dashboards per role, requests and orders (list, board, calendar), quotes with approval limits, invoicing and credit notes, double-entry ledger and financial reports, expenses and budgets, stock and suppliers, tasks, targets and monthly reports, marketing hub, HR (directory, leave, recruitment), payroll with payslips, governance (deadlines, resolutions, documents), Aid funds, privacy tools, notifications, quick search (Ctrl/⌘ K), two-factor sign-in.
- **Roles:** Super Admin (protected), CEO, CFO, CMO, Division Head, Division Finance, Division Marketing, Operations, Sales and Support, Creative, Content Editor, Staff, plus custom roles.

## 2. Hosting: Vercel or Cloudflare

The code runs on both. Both can share the same Firebase project, so they see the same data.

| | Vercel | Cloudflare Workers |
|---|---|---|
| Deploy | Import the GitHub repo; framework "Next.js"; default build command | `npm run deploy` or connect the repo with `npx opennextjs-cloudflare build` and `npx wrangler deploy` |
| Variables | Project → Settings → Environment Variables (Production) | Worker → Settings → Variables and Secrets |

**Important: Vercel's free Hobby plan is for non-commercial personal use only.** Vercel's own terms say all commercial use needs the Pro or Enterprise plan. A live business website that takes quote requests, invoices or payments is commercial use, so running it for real customers on Hobby risks the site being suspended. Hobby is fine for your own private testing. For the live site, either upgrade to Pro, or make Cloudflare the production host.

**Run one host as "primary" at a time.** Things that can point at only one place:
- Paystack allows one webhook URL for test mode and one for live mode.
- The GitHub scheduled jobs call one `SITE_URL`.
- `NEXT_PUBLIC_SITE_URL` decides the links in emails (tracking, invoices, sign-in).

If you ever switch the primary host, change all three, then redeploy.

## 3. Setup

### 3.1 Firebase console
1. **Authentication → Sign-in method:** enable **Email/Password**, **Email link (passwordless)** and **Anonymous**.
2. **Authentication → Settings → Authorized domains:** add **every** domain you use: `localhost`, your Vercel domain (for example `zulhacogroup.vercel.app`), your Cloudflare domain, and your real domain.
3. **Firestore Database:** create it (production mode). **Storage:** create the default bucket.
4. **Project settings → Your apps:** add a Web app; copy its config into the `NEXT_PUBLIC_FIREBASE_*` variables.
5. **Project settings → Service accounts → Generate new private key.** Keep the file private. Put its JSON (or base64 of it) in `FIREBASE_SERVICE_ACCOUNT_JSON`.
6. Deploy rules from a PC: `npm i -g firebase-tools && firebase login && firebase deploy --only firestore:rules,firestore:indexes,storage`.
7. Switch on scheduled backups and point-in-time recovery (Firestore → Disaster recovery).

### 3.2 Variables

| Name | Needed | What it is |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` | Yes | Firebase web config. **Read at build time:** after changing them, redeploy. |
| `NEXT_PUBLIC_SITE_URL` | Yes | The full address of *this* deployment, with `https://` and no trailing slash. Build time as well. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Yes | Server key from step 3.1.5. Secret. |
| `SESSION_SECRET` | Yes | Long random text. Signs sign-in sessions. Secret. |
| `LINK_SECRET` | Yes | Long random text. Signs tracking and unsubscribe links. Secret. |
| `CRON_SECRET` | Yes | Long random text. Protects the scheduled-job addresses. Secret. |
| `MFA_ENCRYPTION_KEY` | Yes | Long random text that encrypts two-factor secrets. **Never change it afterwards**, or everyone must set up two-factor again. Secret. |
| `PROTECTED_SUPER_ADMIN_UID` | Optional | Overrides the built-in protected Super Admin account id. |
| `RESEND_API_KEY`, `EMAIL_FROM` | For email | Email sending. Without them emails are only logged. |
| `PAYSTACK_SECRET_KEY` | For payments | Paystack secret key (`sk_test_…` while testing, `sk_live_…` for real money). Secret. |
| `SCAN_PROVIDER`, `CLOUDMERSIVE_API_KEY` | For uploads | Virus scanning. With provider `none`, uploads stay "pending" and cannot be opened (this is deliberate). |

Use the **same** `SESSION_SECRET`, `LINK_SECRET`, `CRON_SECRET` and `MFA_ENCRYPTION_KEY` on every host that shares the database. Use long random values (at least 32 characters). Never commit them.

### 3.3 Create the first admin
```
npm install
npm run bootstrap-admin -- you@example.com "Your Name"   # prints a password-setup link
npm run seed                                              # optional: default settings
```

### 3.4 Scheduled jobs
GitHub Actions (`.github/workflows/cron.yml`) calls the site every 5 minutes (response-time reminders and virus-scan retries) and once a day (deadline and expiry reminders). In GitHub → Settings → Secrets and variables → Actions, add `SITE_URL` (the primary host's address) and `CRON_SECRET` (same value as in the host). Run the workflow once by hand to check it works.

## 4. On your computer
```
npm install
npm test          # about 70 automated checks, no internet or secrets needed (Node 20.6+)
npm run dev       # http://localhost:3000
```
The public site shows default content before Firebase is set up. Quote requests, accounts and admin need Firebase. Copy `.env.example` to `.env.local` for local work.

## 5. How to test on the live Vercel site (private testing)

Use **test** Paystack keys. In test mode no real money moves. Paystack keeps test and live separate: test keys, and a separate **test webhook URL** in Paystack → Settings → API Keys & Webhooks.

**Before you start**
1. Vercel: set every variable in 3.2 for **Production**, with `NEXT_PUBLIC_SITE_URL` = your Vercel address. Redeploy.
2. Firebase: your Vercel domain is in Authorized domains; rules are deployed.
3. Paystack: put `https://YOUR-VERCEL-ADDRESS/api/paystack/webhook` in the **test** webhook URL box.
4. If a webhook shows "401" in Paystack's log, check Vercel → Settings → Deployment Protection (protected addresses reject Paystack's calls).
5. Run `npm run bootstrap-admin`, sign in at `/admin/login`, then turn on two-factor under **Security** and save the recovery codes.

**Then test in this order, writing down anything odd (page, what you did, what you expected)**
1. **Public pages** on a real phone and a laptop: every page, the menu, light and dark mode, the four divisions.
2. **Quote request:** submit one with a file. Check the confirmation email, the tracking link, and that the request appears in Admin → Requests (and in the bell).
3. **Staff flow:** assign it, create a quote, approve it (try an amount above the approval limit), see it appear on the tracking page, accept it as the customer, create the order.
4. **Money:** create a deposit invoice, open the customer invoice link, pay with a Paystack **test** card, and check the invoice turns "Paid" and the ledger and trial balance balance. Record a cash payment on another invoice. Issue a credit note.
5. **Donations:** switch donations on in Settings, give a test donation, check Admin → Donations and Aid funds.
6. **Other modules:** a task, a leave request, an expense and its approval, a stock item and purchase, a job posting and an application, a governance deadline.
7. **Payroll:** with **test** keys only: one staff pay profile, one run, two approvals, mark paid. Do not use live keys for payroll until section 6.
8. **Roles:** create a test staff member in a lower role and check they cannot see or do what they should not.
9. **Privacy and security:** sign out everywhere, try a wrong two-factor code, download your data from an account, check `/admin` is not reachable when signed out.

## 6. Before real money moves

- Repeat steps 4 and 5 with **live** keys, using very small amounts (₦100 to ₦200), then refund yourself from the Paystack dashboard. Set the **live** webhook URL to the primary host only.
- Payroll: send one real ₦100 transfer to yourself first. Bank transfers by API may need transfer OTP switched off in Paystack.
- Have your accountant review: the chart of accounts, when revenue is recognised, VAT, and the payroll deduction and tax settings. Run one test month and compare every figure.
- Replace the draft legal pages (privacy, terms, cookies) with your lawyer's text.
- Check email: add your sending domain to Resend, then check delivery to a Gmail and a company address.
- Set the virus-scanner key.

## 7. If something goes wrong

| Symptom | Likely cause |
|---|---|
| Sign-in says the domain is not authorised | Domain missing from Firebase Authorized domains. |
| Links in emails go to the wrong site | `NEXT_PUBLIC_SITE_URL` wrong for that host; fix it and redeploy. |
| A changed `NEXT_PUBLIC_*` value has no effect | It is read at build time; redeploy. |
| Paystack webhook fails | Wrong URL for test or live; Deployment Protection on Vercel; wrong secret key for the mode. |
| "Unauthorized" from scheduled jobs | `CRON_SECRET` differs between GitHub and the host, or `SITE_URL` is wrong. |
| Uploaded files stay "pending" | No scanner key set (by design). |
| No emails arrive | Resend key or sending domain not set up; emails are logged instead. |
| Everyone must redo two-factor | `MFA_ENCRYPTION_KEY` was changed. |

## 8. Security, backups and two-factor

- **Two-factor:** staff turn it on under **Security** (authenticator app plus recovery codes). The Super Admin can require it for the CEO, CFO and Super Admin, or for everyone, in Settings. If someone loses both their phone and recovery codes, delete their document in the `staffSecurity` collection (Firebase console); they can then set it up again.
- **Sign out everywhere** ends all of a person's sessions.
- **Backups:** switch on Firebase scheduled backups, and run `npm run backup` from time to time. It writes a copy of all data to `backups/<date>/` on your computer. These files hold personal and financial data: encrypt them, keep them safe, never commit them (the folder is git-ignored).
- **Private pages** (admin, accounts, tracking, invoices) are never cached by browsers or by the installable app.

## 9. Known limits

- Calls to Paystack, Resend, the virus scanner and Firebase's sign-in services were written from the providers' documentation and are **not yet verified against live services**. Test with small amounts first.
- Invoices, quotes and payslips are print-ready pages; "save as PDF" uses the browser's print dialog.
- Firestore queries avoid composite indexes by filtering in memory. That is fine for thousands of records; revisit at larger scale.
- There is no "view as another role" preview.
