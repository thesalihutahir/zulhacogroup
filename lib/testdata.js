import "server-only";
import crypto from "crypto";
import { db, adminAuth, bucket, FieldValue } from "./firebase-admin";
import { signSession } from "./jwt";
import { BUILTIN_ROLES, ALL_DIVISIONS } from "./core/roles.js";
import { protectedUid } from "./roles-store";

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
  "creditNotes",
  "disputes",
  "donations",
  "subscriptions",
  "savedCards",
  "paystackSettlements",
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
const SUB = { requests: ["messages"] };
/** Per-person records, removed with the person. */
const PER_STAFF = ["staffSecurity", "hr_profiles", "payrollProfiles"];

const DIV_NAME = { prints: "Prints", multimedia: "Multimedia", apparel: "Apparel", aid: "Aid" };
const NAMES = {
  technical_lead: "Test Tech Lead",
  technical_support: "Test Tech Support",
  ceo: "Test CEO",
  cfo: "Test CFO",
  cmo: "Test CMO",
  coo: "Test COO",
  division_head: "Test Prints Head",
  division_finance: "Test Prints Finance",
  division_marketing: "Test Prints Marketing",
  operations: "Test Prints Operations",
  sales_support: "Test Prints Sales",
  creative: "Test Multimedia Creative",
  content_editor: "Test Content Editor",
};
const DIVS_FOR = { creative: ["multimedia"], content_editor: ALL_DIVISIONS };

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
 *  added by hand (not by the test data) stay. */
async function accountsToRemove() {
  const [users, staff] = await Promise.all([allUsers(), allDocs("staff")]);
  const staffById = Object.fromEntries(staff.map((d) => [d.id, d.data()]));
  const keep = protectedUid();
  return users.filter((u) => {
    if (u.uid === keep) return false;
    const s = staffById[u.uid];
    if (isTestEmail(u.email) || s?.testData) return true;
    return !s; // a client (no staff record)
  });
}

export async function preview() {
  const counts = {};
  for (const c of BUSINESS_COLLECTIONS) {
    const n = (await allDocs(c)).length;
    if (n) counts[c] = n;
  }
  const acc = await accountsToRemove();
  return {
    records: Object.values(counts).reduce((a, b) => a + b, 0),
    counts,
    accounts: acc.length,
    staffAccounts: acc.filter((u) => isTestEmail(u.email)).length,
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
async function clearCollection(c) {
  let n = 0;
  for (;;) {
    const docs = (await db().collection(c).limit(400).get()).docs;
    if (!docs.length) return n;
    for (const sub of SUB[c] || [])
      for (const d of docs) await deleteDocs((await db().collection(`${c}/${d.id}/${sub}`).limit(1000).get()).docs);
    if (c === "files")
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

/** Removes all business records and every client and test login. With `lock`, test data can never be added
 *  again on this project (the go-live step). */
export async function clearAll({ by, lock = false }) {
  const s = await getStatus();
  if (s.locked) throw new Error("This site is live: test data is switched off.");
  const removed = {};
  for (const c of BUSINESS_COLLECTIONS) {
    const n = await clearCollection(c);
    if (n) removed[c] = n;
  }
  const acc = await accountsToRemove();
  for (const u of acc) {
    for (const c of ["staff", ...PER_STAFF])
      await db()
        .collection(c)
        .doc(u.uid)
        .delete()
        .catch(() => {});
    await bucket()
      .file(`avatars/${u.uid}`)
      .delete({ ignoreNotFound: true })
      .catch(() => {});
  }
  for (let i = 0; i < acc.length; i += 500) await adminAuth().deleteUsers(acc.slice(i, i + 500).map((u) => u.uid));
  await STATUS().set(
    {
      seededAt: null,
      logins: null,
      password: null,
      seedingUntil: 0,
      clearedAt: Date.now(),
      clearedBy: by || null,
      ...(lock ? { locked: true, lockedAt: Date.now() } : {}),
    },
    { merge: true }
  );
  return { removed, accounts: acc.length };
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
  for (const role of Object.values(BUILTIN_ROLES)) {
    if (role.id === "super_admin") continue; // you are the Super Admin
    if (role.id === "staff") {
      for (const d of ALL_DIVISIONS)
        plan.push({
          key: `staff_${d}`,
          roleId: "staff",
          role: role.name,
          email: `staff.${d}`,
          name: `Test ${DIV_NAME[d] || d} Staff`,
          divisions: [d],
        });
      continue;
    }
    plan.push({
      key: role.id,
      roleId: role.id,
      role: role.name,
      email: role.id.replace(/_/g, "."),
      name: NAMES[role.id] || `Test ${role.name}`,
      divisions: role.scope === "division" ? DIVS_FOR[role.id] || ["prints"] : ["*"],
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
        cookie: `zg_session=${c}`,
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

/** Fake requests, quotes, orders, invoices, payments and tasks, made through the site's own API so the books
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
  const S = A.sales_support,
    H = A.division_head,
    OPS = A.operations,
    PF = A.division_finance,
    CEO = A.ceo,
    CFO = A.cfo;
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
  // Prints has its own team; the other divisions go through the CEO and CFO.
  const team = (d) =>
    d === "prints" ? { make: S, approve: H, run: OPS, money: PF } : { make: CEO, approve: CFO, run: CEO, money: CFO };

  async function online(client, division, serviceTitle, answers, city) {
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
  // stage: "draft" | "pending" | "sent" | "accepted" | an order status: how far the job goes.
  async function progress(rq, division, stage, money) {
    const t = team(division);
    const q = await call(t.make, "/api/admin/quotes", {
      action: stage === "draft" ? "save" : "submit",
      requestId: rq.id,
      items: lines[division],
      notes: "Test quote",
      validDays: 14,
    });
    if (stage === "draft" || stage === "pending") return;
    await call(t.approve, "/api/admin/quotes", { action: "approve_send", quoteId: q.id });
    if (stage === "sent") return;
    await call(t.make, "/api/admin/quotes", {
      action: "mark_accepted",
      quoteId: q.id,
      note: "Accepted by phone (test)",
    });
    if (stage === "accepted") return;
    const o = await call(t.run, "/api/admin/orders", { quoteId: q.id });
    if (stage !== "confirmed")
      await call(t.run, `/api/admin/orders/${o.id}`, {
        action: "status",
        status: stage,
        note: "Test update",
        notify: false,
      });
    if (!money) return;
    const inv = await call(t.money, "/api/admin/invoices", {
      action: "create",
      orderId: o.id,
      kind: money.kind,
      percent: 50,
      notes: "Test invoice",
    });
    if (money.pay)
      await call(t.money, `/api/admin/orders/${o.id}`, {
        action: "payment",
        amount: money.pay === "full" ? inv.total : Math.round(inv.total / 2),
        method: money.method || "transfer",
        reference: `TEST-${inv.number}`,
        note: "Test payment (no money moved)",
        invoiceId: inv.id,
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
    [r1, "prints", "proof_sent", { kind: "deposit", pay: "half" }],
    [r2, "multimedia", "sent"],
    [r3, "apparel", "pending"],
    [w[0], "prints", "in_production", { kind: "deposit", pay: "full", method: "cash" }],
    [w[1], "prints", "ready", { kind: "full", pay: "half" }],
    [w[2], "multimedia", "completed", { kind: "deposit" }],
    [w[3], "apparel", "awaiting_specs", { kind: "full", pay: "full" }],
    [w[4], "prints", "draft"],
    [w[5], "aid", "sent"],
  ];
  for (const [rq, d, stage, money] of jobs)
    if (rq) await tryStep(`${rq.ref || "request"} (${d})`, () => progress(rq, d, stage, money));

  // A task for each division's staff, so My work and the activity log have something in them.
  const due = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  for (const [from, title, d] of [
    [H, "Send proof for letterheads", "prints"],
    [CEO, "Edit the product photos", "multimedia"],
    [CEO, "Count polo sizes for the uniform order", "apparel"],
    [CEO, "Pack the food donation", "aid"],
  ])
    await tryStep(`Task for ${d} staff`, () =>
      call(from, "/api/admin/tasks", {
        action: "create",
        task: {
          title,
          division: d,
          assignedTo: A[`staff_${d}`].uid,
          dueDate: due,
          priority: "normal",
          description: "Test task",
        },
      })
    );
  await tryStep("Task for Prints sales", () =>
    call(H, "/api/admin/tasks", {
      action: "create",
      task: {
        title: "Confirm banner size with customer",
        division: "prints",
        assignedTo: S.uid,
        dueDate: due,
        priority: "normal",
        description: "Test task",
      },
    })
  );
  return problems;
}

/** Adds the test logins (one per role, Staff for each division, two clients) and fake records. */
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
