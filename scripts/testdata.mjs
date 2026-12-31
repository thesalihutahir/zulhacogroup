// Test logins and fake data on the TEST Firebase project, from the command line (for development).
// On the live site the Super Admin does the same from System health → Test data, with no computer needed.
//
//   npm run testdata -- seed     a sign-in for each company position, two test clients, and fake
//                                requests, quotes, orders, invoices, payments and tasks
//   npm run testdata -- purge    removes every business record, every client and every test login
//   npm run testdata -- reset    purge, then seed
//
// It runs the same code as the System health page (lib/testdata.js) through the site's API, starting the
// site locally with email switched off. Needs FIREBASE_SERVICE_ACCOUNT_JSON (raw or base64) and SESSION_SECRET.
// Safety: runs only when the service account's project is listed in TEST_FIREBASE_PROJECTS
// (comma-separated, default "zulhaco-staging"). Logins are written to .testdata-logins.md (git-ignored).
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { spawn } from "child_process";
import { writeFileSync } from "fs";
import crypto from "crypto";

const [cmd] = process.argv.slice(2);
if (!["seed", "purge", "reset"].includes(cmd)) {
  console.log("Usage: npm run testdata -- seed | purge | reset");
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
const auth = getAuth();

function fail(msg) {
  console.error("✖ " + msg);
  process.exit(1);
}
const log = (m) => console.log("• " + m);

// The Super Admin account (PROTECTED_SUPER_ADMIN_UID) runs the test-data actions, as on the site.
async function superAdmin(password) {
  const uid = process.env.PROTECTED_SUPER_ADMIN_UID;
  if (!uid) fail("PROTECTED_SUPER_ADMIN_UID is not set.");
  const email = "super.admin@zulhaco.test";
  try {
    const u = await auth.getUser(uid);
    if (password && /\.test$/.test(u.email || "")) await auth.updateUser(uid, { password, email });
    if (password && /\.test$/.test(u.email || "")) return { uid, email };
    return { uid, email: u.email };
  } catch {
    await auth.createUser({ uid, email, password, displayName: "Test Super Admin" });
    await auth.setCustomUserClaims(uid, { staff: true });
    log(`Created the test Super Admin ${email}.`);
    return { uid, email };
  }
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
  if (await up()) return log(`Using the site already running at ${BASE} (make sure it has no RESEND_API_KEY).`);
  log(`Starting the site at ${BASE} (first start takes a minute)…`);
  const win = process.platform === "win32";
  // Email off: nothing this run does may reach a real inbox.
  server = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    stdio: "ignore",
    shell: win,
    detached: !win,
    env: { ...process.env, RESEND_API_KEY: "" },
  });
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    if (await up()) return;
  }
  fail("The site did not start. Run `npm run dev` yourself, then run this again.");
}

function signedIn(who, staff) {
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
  // Staff as the Android app does it: the staff cookie does not count on the public address.
  return staff ? { authorization: `Bearer ${body}.${sig}` } : { cookie: `zg_client=${body}.${sig}` };
}
async function call(who, path, body, staff = true) {
  const r = await fetch(BASE + path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...signedIn(who, staff),
      origin: BASE,
      "idempotency-key": crypto.randomUUID(),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false)
    throw new Error(`${path} ${body.action || ""}: ${r.status} ${j.error || JSON.stringify(j)}`);
  return j;
}

// ---- Run --------------------------------------------------------------------------------------------------
try {
  const password = process.env.TESTDATA_PASSWORD || ["Zg", "Admin", crypto.randomBytes(4).toString("hex")].join("-");
  const admin = await superAdmin(cmd === "purge" ? null : password);
  await ensureServer();
  if (cmd === "purge" || cmd === "reset") {
    const r = await call(admin, "/api/admin/testdata", { action: "clear", confirm: "CLEAR" });
    log(`Cleared ${Object.values(r.removed).reduce((a, b) => a + b, 0)} records and ${r.accounts} sign-in accounts.`);
  }
  if (cmd === "seed" || cmd === "reset") {
    const r = await call(admin, "/api/admin/testdata", { action: "seed" });
    for (const p of r.problems) console.log("  ! " + p);
    const rows = [
      `| Super Admin | ${admin.email} | All | ${password} |`,
      ...r.logins.map(
        (a) =>
          `| ${a.role} | ${a.email} | ${a.divisions.map((d) => (d === "*" ? "All" : d)).join(", ") || "-"} | ${r.password} |`
      ),
    ].join("\n");
    const md = `# Test logins for ${sa.project_id}\n\nStaff sign in at /admin/login, clients at /account/login.\n\n| Role | Email | Divisions | Password |\n|---|---|---|---|\n${rows}\n`;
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
