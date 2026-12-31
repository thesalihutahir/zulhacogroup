import "server-only";
import crypto from "crypto";
import { db, adminAuth, bucket, snap, FieldValue } from "./firebase-admin";
import { signSession } from "./jwt";
import { realMoney, rebuildBalances } from "./real-money";
import { CLEARING_MS } from "./clearing";
import { BUILTIN_ROLES } from "./core/roles.js";
import { protectedUid } from "./roles-store";
import { getSettings } from "./settings";
import { forget } from "./memo";
import { takesRequests } from "./core/quote-divisions.js";

/*
 * Test logins and fake records for trying the system before launch, and the go-live clear-out.
 * Used by Super Admin → System health → Test data, and by `npm run testdata` (scripts/testdata.mjs).
 *
 * Test sign-ins use the reserved ".test" domain, so no email can ever reach them; lib/email.js drops those
 * addresses, and sends nothing at all while a seed is running.
 */
export const TEST_DOMAIN = "zulhaco.test";
/** A fresh random sign-in password for the test accounts, made each time test data is added. */
export const newPassword = (kind) => ["Zg", kind, crypto.randomBytes(4).toString("hex")].join("-");
const STATUS = () => db().collection("system").doc("testdata");
export const isTestEmail = (e) => /\.test$/i.test(String(e || "").trim());

/** Records that only exist because the business ran: cleared at go-live. Settings, roles, website content,
 *  careers posts, company documents and real staff are kept. */
export const BUSINESS_COLLECTIONS = [
  "requests",
  "quotes",
  "orders",
  "invoices",
  "payments",
  "paymentAttempts",
  "refunds",
  "moneyIssues",
  "bankRefs",
  "bankLines",
  "bankRecs",
  "books",
  "cashMoves",
  "cashCounts",
  "ownerMoney",
  "loans",
  "bills",
  "assets",
  "stockCounts",
  "creditNotes",
  "disputes",
  "donations",
  "subscriptions",
  "savedCards",
  "payAccounts",
  "paystackSettlements",
  "paystackPlans",
  "transfers",
  "transferAsks",
  "payees",
  "nameChecks",
  "journals",
  "ledgerBalances",
  "expenses",
  "purchases",
  "stockMoves",
  "payrollRuns",
  "payslips",
  "payrollTransfers",
  "tasks",
  "leave",
  "applications",
  "leads",
  "inbox",
  "notices",
  "messages",
  "broadcasts",
  "reports",
  "filings",
  "privacyRequests",
  "files",
  "customers",
  "activity",
  "notifications",
  "counters",
  "idempotency",
  "rateLimits",
];
/** Only "Start fresh" removes these too: real bank messages, and lists typed in while the system was tried out. */
export const FRESH_ONLY = ["moniepointAlerts", "stock", "suppliers", "campaigns", "targets", "budgets", "testimonials"];
const EVERYTHING = [...BUSINESS_COLLECTIONS, ...FRESH_ONLY];
/** Kept papers can hold files in the same staff folders, so their files are never deleted. */
const KEPT_PAPERS = ["companyDocs", "registers", "resolutions"];
/** Nothing is kept: for "Start fresh". */
const KEEP_NOTHING = { keep: () => false, count: () => 0, emails: new Set(), records: 0 };
const SUB = { requests: ["messages"] };
const SETTLE_MS = Number(process.env.CLEAR_SETTLE_MS ?? 20000);
/** Per-person records, removed with the person. */
const PER_STAFF = ["staffSecurity", "hr_profiles", "payrollProfiles"];

/** One test login for each company position (the technical owner already exists). */
const POSITIONS = ["ceo", "cfo", "coo", "cmo", "accountant", "sales_support", "operations"];

export async function getStatus() {
  const d = await STATUS().get();
  return d.exists ? d.data() : {};
}
/** Seeding switches email off for its duration (lib/email.js reads this). */
export async function seedingNow() {
  try {
    const s = await getStatus();
    return (s.seedingUntil || 0) > Date.now();
  } catch {
    return false;
  }
}

// ---------- reading what a clear would remove ----------
async function allDocs(path, max = 5000) {
  const out = [];
  const s = await db().collection(path).limit(max).get();
  out.push(...s.docs);
  return out;
}
async function allUsers() {
  const out = [];
  let page;
  do {
    page = await adminAuth().listUsers(1000, page?.pageToken);
    out.push(...page.users);
  } while (page.pageToken);
  return out;
}
/** Sign-in accounts a clear removes: every client and every test login. Your Super Admin account and staff
 *  added by hand (not by the test data) stay, and so does a client who paid real money. */
async function accountsToRemove(real) {
  const [users, staff] = await Promise.all([allUsers(), allDocs("staff")]);
  const staffById = Object.fromEntries(staff.map((d) => [d.id, d.data()]));
  const keep = protectedUid();
  return users.filter((u) => {
    if (u.uid === keep || real.emails.has(String(u.email || "").toLowerCase())) return false;
    const s = staffById[u.uid];
    if (isTestEmail(u.email) || s?.testData) return true;
    return !s; // a client (no staff record)
  });
}

export async function preview() {
  const counts = {};
  let all = 0;
  // Without Paystack's answer nothing can be cleared, but the page must still open.
  let why = "";
  const real = await realMoney().catch(
    (e) => ((why = e.message), { keep: () => false, emails: new Set(), records: 0 })
  );
  // Together, not one after another: there are about fifty.
  const [acc, everyone] = await Promise.all([
    accountsToRemove(real),
    accountsToRemove(KEEP_NOTHING),
    ...EVERYTHING.map(async (c) => {
      const docs = await allDocs(c);
      all += docs.length;
      const n = FRESH_ONLY.includes(c) ? 0 : docs.filter((d) => !real.keep(c, d.id)).length;
      if (n) counts[c] = n;
    }),
  ]);
  return {
    real: real.records,
    blocked: why,
    records: Object.values(counts).reduce((a, b) => a + b, 0),
    counts,
    accounts: acc.length,
    staffAccounts: acc.filter((u) => isTestEmail(u.email)).length,
    fresh: { records: all, accounts: everyone.length },
  };
}

// ---------- clear ----------
async function deleteDocs(docs) {
  for (let i = 0; i < docs.length; i += 400) {
    const b = db().batch();
    for (const d of docs.slice(i, i + 400)) b.delete(d.ref);
    await b.commit();
  }
}
async function clearCollection(c, real, keepFiles = null) {
  let n = 0;
  for (;;) {
    // Kept records come back each time, so ask for as many more.
    const docs = (
      await db()
        .collection(c)
        .limit(400 + real.count(c))
        .get()
    ).docs.filter((d) => !real.keep(c, d.id));
    if (!docs.length) return n;
    for (const sub of SUB[c] || [])
      for (const d of docs) await deleteDocs((await db().collection(`${c}/${d.id}/${sub}`).limit(1000).get()).docs);
    if (keepFiles) {
      const paths = [...filesIn(docs.map((d) => d.data()))].filter((p) => !keepFiles.has(p));
      for (let i = 0; i < paths.length; i += 20)
        await Promise.all(
          paths.slice(i, i + 20).map((p) =>
            bucket()
              .file(p)
              .delete({ ignoreNotFound: true })
              .catch((e) => console.error("start fresh file", e.message))
          )
        );
    } else if (c === "files")
      await Promise.all(
        docs.map((d) => {
          const p = d.data().path || d.data().storagePath;
          return p
            ? bucket()
                .file(p)
                .delete({ ignoreNotFound: true })
                .catch(() => {})
            : null;
        })
      );
    await deleteDocs(docs);
    n += docs.length;
  }
}

/** Removes all business records and every client and test login, except what belongs to real money. */
export async function clearAll({ by }) {
  const s = await getStatus();
  if (s.locked) throw new Error("This site is live: test data is switched off.");
  return whileClosed(s, () => clearRecords({ by }));
}
/** Runs `work` while no money can move. */
async function whileClosed(s, work) {
  if ((s.clearingUntil || 0) > Date.now()) throw new Error("The records are already being cleared.");
  // No money moves from here on. What was already under way gets a moment to finish before the real records are listed.
  await STATUS().set({ clearingUntil: Date.now() + CLEARING_MS }, { merge: true });
  try {
    await new Promise((done) => setTimeout(done, SETTLE_MS));
    return await work();
  } finally {
    await STATUS().set({ clearingUntil: 0 }, { merge: true });
  }
}
async function clearRecords({ by }) {
  const real = await realMoney(),
    removed = {};
  for (const c of BUSINESS_COLLECTIONS) {
    const n = await clearCollection(c, real);
    if (n) removed[c] = n;
  }
  if (real.count("journals")) await rebuildBalances();
  const acc = await removeAccounts(real);
  await STATUS().set({ ...NO_TEST_DATA, clearedAt: Date.now(), clearedBy: by || null }, { merge: true });
  return { removed, accounts: acc.length, kept: real.records };
}
const NO_TEST_DATA = { seededAt: null, logins: null, password: null, seedingUntil: 0 };
async function removeAccounts(real) {
  const acc = await accountsToRemove(real);
  for (const u of acc) {
    for (const c of ["staff", ...PER_STAFF])
      await db()
        .collection(c)
        .doc(u.uid)
        .delete()
        .catch(() => {});
    for (const n of (await db().collection("mailNames").where("uid", "==", u.uid).get()).docs) await n.ref.delete();
    await bucket()
      .file(`avatars/${u.uid}`)
      .delete({ ignoreNotFound: true })
      .catch(() => {});
  }
  for (let i = 0; i < acc.length; i += 500) await adminAuth().deleteUsers(acc.slice(i, i + 500).map((u) => u.uid));
  return acc;
}

// ---------- start fresh ----------
/** Private files named anywhere in a record. Website pictures, profile photos and emails are other records' files. */
export function filesIn(v, found = new Set()) {
  if (typeof v === "string") {
    if (/^(staff|quarantine|files|applications|chat)\/[^\s]+\/[^\n]+$/.test(v)) found.add(v);
  } else if (v && typeof v === "object") for (const x of Object.values(v)) filesIn(x, found);
  return found;
}
/** The one-time start: deletes EVERY record, real money included, and every customer and test login. Stays: staff,
 *  positions, settings, prices, website content, company papers and email. Works once; if it stops halfway it can be
 *  pressed again, because it is only marked as done at the end. */
export async function startFresh({ by }) {
  const s = await getStatus();
  if (s.freshAt) throw new Error("This was already done, and it works only once.");
  return whileClosed(s, async () => {
    // A payment under way would arrive with nothing left to match it to.
    const hour = Date.now() - 3600000;
    if ((await allDocs("paymentAttempts")).some((d) => d.data().status === "pending" && d.data().createdMs > hour))
      throw new Error(
        "Someone started an online payment in the last hour. Wait until it is paid or an hour has passed."
      );
    const keepFiles = new Set();
    for (const c of KEPT_PAPERS) for (const d of await allDocs(c)) filesIn(d.data(), keepFiles);
    let records = 0;
    for (const c of EVERYTHING) records += await clearCollection(c, KEEP_NOTHING, keepFiles);
    const acc = await removeAccounts(KEEP_NOTHING);
    // Customers' browsers and phones: no more notices to them.
    await deleteDocs((await allDocs("pushSubs")).filter((d) => !d.data().staff));
    // A closed month belongs to the books that are gone, and would refuse the opening balance.
    await db().collection("settings").doc("main").set({ ledgerLockedThrough: "" }, { merge: true });
    forget("settings");
    const now = Date.now();
    await STATUS().set(
      { ...NO_TEST_DATA, problems: null, locked: true, lockedAt: now, freshAt: now, freshBy: by || null },
      { merge: true }
    );
    return { records, accounts: acc.length };
  });
}
/** Everything "Start fresh" would delete, to keep on a computer. Left out: customers' saved cards and short-lived counters. */
export async function copyOfRecords() {
  const out = {};
  for (const c of EVERYTHING) {
    if (["savedCards", "rateLimits", "idempotency"].includes(c)) continue;
    const docs = await allDocs(c, 20000);
    if (!docs.length) continue;
    out[c] = await Promise.all(
      docs.map(async (d) => {
        const rec = snap(d);
        for (const sub of SUB[c] || []) {
          const more = (await db().collection(`${c}/${d.id}/${sub}`).limit(1000).get()).docs.map(snap);
          if (more.length) rec[sub] = more;
        }
        return rec;
      })
    );
  }
  return out;
}

// ---------- seed ----------
async function upsertUser(email, name, password, { emailVerified = false } = {}) {
  const a = adminAuth();
  try {
    const u = await a.getUserByEmail(email);
    await a.updateUser(u.uid, { password, displayName: name, emailVerified });
    return u;
  } catch (e) {
    if (e.code !== "auth/user-not-found") throw e;
    return a.createUser({ email, password, displayName: name, emailVerified });
  }
}

async function seedAccounts(password) {
  const out = {};
  const plan = [];
  for (const id of POSITIONS) {
    const role = BUILTIN_ROLES[id];
    plan.push({
      key: id,
      roleId: id,
      role: role.name,
      email: role.name.toLowerCase().replace(/ /g, "."),
      name: `Test ${role.name}`,
      divisions: role.scope === "division" ? ["prints"] : [],
    });
  }
  for (const p of plan) {
    const email = `${p.email}@${TEST_DOMAIN}`;
    const u = await upsertUser(email, p.name, password);
    await adminAuth().setCustomUserClaims(u.uid, { staff: true });
    await db()
      .collection("staff")
      .doc(u.uid)
      .set(
        {
          email,
          name: p.name,
          title: `${p.role} (test)`,
          active: true,
          testData: true,
          director: p.roleId === "ceo" || p.roleId === "cfo",
          assignments: [{ roleId: p.roleId, divisions: p.divisions }],
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    out[p.key] = { uid: u.uid, email, name: p.name, role: p.role, divisions: p.divisions };
  }
  for (const [key, name, phone] of [
    ["client", "Test Client", "+234 800 000 0001"],
    ["client2", "Second Test Client", "+234 800 000 0002"],
  ]) {
    const email = `${key}@${TEST_DOMAIN}`;
    const u = await upsertUser(email, name, password, { emailVerified: true });
    await db().collection("customers").doc(email).set(
      {
        email,
        uid: u.uid,
        name,
        phone,
        provider: "password",
        testData: true,
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    out[key] = { uid: u.uid, email, name, role: "Client", divisions: [] };
  }
  return out;
}

function caller(origin) {
  return async function call(who, path, body, staff = true) {
    const c = await signSession({ uid: who.uid, email: who.email, staff, ...(staff ? { mfa: "ok" } : {}) }, 3600);
    const r = await fetch(origin + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Staff as the Android app does it: the staff cookie does not count on the public address.
        ...(staff ? { authorization: `Bearer ${c}` } : { cookie: `zg_client=${c}` }),
        origin,
        "idempotency-key": crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(`${path} ${body.action || ""}: ${r.status} ${j.error || ""}`.trim());
    return j;
  };
}

/** Fake requests, quotes, orders, invoices and payments, made through the site's own API so the books
 *  stay consistent. A step that fails (a setting on this project, say) is skipped and reported. */
async function seedData(A, origin) {
  const call = caller(origin);
  const problems = [];
  const tryStep = async (label, fn) => {
    try {
      return await fn();
    } catch (e) {
      problems.push(`${label}: ${e.message}`);
      return null;
    }
  };
  const opened = Date.now() - 60000;
  const lines = {
    prints: [
      { description: "Printing, 500 copies", qty: 500, unitPrice: 60 },
      { description: "Design", qty: 1, unitPrice: 15000 },
    ],
    multimedia: [{ description: "Half-day shoot", qty: 1, unitPrice: 120000 }],
    apparel: [{ description: "Polo shirt with logo", qty: 40, unitPrice: 6500 }],
    aid: [{ description: "Food pack", qty: 10, unitPrice: 5000 }],
  };
  // Prints has its own people; the COO runs the other divisions and the CFO takes their payments.
  const team = (d) =>
    d === "prints"
      ? { make: A.sales_support, run: A.operations, money: A.sales_support }
      : { make: A.coo, run: A.coo, money: A.cfo };

  async function online(client, division, serviceTitle, answers, city) {
    // A division that is off on the request form still gets a job for this client, recorded by staff.
    if (!takesRequests(await getSettings(), division))
      return call(team(division).make, "/api/admin/requests/new", {
        division,
        serviceTitle,
        source: "phone",
        contact: { name: client.name, phone: "+234 800 000 0001", email: client.email },
        city,
        notes: "Test request (fake data)",
      });
    const r = await call(
      client,
      "/api/requests",
      {
        division,
        serviceTitle,
        answers: { ...answers, notes: "Test request (fake data)" },
        deadline: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
        delivery: "delivery",
        city,
        contact: { name: client.name, phone: "+234 800 000 0001" },
        consent: true,
        openedAt: opened,
      },
      false
    );
    const d = (await db().collection("requests").where("ref", "==", r.ref).limit(1).get()).docs[0];
    return { id: d.id, ref: r.ref };
  }
  const walkIn = (i, name, division, serviceTitle, source) =>
    call(team(division).make, "/api/admin/requests/new", {
      division,
      serviceTitle,
      source,
      contact: {
        name: `${name} (test)`,
        phone: `+234 800 000 01${10 + i}`,
        email: i % 2 ? "" : `${name.split(" ")[0].toLowerCase()}@${TEST_DOMAIN}`,
      },
      city: "Kano",
      notes: "Test request (fake data).",
    });
  // stage: "draft" | "sent" | an order status: how far the job goes.
  async function progress(rq, division, stage, money) {
    const t = team(division);
    const q = await call(t.make, "/api/admin/quotes", {
      action: stage === "draft" ? "save" : "send",
      requestId: rq.id,
      items: lines[division],
      notes: "Test quote",
      validDays: 14,
    });
    if (stage === "draft" || stage === "sent") return;
    // Accepting makes the order and its first invoice.
    await call(t.make, "/api/admin/quotes", {
      action: "mark_accepted",
      quoteId: q.id,
      note: "Accepted by phone (test)",
    });
    const o = (await db().collection("orders").where("requestId", "==", rq.id).limit(1).get()).docs[0];
    if (!o) throw new Error("no order was made");
    if (money)
      await call(t.money, `/api/admin/orders/${o.id}`, {
        action: "payment",
        amount: Math.round(o.data().total * money.share),
        method: money.method || "transfer",
        reference: money.method === "cash" ? "" : `TEST-${rq.ref}`,
        note: "Test payment (no money moved)",
      });
    if (stage !== "confirmed")
      await call(t.run, `/api/admin/orders/${o.id}`, {
        action: "status",
        status: stage,
        note: "Test update",
        notify: false,
      });
  }

  const C = A.client,
    C2 = A.client2;
  const r1 = await tryStep("Online request 1", () =>
    online(C, "prints", "Business cards", { quantity: "500" }, "Kano")
  );
  const r2 = await tryStep("Online request 2", () => online(C, "multimedia", "Event coverage", {}, "Kano"));
  const r3 = await tryStep("Online request 3", () =>
    online(C, "apparel", "Branded T-shirts", { quantity: "40" }, "Kano")
  );
  await tryStep("Online request 4", () => online(C2, "prints", "Flyers", { quantity: "1000" }, "Abuja"));
  const w = [];
  for (const [i, x] of [
    ["Aisha Bello", "prints", "Letterheads", "walk-in"],
    ["Musa Danjuma", "prints", "Roll-up banner", "phone"],
    ["Chidi Okafor", "multimedia", "Product photos", "whatsapp"],
    ["Dayo Adewale", "apparel", "Uniform polos", "referral"],
    ["Emeka Obi", "prints", "Stickers", "walk-in"],
    ["Fatima Yusuf", "aid", "Food pack donation", "phone"],
  ].entries())
    w.push(await tryStep(`Walk-in ${i + 1}`, () => walkIn(i, ...x)));

  const jobs = [
    [r1, "prints", "proof_sent", { share: 0.5 }],
    [r2, "multimedia", "sent"],
    [r3, "apparel", "sent"],
    [w[0], "prints", "in_production", { share: 0.6, method: "cash" }],
    [w[1], "prints", "ready", { share: 0.5 }],
    [w[2], "multimedia", "completed", { share: 1 }],
    [w[3], "apparel", "awaiting_specs", { share: 1 }],
    [w[4], "prints", "draft"],
    [w[5], "aid", "sent"],
  ];
  for (const [rq, d, stage, money] of jobs)
    if (rq) await tryStep(`${rq.ref || "request"} (${d})`, () => progress(rq, d, stage, money));

  return problems;
}

/** Adds the test logins (one for each position, two clients) and fake records. */
export async function seedAll({ origin, by }) {
  const s = await getStatus();
  if (s.locked) throw new Error("This site is live: test data is switched off.");
  if (s.seededAt) throw new Error("Test data is already in. Clear it first to start again.");
  const password = newPassword("Test");
  await STATUS().set({ seedingUntil: Date.now() + 10 * 60000 }, { merge: true });
  try {
    const A = await seedAccounts(password);
    const problems = await seedData(A, origin);
    const logins = Object.values(A).map(({ email, name, role, divisions }) => ({ email, name, role, divisions }));
    await STATUS().set({ seededAt: Date.now(), seededBy: by || null, password, logins, problems }, { merge: true });
    return { logins, password, problems };
  } finally {
    await STATUS().set({ seedingUntil: 0 }, { merge: true });
  }
}
