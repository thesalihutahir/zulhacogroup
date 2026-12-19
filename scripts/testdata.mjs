// Test logins and fake data for a TEST Firebase project, in one command. Never for the live project.
//
//   npm run testdata -- seed     one login per role + two test clients + fake requests, quotes, orders, invoices,
//                                payments and tasks. Starts the site locally if it is not already running.
//   npm run testdata -- purge    deletes EVERY document and EVERY sign-in account in the test project.
//   npm run testdata -- reset    purge, then seed.
//
// Needs FIREBASE_SERVICE_ACCOUNT_JSON (raw or base64) and SESSION_SECRET, as for the site itself.
// Safety: runs only when the service account's project is listed in TEST_FIREBASE_PROJECTS
// (comma-separated, default "zulhaco-staging"). The live project must never be listed there.
// Logins are written to .testdata-logins.md (git-ignored). Set TESTDATA_PASSWORD to choose the password.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { spawn } from "child_process";
import { writeFileSync } from "fs";
import { createInterface } from "readline/promises";
import crypto from "crypto";
import { BUILTIN_ROLES, ALL_DIVISIONS } from "../lib/core/roles.js";

const [cmd, ...flags] = process.argv.slice(2);
const YES = flags.includes("--yes");
if (!["seed", "purge", "reset"].includes(cmd)) {
  console.log("Usage: npm run testdata -- seed | purge | reset  [--yes]");
  process.exit(1);
}

// ---- Safety: test projects only -------------------------------------------------------------------------
const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
if (!raw) fail("FIREBASE_SERVICE_ACCOUNT_JSON is not set.");
const sa = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString());
const allowed = (process.env.TEST_FIREBASE_PROJECTS || "zulhaco-staging")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (!allowed.includes(sa.project_id))
  fail(
    `Refusing to touch "${sa.project_id}": it is not a test project. Only ${allowed.join(", ")} may be used (TEST_FIREBASE_PROJECTS).`
  );
const pub = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
if (pub && pub !== sa.project_id)
  fail(`The site points at "${pub}" but the service account is for "${sa.project_id}". Fix the environment first.`);

initializeApp({ credential: cert(sa) });
const db = getFirestore(),
  auth = getAuth();
const PROJECT = sa.project_id,
  DOMAIN = `${PROJECT}.test`;

function fail(msg) {
  console.error("✖ " + msg);
  process.exit(1);
}
const log = (m) => console.log("• " + m);

// ---- Purge ------------------------------------------------------------------------------------------------
async function purge() {
  if (!YES) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const a = await rl.question(
      `This deletes ALL data and ALL sign-in accounts in "${PROJECT}". Type the project name to continue: `
    );
    rl.close();
    if (a.trim() !== PROJECT) fail("Not confirmed. Nothing was deleted.");
  }
  const cols = await db.listCollections();
  for (const c of cols) await db.recursiveDelete(c);
  log(`Deleted ${cols.length} collections.`);
  let n = 0,
    page;
  do {
    page = await auth.listUsers(1000, page?.pageToken);
    if (page.users.length) await auth.deleteUsers(page.users.map((u) => u.uid));
    n += page.users.length;
  } while (page.pageToken);
  log(`Deleted ${n} sign-in accounts.`);
}

// ---- Seed: accounts ---------------------------------------------------------------------------------------
const DIVS_FOR = { creative: ["multimedia"], content_editor: ALL_DIVISIONS };
const NAMES = {
  super_admin: "Test Super Admin",
  technical_lead: "Test Tech Lead",
  technical_support: "Test Tech Support",
  ceo: "Test CEO",
  cfo: "Test CFO",
  cmo: "Test CMO",
  division_head: "Test Prints Head",
  division_finance: "Test Prints Finance",
  division_marketing: "Test Prints Marketing",
  operations: "Test Prints Operations",
  sales_support: "Test Prints Sales",
  creative: "Test Multimedia Creative",
  content_editor: "Test Content Editor",
  staff: "Test Prints Staff",
};

async function upsertUser(email, name, password, extra = {}, uid = null) {
  try {
    const u = await auth.getUserByEmail(email);
    await auth.updateUser(u.uid, { password, displayName: name, ...extra });
    return u;
  } catch {
    return auth.createUser({ ...(uid ? { uid } : {}), email, displayName: name, password, ...extra });
  }
}

async function seedAccounts(password) {
  const out = {};
  for (const role of Object.values(BUILTIN_ROLES)) {
    const id = role.id,
      email = `${id.replace(/_/g, ".")}@${DOMAIN}`,
      name = NAMES[id] || `Test ${role.name}`;
    const divisions = role.scope === "division" ? DIVS_FOR[id] || ["prints"] : ["*"];
    const protectedUid = id === "super_admin" ? process.env.PROTECTED_SUPER_ADMIN_UID || null : null;
    const u = await upsertUser(email, name, password, {}, protectedUid);
    await auth.setCustomUserClaims(u.uid, { staff: true });
    await db
      .collection("staff")
      .doc(u.uid)
      .set(
        {
          email,
          name,
          title: `${role.name} (test)`,
          active: true,
          testData: true,
          assignments: [{ roleId: id, divisions }],
          ...(protectedUid && u.uid === protectedUid ? { protected: true } : {}),
        },
        { merge: true }
      );
    out[id] = { uid: u.uid, email, name, role: role.name, divisions };
  }
  for (const [key, name, phone] of [
    ["client", "Test Client", "+234 800 000 0001"],
    ["client2", "Second Test Client", "+234 800 000 0002"],
  ]) {
    const email = `${key}@${DOMAIN}`;
    const u = await upsertUser(email, name, password, { emailVerified: true });
    await db.collection("customers").doc(email).set(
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
  const win = [540, 1020];
  await db
    .collection("settings")
    .doc("main")
    .set(
      {
        schedule: { 0: null, 1: win, 2: win, 3: win, 4: win, 5: [540, 750], 6: win },
        notifyEmails: [`ops@${DOMAIN}`],
        quoteTier1Limit: 50000000,
        allowSelfApproval: false,
        depositPercent: 50,
      },
      { merge: true }
    );
  log(`Created or refreshed ${Object.keys(out).length} logins.`);
  return out;
}

// ---- Seed: business data, made through the site's own API so the books stay consistent ----------------------
const PORT = Number(process.env.TESTDATA_PORT || 3005),
  BASE = `http://localhost:${PORT}`;
let server = null;

async function up() {
  try {
    return (await fetch(BASE + "/admin/login")).ok;
  } catch {
    return false;
  }
}
async function ensureServer() {
  if (await up()) return log(`Using the site already running at ${BASE}.`);
  log(`Starting the site at ${BASE} (first start takes a minute)…`);
  const win = process.platform === "win32";
  server = spawn("npx", ["next", "dev", "-p", String(PORT)], { stdio: "ignore", shell: win, detached: !win });
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    if (await up()) return;
  }
  fail("The site did not start. Run `npm run dev` yourself, then run this again.");
}

function cookie(who, staff) {
  if (!process.env.SESSION_SECRET) fail("SESSION_SECRET is not set.");
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({
      uid: who.uid,
      email: who.email,
      staff,
      ...(staff ? { mfa: "ok" } : {}),
      iat: now,
      exp: now + 3600,
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", process.env.SESSION_SECRET).update(body).digest("base64url");
  return `zg_session=${body}.${sig}`;
}
async function call(who, path, body, staff = true) {
  const r = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: cookie(who, staff),
      origin: BASE,
      "idempotency-key": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false)
    throw new Error(`${path} ${body.action || ""}: ${r.status} ${j.error || JSON.stringify(j)}`);
  return j;
}

async function seedData(A) {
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
  // Staff and approver for each division: Prints has its own team; the others go through the CEO and CFO.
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
        deadline: "2027-01-31",
        delivery: "delivery",
        city,
        contact: { name: client.name, phone: "+234 800 000 0001" },
        consent: true,
        openedAt: opened,
      },
      false
    );
    // The public form answers with the reference only; look the request up by it.
    const d = (await db.collection("requests").where("ref", "==", r.ref).limit(1).get()).docs[0];
    return { id: d.id, ref: r.ref };
  }
  async function walkIn(i, name, division, serviceTitle, source) {
    return call(team(division).make, "/api/admin/requests/new", {
      division,
      serviceTitle,
      source,
      contact: {
        name: `${name} (test)`,
        phone: `+234 800 000 01${10 + i}`,
        email: i % 2 ? "" : `${name.split(" ")[0].toLowerCase()}@${DOMAIN}`,
      },
      city: "Kano",
      notes: "Test request (fake data).",
    });
  }
  // stage: "draft" | "pending" | "sent" | "accepted" | number (order status) — how far the job goes.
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
    if (!money) return o;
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
        note: "Test payment",
        invoiceId: inv.id,
      });
    return o;
  }

  const C = A.client,
    C2 = A.client2;
  const r1 = await online(C, "prints", "Business cards", { quantity: "500", size: "85 x 55 mm" }, "Kano");
  const r2 = await online(C, "multimedia", "Event coverage", { date: "2027-01-20" }, "Kano");
  const r3 = await online(C, "apparel", "Branded T-shirts", { quantity: "40", sizes: "S-XL" }, "Kano");
  await online(C2, "prints", "Flyers", { quantity: "1000" }, "Abuja");
  const w = [];
  for (const [i, x] of [
    ["Aisha Bello", "prints", "Letterheads", "walk-in"],
    ["Musa Danjuma", "prints", "Roll-up banner", "phone"],
    ["Chidi Okafor", "multimedia", "Product photos", "whatsapp"],
    ["Dayo Adewale", "apparel", "Uniform polos", "referral"],
    ["Emeka Obi", "prints", "Stickers", "walk-in"],
    ["Fatima Yusuf", "aid", "Food pack donation", "phone"],
  ].entries())
    w.push({ ...(await walkIn(i, ...x)), division: x[1] });

  await progress(r1, "prints", "proof_sent", { kind: "deposit", pay: "half" }); // client: job in progress, invoice part paid
  await progress(r2, "multimedia", "sent"); // client: quote waiting for them
  await progress(r3, "apparel", "pending"); // waiting for approval
  const orders = [
    await progress(w[0], "prints", "in_production", { kind: "deposit", pay: "full", method: "cash" }),
    await progress(w[1], "prints", "ready", { kind: "full", pay: "half" }),
    await progress(w[2], "multimedia", "completed", { kind: "deposit" }),
    await progress(w[3], "apparel", "awaiting_specs", { kind: "full", pay: "full" }),
  ];
  await progress(w[4], "prints", "draft");
  await progress(w[5], "aid", "sent");

  // Tasks, so My work and the activity log have something to show.
  void orders;
  for (const [title, to] of [
    ["Send proof for letterheads", A.staff],
    ["Confirm banner size with customer", A.sales_support],
  ])
    await call(H, "/api/admin/tasks", {
      action: "create",
      task: {
        title,
        division: "prints",
        assignedTo: to.uid,
        dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        priority: "normal",
        description: "Test task",
      },
    });
  log("Created requests, quotes, orders, invoices, payments and tasks.");
}

// ---- Run --------------------------------------------------------------------------------------------------
try {
  if (cmd === "purge" || cmd === "reset") await purge();
  if (cmd === "seed" || cmd === "reset") {
    const existing = (await db.collection("requests").limit(1).get()).size;
    if (existing && cmd === "seed") fail("This project already has requests. Use `reset` to start clean.");
    const password = process.env.TESTDATA_PASSWORD || `Test-${crypto.randomBytes(4).toString("hex")}`;
    const A = await seedAccounts(password);
    await ensureServer();
    await seedData(A);
    const rows = Object.values(A)
      .map((a) => `| ${a.role} | ${a.email} | ${a.divisions.map((d) => (d === "*" ? "All" : d)).join(", ") || "-"} |`)
      .join("\n");
    const md = `# Test logins for ${PROJECT}\n\nPassword for every account: \`${password}\`\n\nStaff sign in at /admin/login, clients at /account/login.\n\n| Role | Email | Divisions |\n|---|---|---|\n${rows}\n`;
    writeFileSync(".testdata-logins.md", md);
    console.log("\n" + md + "\nSaved to .testdata-logins.md");
  }
} catch (e) {
  console.error("✖ " + e.message);
  process.exitCode = 1;
} finally {
  // Stop the site we started, with everything it started (npx runs Next.js as a child process).
  if (server)
    try {
      if (process.platform === "win32") spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
      else process.kill(-server.pid);
    } catch {}
}
