# Zulhaco Group website and operations platform

Corporate website and internal operations platform for Zulhaco Group (Zulhaco Horizon Ltd, RC 7960361).
Stack: Next.js (App Router, JavaScript) · Tailwind CSS · Firebase (Auth, Firestore, Storage) · hosted on Vercel or Cloudflare Workers.

**Status:** all nine build stages plus the Stage 10 redesign and payments pass are complete. It has been checked with automated tests (`npm test`) and code audits, but it has **not yet been run end to end** against live Firebase, Paystack, email or virus-scanning services. Expect a few small fixes on first real use. Sections 5 and 6 below are the plan for that.

## 1. What is in it

- **Public site:** home, about, four division "worlds" (Prints, Multimedia, Apparel, Aid), services, portfolio, insights, FAQ, contact, careers, legal pages, donations (one-off or monthly; off until switched on), our own payment page (bank transfer, USSD, card). Each division page takes on that division's colours everywhere (header, footer, buttons, browser bar) and has its own bottom bar on phones.
- **Customers:** an account is required to request a quote (email and password, or Google; email accounts confirm their address first). A dashboard shows what needs them (quotes to accept, proofs to approve, invoices to pay) plus all requests, quotes, orders and invoices. Walk-in, phone and WhatsApp customers are recorded by staff instead and need no account. Quote requests with file upload, tracking links, saved details, quote approval, invoices with online payment, feedback.
- **Admin (`/admin`):** dashboards per role, requests and orders (list, board, calendar), quotes with approval limits, invoicing and credit notes, double-entry ledger and financial reports, expenses and budgets, stock and suppliers, tasks, targets and monthly reports, marketing hub, HR (directory, leave, recruitment), payroll with payslips, governance (deadlines, resolutions, documents), Aid funds, privacy tools, notifications, quick search (Ctrl/⌘ K), two-factor sign-in.
- **Admin app:** `/admin` installs as an app on phones and computers (the public site does not). It keeps working through network failures (see 8.1).
- **Roles:** Super Admin (protected, technical only), Technical Lead, Technical Support, CEO, CFO, CMO, Division Head, Division Finance, Division Marketing, Operations, Sales and Support, Creative, Content Editor, Staff, plus custom roles.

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

**Each division has its own address:** `prints.`, `multimedia.`, `apparel.` and `aid.zulhacogroup.com`, all served by the same Worker (its Custom Domains in Cloudflare).

- The rules are in `lib/core/division-address.js` (read by `next.config.js`). A division's address shows the pages in `app/(division)/divisions/[slug]/` (home, services, our work, contact) and its own request form, `/request-quote`. Old `/divisions/...` and `/services/...` links are redirected there.
- On the main address `/request-quote` leads to the right division's form, or lets the customer choose. Link to a form with `quoteUrl()`. The sign-in cookies cover all our addresses, so a customer signed in on one is signed in on all. The staff cookie counts on the admin address only: on the public pages nobody is signed in as staff (`getStaffSession` in `lib/session.js`), so to work as staff locally use `admin.localhost:3000`.
- The account, quotes, invoices, paying, donating, and printed codes (`/v/...`) stay on the main address. Asked for on a division's address, they redirect to it. Paystack and the Android app know one address only; Firebase accepts Google sign-in from every address under `zulhacogroup.com`.
- In links use `divisionUrl()` and `mainUrl()`. Browsers do not share a sign-in between `*.localhost` addresses; to test that, set `NEXT_PUBLIC_SITE_URL` to a name with a dot in it that points to this computer. The addresses are built from `NEXT_PUBLIC_SITE_URL`, so `npm run dev` gives `prints.localhost:3000`. On `*.vercel.app` and `*.workers.dev` they are off and the pages stay under `/divisions/...`.
- The staff admin is at `admin.zulhacogroup.com` (same Worker). The code, stored links and the Android app say `/admin/jobs`; that address shows `/jobs`. Write links the long way and use our `components/ui/Link.jsx` and `lib/navigation.js`, which shorten them. Any `/admin/...` address leads to the short one. A new folder in `app/admin/(panel)` must be added to `ADMIN_SECTIONS` in `lib/core/division-address.js` (a test checks). `/api` answers on every address: the Android app, Paystack and the scheduled jobs keep calling the main one. In emails and on public pages link to it with `adminUrl()`; job labels keep the main address so older app versions can scan them.
- A new division needs: its slug in `lib/world.js` and `lib/site.json`, and its Custom Domain on the Worker **before** the deploy.

If you ever switch the primary host, change all three, then redeploy.

**Live updates need Cloudflare.** Open pages and chats hear about changes at once through the `LIVE` Durable Object (`live/`, set up in `wrangler.jsonc`; `npx @opennextjs/cloudflare deploy` creates it). On Vercel and in `next dev` the same pages check for changes every few seconds instead. Rooms carry only "something changed" and "is typing", never contents: each page then reloads what its own sign-in may see.

## 3. Setup

### 3.1 Firebase console
1. **Authentication → Sign-in method:** enable **Email/Password**, **Google** and **Anonymous**. Anonymous is used only so job applicants (who have no account) can upload a CV; quote uploads need a signed-in customer. **Email link** is only needed if customers still hold sign-in links from before December 2026.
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
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional | Sends email through Resend. Without them the site uses Cloudflare (the `EMAIL` binding), from contact@zulhacogroup.com. On the free Workers plan Cloudflare only delivers to confirmed destination addresses. |
| `PAYSTACK_SECRET_KEY` | For payments | Key for customer payments. Best: a **restricted key** (`rk_…`) with only transactions, charges, customers, plans, subscriptions, refunds, disputes, settlements and dedicated virtual accounts. Otherwise the secret key (`sk_test_…` / `sk_live_…`). Secret. |
| `PAYSTACK_WEBHOOK_SECRET` | For payments | The webhook signing secret (`whsec_…`) from Paystack, used for the new `Paystack-Signature` header. Until it is set, the older `x-paystack-signature` check is used. Secret. |
| `PAYSTACK_TRANSFER_KEY` | For payroll | A separate restricted key with only transfer, recipient, bank and balance scopes. Sending money uses only this key and stays off without it, so the website's payment key cannot send money out. Secret. |
| `PAYSTACK_APPROVAL_TOKEN` | Optional | The secret part of the transfer approval address (8.2). Made from `LINK_SECRET` when not set. Secret. |
| `PAYSTACK_ENFORCE_IPS` | Optional | `1` to accept webhook and approval calls only from Paystack's published addresses (52.31.139.75, 52.49.173.169, 52.214.14.220). Turn on once you have seen events arrive. |
| `MONIEPOINT_WEBHOOK_SECRET` | Optional | The secret Moniepoint shows once when its webhook subscription is saved. Alerts sent to `/api/moniepoint/webhook` are only written down (Admin → `/money/alerts`): a test of what Moniepoint reports. Secret. |
| `SCAN_PROVIDER`, `CLOUDMERSIVE_API_KEY` | For uploads | Virus scanning. With provider `none`, uploads stay "pending" and cannot be opened (this is deliberate). |

Use the **same** `SESSION_SECRET`, `LINK_SECRET`, `CRON_SECRET` and `MFA_ENCRYPTION_KEY` on every host that shares the database. Use long random values (at least 32 characters). Never commit them.

### 3.3 Create the first admin
```
npm install
npm run bootstrap-admin -- you@example.com "Your Name"   # prints a password-setup link
npm run seed                                              # optional: default settings
```

### 3.3a Updating from a zip
Unzip the new version over the repository and push. Files that a version removes are deleted automatically before every build (`scripts/remove-stale.mjs`, run as `prebuild`), so a leftover file cannot break the site. To also remove them from GitHub, run once: `npm run prebuild`, then commit.

### 3.3b Replacing photos
Every site photo is a placeholder in `public/images/<division>/`. To use a real photo, save it as `.webp` with the **same file name** (about 2400 px wide; portrait `-mobile` versions about 1080 px) and push. Smaller copies for phones are made automatically at build time (`scripts/image-sizes.mjs`). The pictures shown when a link is shared (`public/share/`) are drawn by hand with `node scripts/share-images.mjs`; their words are in `lib/core/share.js`. Only use photos of your own real work, or clearly mark illustrations.

The photos of real work on the Group and division home pages can be replaced without code: Admin → Settings → Home page pictures (also in the Android app). Products and their sample pictures come from Admin → Prices: an item that is on for customers, with a page chosen under "Where customers find it", appears on that service page with an Order button. Prices and costs are never shown there. Aid has no product pages with ordering.

### 3.4 Scheduled jobs
Cloudflare starts them itself on the live site. The times are in `wrangler.jsonc` (in UTC) and what runs at each time is in `live/jobs.js`. The only setting they need is `CRON_SECRET` on the Cloudflare Worker.
- **Daily (07:00 Lagos):** deadline and expiry reminders plus tidying (`/api/cron/reminders`).
- **Nightly (23:15 Lagos):** on the last day of a month, prepares that month's books (`/api/cron/books`).
- **Every 5 minutes:** response-time (SLA) alerts, virus-scan retries and checks on online payments that never reported back (`/api/cron/sla` and `/api/cron/scan`).
- To see past runs: Cloudflare dashboard, the `zulhacogroup` Worker, Settings, Trigger Events. Each job also writes a `job ...` line in the logs.
- No other host runs them. If the site moves away from Cloudflare, the new host must call the same addresses at the same times.
- Every scheduled address refuses calls without the secret, and refuses all calls if the secret is shorter than 32 characters.

### 3.5 Firebase rules and automatic clean-up
- After any change to `firestore.rules`, `firestore.indexes.json` or `storage.rules`, deploy them from a PC: `firebase deploy --only firestore:rules,firestore:indexes,storage`. The site does not deploy them for you.
- **Time-to-live policies** (Firestore → TTL policies → Create): collection `idempotency`, field `expiresAt`; and collection `rateLimits`, field `expiresAt`. Firestore then deletes old one-time keys and rate-limit counters by itself. The daily job also tidies the first, so this is a saving, not a requirement.

## 4. On your computer
```
npm install
npm test          # about 90 automated checks, no internet or secrets needed (Node 20.6+)
npm run dev       # http://localhost:3000
npm run lint      # code checks (Next.js rules)
npm run format    # tidy the code layout (Prettier); CI does not enforce it
```
The public site shows default content before Firebase is set up. Quote requests, accounts and admin need Firebase. Copy `.env.example` to `.env.local` for local work.

**Automatic checks:** every pull request runs lint, the tests and a production build on GitHub (`.github/workflows/ci.yml`). Merge only when it is green.

**Firestore emulator (optional, unverified):** `npm run test:emulator` runs the money and rate-limit tests against Google's own Firestore emulator instead of the in-memory stand-in. It needs `firebase-tools` and Java 25. In December 2026 it could not be completed in the development container: current emulators need Java 25, and the older emulator that runs on Java 21 stalled on reads inside transactions. Treat a first successful run as new information, not as a known-good baseline.

**Test logins and fake data, and clearing them at go-live:** signed in as the Super Admin, open **System health → Test data**.
- **Add test logins and data** creates a sign-in for each company position and two test clients, all `@zulhaco.test` with one shared password shown on that page, then fake requests, quotes, orders, invoices and payments made through the site's own API. No email is sent while it runs, `.test` addresses never get email, and no money moves (payments are recorded by hand).
- **Clear test data** deletes every business record (requests, quotes, orders, invoices, payments, ledger, tasks, activity, clients…) and every client and test sign-in. With live Paystack keys it first asks Paystack which payments and transfers are real and keeps those, with their customers, their whole job and their entries in the books; if Paystack does not answer, nothing is cleared. Also kept: your Super Admin account, staff you added yourself, settings, roles, website content, careers posts and company documents.
- **Start fresh** (its own section, once only) is for the day the business really starts. After typing START FRESH and the password it deletes EVERY record, real payments included, with all customers, their files and sign-ins, stock, suppliers, budgets and reviews. Staff, positions, settings, prices, website content, company papers and email stay. Test data is then switched off for good, and Paystack rows from before that moment are treated as part of the opening balance (`freshStart` in `lib/clearing.js`). "Download a copy" saves the records as one file first. If it stops halfway, press it again. Opening balances are then entered under Money > Transactions > Full ledger > Manual journal.

From a computer, for the test Firebase project only:
```
npm run testdata -- seed | purge | reset
```
It refuses to run unless the project is listed in `TEST_FIREBASE_PROJECTS` (default `zulhaco-staging`), starts the site on port 3005 with email off, and saves the logins to `.testdata-logins.md` (not committed).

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

### 5.1 Testing payments (test keys)
- In Paystack (test mode), set the webhook URL to `https://zulhacogroup.com/api/paystack/webhook`.
- **Money → Send money → See how to set it up** tries both keys with harmless reads and shows when Paystack last reached the site. Look there first when something does not work.
- **Pay with Transfer** must be enabled on your Paystack account; ask Paystack support. Until then the bank-transfer option shows "not switched on"; switch it off in Settings → Payments and invoices.
- **Own account number for each customer** (Settings → Payments and invoices; off until you switch it on): the first choice on an invoice. Paystack takes 1%, at most ₦300, instead of up to ₦2,000. In live mode Paystack gives these only to registered businesses in Nigeria that have finished going live; businesses it lists as Betting, Financial services or General services must first have each customer's identity checked, which the site does not do. The first 1,000 numbers are included. In test mode, send pretend money to the number from https://demobank.paystackintegrations.com (PIN 0000).
- **Sending money in test mode:** Paystack looks up only 3 real accounts a day with a test key. Zenith Bank, 1000000001 always works.
- **The CEO and the CFO send their own transfers, and refund customers, without a second person** (28 December 2026, "for now"): their password, or a fingerprint on a phone they trusted with it. No authenticator code and no amount limit; a live face check may come later. The other directors are notified. To undo it, empty `ALONE` in `lib/core/transfers.js`.
- **OPay and Google Pay** (Settings → Payments and invoices; both off at first): switch each on in the Paystack dashboard first, then here. OPay is under "Pay with Bank" in Paystack's window. Google Pay needs cards on, and an account that has not switched it on simply does not show it.
- From an invoice, choose **Pay now**. Try each option: bank transfer (Paystack's test account details), USSD, and card (Paystack's test cards). The page should turn to "Payment received" by itself, and the invoice, ledger (with the Paystack fee as an expense) and Finance page should update.
- Close the card window halfway, and let a transfer account expire: nothing should be recorded.
- In Admin → Online payments: check a pending payment, fetch settlements, refund a test payment (a credit note appears once Paystack completes it).
- Donate once and monthly (card). Monthly gifts appear as new donations each month.

## 6. Before real money moves

- Repeat steps 4 and 5 with **live** keys, using very small amounts (₦100 to ₦200), then refund yourself from the Paystack dashboard. Set the **live** webhook URL to the primary host only.
- Payroll: send one real ₦100 transfer to yourself first. Bulk transfers need transfer OTP switched off; set the transfer approval URL instead (8.2).
- **Money settles straight to your bank** (no Manual Payouts). So paying salaries through Paystack needs the Paystack balance funded first. To avoid top-ups, prepare and approve the run in the system and use **Download bank file** to pay through your bank's bulk payment; then mark the run paid. When Jaiz (or another bank) provides an API, payroll can call it directly instead.
- Firestore: add a TTL policy on the `idempotency` collection, field `expiresAt` (the daily job also tidies it).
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
- **Sign out everywhere** ends all of a person's sessions (staff: Security page; customers: Profile → Sign out on all devices). Erasing a customer's data at their request also ends their sessions.
- **Rate limits** on sign-in, two-factor, tracking, quotes, applications, call-backs and payments are counted in Firestore, so they hold across all server instances.
- **Content Security Policy** runs in report-only mode: browsers report what it would block to `/api/csp-report` (search the Vercel logs for `csp-violation`). After a few weeks without legitimate violations, change the header name in `next.config.js` from `Content-Security-Policy-Report-Only` to `Content-Security-Policy` to enforce it.
- **Backups:** switch on Firebase scheduled backups, and run `npm run backup` from time to time. It writes a copy of all data to `backups/<date>/` on your computer. These files hold personal and financial data: encrypt them, keep them safe, never commit them (the folder is git-ignored).
- **Private pages** (accounts, tracking, invoices) are never cached. Admin pages are kept on the device only by the installed admin app, and wiped on sign-out.

### 8.1 The admin app and network failures
- Install: open `/admin` in Chrome (Android/computer) → Install, or Safari (iPhone) → Share → Add to Home Screen. The public site is no longer installable; old installs remove themselves.
- Offline: pages you opened recently open from the device with their last saved figures; a banner shows you are offline.
- Actions that can be taken offline and sent later: new walk-in requests, request and order status updates, order notes, task progress, expenses, and cash, transfer or "other" payments received. They are sent automatically, in order, when the connection returns, and each carries a one-time key so nothing is recorded twice. Anything the server refuses shows under the banner for a person to decide.
- Everything else (approvals, payroll, settings, roles, refunds, online payments) needs a connection, on purpose.
- This is the web app's limit. Full offline work (local database, background sync while closed) comes with the Flutter apps.

### 8.2 Paystack safety switches
- Webhook: both signature styles are verified; turn on `PAYSTACK_ENFORCE_IPS` once events arrive.
- Transfer approval URL: copy it from Money → Send money → See how to set it up, once for test and once for live. It approves only transfers and salaries approved in the system, for the exact amount and account. Every refusal writes its reason in the Cloudflare logs ("transfer approval refused").
- Leave Paystack's IP whitelist for your keys empty: Cloudflare Workers have no fixed outbound address, so a whitelist would block the site.
- **Going live:** the keys are Secrets on Cloudflare (Workers → zulhacogroup → Settings → Variables and Secrets). Change `PAYSTACK_SECRET_KEY` and `PAYSTACK_TRANSFER_KEY` together; while one is a test key and the other a live key, sending stays off. Plans, saved cards, transfer recipients and customers' account numbers are kept apart for test and live.

### 8.3 Customer accounts and walk-in customers
- Online, a customer must sign in or create an account before requesting a quote: **email and password** or **Continue with Google**. Email accounts must open the confirmation link first, because records are matched to the email. The request is tied to the account's verified email.
- **Firebase console, once:** Authentication → Sign-in method → enable **Email/Password** and **Google** (set the support email). Under Settings → Authorized domains, add every domain the site runs on (e.g. `zulhacogroup.vercel.app`, your own domain). Under Templates, press the pencil → **Customise action URL** and set `https://zulhacogroup.com/account/action`: the website sends these emails itself (`/api/account/email-link`), and this makes Firebase's own ones, used only if ours cannot be sent, open our pages too.
- The customer dashboard (`/account`): Needs you · Requests · Quotes · Orders · Invoices. Customers accept or decline quotes (which places the order), open proofs, and pay invoices from there. Password changes are on the Profile page.
- Accepting or declining a quote (placing an order) and approving a proof also need the customer's own account. The emailed tracking link still shows progress and lets them message you.
- **Call-back requests:** visitors can leave a name, number and one line from the home page or the Prints page, without an account. They appear at the top of Admin → Requests with Call/WhatsApp buttons; **Record as request** fills the walk-in form and closes the call-back. Unhandled ones are deleted after 30 days.
- **Walk-in, phone and WhatsApp customers:** staff record them in Admin → Requests → New request. They need no account; staff send quotes, record acceptance and payments for them, and the tracking link works for them. Filter the request list by **Source** to see them.
- If a walk-in customer later creates an account with the same email, their earlier records appear in it automatically.
- Requests made before this change (without accounts) appear in the customer's account once they sign in with that email.

### 8.4 Who can do what (Stage 10)
- **Super Admin** (the protected account) is technical only: accounts, roles, settings (technical part), security, activity log, system health. It sees no requests, orders, customers, money or payroll, is never listed as staff, cannot be put on payroll, and gets no business alerts. It can give or change anyone's position, the CEO's included; nobody can change the protected account itself.
- **Technical Lead** and **Technical Support** are built-in roles for the 2–3 technical staff (they are employees, so they appear in the directory and payroll).
- Settings are split: technical (modules, two-factor rule) and business (bank details, VAT, deposits, quote approval limit, donations switch, leave types, online payments). Business settings need the CEO or CFO.

### 8.5 Papers (PDFs)

Every paper a person can download, print or share is one PDF drawn on the server: `GET /api/papers/<kind>/<id>` (`lib/papers`). The website and the Android app both open that address, so the two are always the same file.

- `pdf.js` writes the PDF, `layout.js` holds the approved design and the page breaks, `make.js` says what each paper shows, `load.js` finds the data and checks who may open it.
- Sizes: A4 for quotes, invoices, customer statements and financial statements; A4 on its side for books and lists; A5 for receipts, credit notes, delivery notes, payment slips and payslips (a payslip with too many lines moves to A4); 80 mm roll paper for counter slips and job labels.
- Page breaks: a table's heading is repeated on each page, a row is never cut in half unless it is taller than a page, and the last rows always stay with the totals. `tests/papers.test.mjs` checks this for up to 90 rows.
- No paper shows the directors' names (28 December 2026), except the company registers, which are lists of them.

### 8.6 Company email
Admin → **Email** reads and answers the company's own addresses (`lib/core/mailboxes.js` lists them and says who may use each) and each staff member's own. The Android app has the same page.

- **The pages:** Email opens on My Inbox and Company Inbox (the second only for people who may use a company address). Each has its folders, search over every email, filters, choosing several, hide until later, spam and blocking. Company Inbox also shows who is answering, keeps staff notes and links the sender to their customer record. Who may open which address is still `lib/core/mailboxes.js`.
- **Where the code is:** `lib/mail.js` (reading, folders, search), `lib/mail-send.js` (writing, drafts, sending, ready answers), `lib/mail-desk.js` (who is answering, notes, the customer), `lib/core/mail-body.js` (cleans what people write), screens in `components/admin/mail`.
- **Drafts and timers:** a draft is kept in `mailDrafts` as it is written, so it opens on any device. Send waits 10 seconds for Undo; send later and hidden emails wait in `mailTimers`, which the `mail` job (`/api/cron/mail`, every 5 minutes) carries out if the page was closed before.
- **In:** Cloudflare Email Routing hands each email to our Worker (`email()` in `live/worker.js`, then `live/mail.js`), which keeps it through `/api/mail/in`. Shared addresses also send a copy to Gmail when that is switched on (Settings → Rules and limits → Company email, off by default). Whatever the switch says, a shared address falls back to Gmail when an email could not be kept or is over 12 MB. If nothing worked the sender's server is told to try again.
- **Out:** through the `EMAIL` binding. It has no list of allowed senders, because staff addresses are given in the admin: `sendMail` in `lib/mail-send.js` decides who may write from which address. A new email carries the division's picture on top and a card with the writer's name and position; an answer carries only the card (`personalHtml` in `lib/core/email-design.js`).
- **A staff member's address** (halima@) is given on their page under Settings → Staff. Email Routing's catch-all rule sends every other name to the Worker, which asks `/api/mail/in` whose it is and refuses unknown names. It is not forwarded to any Gmail. `mailNames/{name}` says whose a name is and is never deleted, so an old name keeps working and nobody else gets it; the emails are under `mailboxes/{account id}`. Only its owner reads it; once their account is switched off, the CEO does.
- **Secret `MAIL_FORWARD`** (Worker only, never in this public repository): JSON of address to Gmail, `{"prints":"…","info":"…"}`. For the two directors' addresses it only says whose each one is; nothing sent to them is forwarded. Without it nothing is forwarded and nobody sees those two.
- **A director's own address** shows for the person who signs in to the admin with the Gmail it is listed with in `MAIL_FORWARD`. A director who signs in with another email connects it on the Email page ("Connect your own inbox"): a code goes to that Gmail, and `staff.ownBox` and `mailNames/{name}` then say whose it is.
- **How an email looks:** as its sender designed it (`designOf` in `lib/mail.js`), in a frame where nothing can run and only pictures load. Pictures from the internet load by themselves, as in Gmail, except when the sender could not be confirmed. The app shows the same page in Android's own web view; pictures inside the email reach it through signed addresses (`/api/app/mail/picture`).
- **The number beside Email in the menu** is the emails not read in the person's addresses (`unreadMail`), at most 10 counted for each.
- **A new address:** add it to `lib/core/mailboxes.js`, deploy, add it to `MAIL_FORWARD` (its Gmail must be a confirmed destination in Cloudflare), then add an Email Routing rule that sends it to the Worker `zulhacogroup`.
- **Kept in** `mailboxes/{address}/threads/{id}/messages/{id}` and Storage `mail/`. The bin empties after 30 days (reminders job). To stop using the page, point the routing rules back at Gmail.
- **Not covered:** a virus check of incoming files, and notices that an email could not be delivered later on. Attachments up to 15 MB; emails over 12 MB arrive here without theirs, and whole in Gmail.

## 9. Known limits

- Calls to Paystack, Resend, the virus scanner and Firebase's sign-in services were written from the providers' documentation and are **not yet verified against live services**. Test with small amounts first.
- Invoices, quotes and payslips are print-ready pages; "save as PDF" uses the browser's print dialog.
- Firestore queries avoid composite indexes by filtering in memory. That is fine for thousands of records; revisit at larger scale.
- There is no "view as another role" preview.
- Paystack settlements reach the books only when finance staff confirm each one against the bank statement (Admin → Online payments → Settlements).
- USSD supports GTBank *737# only, as Paystack documents it.
