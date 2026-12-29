import "server-only";
// A small, edge-compatible replacement for the parts of firebase-admin this project uses.
// It talks to Google's REST APIs (Firestore, Cloud Storage, Identity Toolkit) with a service-account token,
// so it runs on Cloudflare Workers as well as Node. The call style intentionally mirrors firebase-admin.
import { signRS256, fromB64u, decodePart } from "./jwt";
import { announce } from "./live";

// ---------- credentials ----------
let _creds;
function creds() {
  if (_creds) return _creds;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not set");
  _creds = JSON.parse(raw.startsWith("{") ? raw : atob(raw));
  return _creds;
}
export const firebaseReady = () => !!(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
const P = () => creds().project_id;

let _tok = null;
async function token() {
  if (_tok && _tok.exp > Date.now() + 60000) return _tok.v;
  const sa = creds(),
    now = Math.floor(Date.now() / 1000);
  const jwt = await signRS256(
    {
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    },
    sa.private_key
  );
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error("Google auth failed: " + (j.error_description || j.error));
  _tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return _tok.v;
}
async function g(url, { method = "GET", body, raw = false } = {}) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(j.error?.message || `Google API error ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return j;
}

/** Send one Firebase Cloud Messaging (v1) message. Returns the HTTP status and body; never throws on a 4xx. */
export async function fcmSend(body) {
  const r = await g(`https://fcm.googleapis.com/v1/projects/${P()}/messages:send`, { method: "POST", body, raw: true });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

// ---------- values ----------
export class Timestamp {
  constructor(ms) {
    this.ms = ms;
  }
  toMillis() {
    return this.ms;
  }
  toDate() {
    return new Date(this.ms);
  }
}
class Sentinel {
  constructor(kind, arg) {
    this.kind = kind;
    this.arg = arg;
  }
}
export const FieldValue = {
  serverTimestamp: () => new Sentinel("ts"),
  increment: (n) => new Sentinel("inc", n),
  arrayUnion: (...els) => new Sentinel("union", els),
  delete: () => new Sentinel("del"), // remove a field (use with update or merge)
};
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (v instanceof Timestamp) return { timestampValue: new Date(v.ms).toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return {
    mapValue: {
      fields: Object.fromEntries(
        Object.entries(v)
          .filter(([, x]) => x !== undefined)
          .map(([k, x]) => [k, enc(x)])
      ),
    },
  };
}
function dec(v) {
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("timestampValue" in v) return new Timestamp(Date.parse(v.timestampValue));
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
}
const decFields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, x]) => [k, dec(x)]));

// ---------- Firestore ----------
const base = () => `https://firestore.googleapis.com/v1/projects/${P()}/databases/(default)/documents`;
const docName = (path) => `projects/${P()}/databases/(default)/documents/${path}`;
const newId = () => {
  const c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const a = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(a, (x) => c[x % 62]).join("");
};

function setDeep(obj, dotted, value) {
  const parts = dotted.split(".");
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] = o[parts[i]] || {};
  o[parts[parts.length - 1]] = value;
}
function buildWrite(path, data, mode) {
  const fields = {},
    mask = [],
    transforms = [];
  for (const [k, v] of Object.entries(data)) {
    if (v instanceof Sentinel) {
      if (v.kind === "ts") transforms.push({ fieldPath: k, setToServerValue: "REQUEST_TIME" });
      else if (v.kind === "inc") transforms.push({ fieldPath: k, increment: enc(v.arg) });
      else if (v.kind === "union") transforms.push({ fieldPath: k, appendMissingElements: { values: v.arg.map(enc) } });
      else if (v.kind === "del") mask.push(k); // named in the mask but given no value: Firestore deletes it
    } else if (v !== undefined) {
      setDeep(fields, k, v);
      mask.push(k);
    }
  }
  const w = {
    update: { name: docName(path), fields: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, enc(x)])) },
  };
  if (mode === "merge" || mode === "update") w.updateMask = { fieldPaths: mask };
  if (mode === "update") w.currentDocument = { exists: true };
  if (mode === "create") w.currentDocument = { exists: false };
  if (transforms.length) w.updateTransforms = transforms;
  return w;
}
const commit = async (writes, transaction) => {
  const r = await g(`${base()}:commit`, { method: "POST", body: { writes, ...(transaction ? { transaction } : {}) } });
  announce(writes, async (path) => (await new DocRef(path).get()).data()); // open pages update themselves
  return r;
};

class DocSnap {
  constructor(path, doc) {
    this.ref = new DocRef(path);
    this.id = this.ref.id;
    this.exists = !!doc;
    this._d = doc ? decFields(doc.fields) : undefined;
  }
  data() {
    return this._d;
  }
}
class DocRef {
  constructor(path) {
    this.path = path;
    this.id = path.split("/").pop();
  }
  collection(name) {
    return new Query(`${this.path}/${name}`);
  }
  async get(txId) {
    const r = await g(`${base()}/${this.path}${txId ? `?transaction=${encodeURIComponent(txId)}` : ""}`, { raw: true });
    if (r.status === 404) return new DocSnap(this.path, null);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || "Firestore read failed");
    return new DocSnap(this.path, j);
  }
  async set(data, opts = {}) {
    await commit([buildWrite(this.path, data, opts.merge ? "merge" : "set")]);
  }
  async update(data) {
    await commit([buildWrite(this.path, data, "update")]);
  }
  async delete() {
    await commit([{ delete: docName(this.path) }]);
  }
  async create(data) {
    await commit([buildWrite(this.path, data, "create")]);
  }
}
class Query {
  constructor(coll, filters = [], orders = [], lim = null, after = null) {
    this.path = coll;
    this.filters = filters;
    this.orders = orders;
    this.lim = lim;
    this.after = after;
  }
  doc(id) {
    return new DocRef(`${this.path}/${id || newId()}`);
  }
  async add(data) {
    const ref = this.doc();
    await commit([buildWrite(ref.path, data, "create")]);
    return ref;
  }
  where(field, op, value) {
    if (op !== "==" && op !== "array-contains") throw new Error("Only == and array-contains filters are supported");
    return new Query(this.path, [...this.filters, { field, op, value }], this.orders, this.lim, this.after);
  }
  orderBy(field, dir = "asc") {
    return new Query(this.path, this.filters, [...this.orders, { field, dir }], this.lim, this.after);
  }
  limit(n) {
    return new Query(this.path, this.filters, this.orders, n, this.after);
  }
  /** The next page: only what comes after this value of the field the list is ordered by. */
  startAfter(value) {
    return new Query(this.path, this.filters, this.orders, this.lim, value);
  }
  async get() {
    const parts = this.path.split("/"),
      collectionId = parts.pop(),
      parent = parts.join("/");
    const sq = { from: [{ collectionId }] };
    const fl = this.filters.map(({ field, op, value }) =>
      value === null
        ? { unaryFilter: { field: { fieldPath: field }, op: "IS_NULL" } }
        : {
            fieldFilter: {
              field: { fieldPath: field },
              op: op === "==" ? "EQUAL" : "ARRAY_CONTAINS",
              value: enc(value),
            },
          }
    );
    if (fl.length === 1) sq.where = fl[0];
    else if (fl.length > 1) sq.where = { compositeFilter: { op: "AND", filters: fl } };
    if (this.orders.length)
      sq.orderBy = this.orders.map((o) => ({
        field: { fieldPath: o.field },
        direction: o.dir === "desc" ? "DESCENDING" : "ASCENDING",
      }));
    if (this.after !== null) sq.startAt = { values: [enc(this.after)], before: false };
    if (this.lim) sq.limit = this.lim;
    const rows = await g(`${base()}${parent ? "/" + parent : ""}:runQuery`, {
      method: "POST",
      body: { structuredQuery: sq },
    });
    const docs = rows
      .filter((r) => r.document)
      .map((r) => new DocSnap(r.document.name.split("/documents/")[1], r.document));
    return { docs, empty: docs.length === 0, size: docs.length };
  }
}
class Batch {
  constructor() {
    this.w = [];
  }
  set(ref, data, opts = {}) {
    this.w.push(buildWrite(ref.path, data, opts.merge ? "merge" : "set"));
  }
  update(ref, data) {
    this.w.push(buildWrite(ref.path, data, "update"));
  }
  create(ref, data) {
    this.w.push(buildWrite(ref.path, data, "create"));
  }
  delete(ref) {
    this.w.push({ delete: docName(ref.path) });
  }
  async commit() {
    if (this.w.length) await commit(this.w);
  }
}
const store = {
  collection: (name) => new Query(name),
  batch: () => new Batch(),
  /** Read-then-write transaction. Retried (up to 5 tries) when Firestore aborts it because of a concurrent change;
   *  rolled back when `fn` throws, so nothing is written. */
  async runTransaction(fn, { attempts = 5 } = {}) {
    for (let i = 1; ; i++) {
      const { transaction } = await g(`${base()}:beginTransaction`, { method: "POST", body: {} });
      const writes = [];
      const tx = {
        get: (ref) => ref.get(transaction),
        set: (ref, data, o = {}) => writes.push(buildWrite(ref.path, data, o.merge ? "merge" : "set")),
        update: (ref, d) => writes.push(buildWrite(ref.path, d, "update")),
        create: (ref, d) => writes.push(buildWrite(ref.path, d, "create")),
        delete: (ref) => writes.push({ delete: docName(ref.path) }),
      };
      let out;
      try {
        out = await fn(tx);
      } catch (e) {
        await g(`${base()}:rollback`, { method: "POST", body: { transaction } }).catch(() => {});
        throw e;
      }
      try {
        await commit(writes, transaction);
        return out;
      } catch (e) {
        const contention = e.status === 409 && !/already exists/i.test(e.message || "");
        if (!contention || i >= attempts) throw e;
        await new Promise((r) => setTimeout(r, 40 * 2 ** i + Math.random() * 40));
      }
    }
  },
};
export const db = () => store;

// ---------- Cloud Storage ----------
const bkt = () => process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
const obj = (p) => `https://storage.googleapis.com/storage/v1/b/${bkt()}/o/${encodeURIComponent(p)}`;
class GFile {
  constructor(path) {
    this.path = path;
  }
  async getMetadata() {
    const r = await g(obj(this.path), { raw: true });
    if (!r.ok) {
      const e = new Error("not found");
      e.status = r.status;
      throw e;
    }
    return [await r.json()];
  }
  async exists() {
    const r = await g(obj(this.path), { raw: true });
    return [r.ok];
  }
  async download() {
    const r = await g(`${obj(this.path)}?alt=media`, { raw: true });
    if (!r.ok) throw new Error("download failed " + r.status);
    return [Buffer.from(await r.arrayBuffer())];
  }
  /** The first `n` bytes, to see what a file really is without fetching all of it. */
  async head(n = 32) {
    const r = await fetch(`${obj(this.path)}?alt=media`, {
      headers: { Authorization: `Bearer ${await token()}`, Range: `bytes=0-${n - 1}` },
    });
    if (!r.ok) throw new Error("download failed " + r.status);
    return Buffer.from(await r.arrayBuffer()).subarray(0, n);
  }
  stream() {
    return g(`${obj(this.path)}?alt=media`, { raw: true });
  }
  /** Upload bytes (Buffer or Uint8Array) as one object. */
  async save(bytes, { contentType = "application/octet-stream", cacheControl = "private, max-age=0" } = {}) {
    const url = `https://storage.googleapis.com/upload/storage/v1/b/${bkt()}/o?uploadType=multipart&name=${encodeURIComponent(this.path)}`;
    const boundary = "zg" + Math.random().toString(36).slice(2);
    const meta = JSON.stringify({ name: this.path, contentType, cacheControl });
    const enc = new TextEncoder();
    const head = enc.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`
    );
    const tail = enc.encode(`\r\n--${boundary}--`);
    const body = new Uint8Array(head.length + bytes.length + tail.length);
    body.set(head, 0);
    body.set(bytes, head.length);
    body.set(tail, head.length + bytes.length);
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${await token()}`, "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    if (!r.ok) throw new Error("upload failed " + r.status);
  }
  /** Starts a resumable upload of exactly `size` bytes and returns its session URL; whoever holds the URL can send
   *  the bytes (one week), so it is only given to the person who asked for it. `origin`: the website's own address when a
   *  browser will send the bytes, so storage lets that page (and no other) do it. */
  async uploadSession({ contentType = "application/octet-stream", size, origin = null }) {
    const url = `https://storage.googleapis.com/upload/storage/v1/b/${bkt()}/o?uploadType=resumable&name=${encodeURIComponent(this.path)}`;
    const r = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await token()}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": contentType,
        "X-Upload-Content-Length": String(size),
        ...(origin ? { Origin: origin } : {}),
      },
      body: JSON.stringify({ name: this.path, contentType }),
    });
    if (!r.ok) throw new Error("upload session failed " + r.status);
    return r.headers.get("location");
  }
  async copy(dest) {
    await g(`${obj(this.path)}/copyTo/b/${bkt()}/o/${encodeURIComponent(dest.path)}`, { method: "POST", body: {} });
  }
  async delete(opts = {}) {
    const r = await g(obj(this.path), { method: "DELETE", raw: true });
    if (!r.ok && !(opts.ignoreNotFound && r.status === 404)) throw new Error("delete failed " + r.status);
  }
}
export const bucket = () => ({ file: (p) => new GFile(p) });

// ---------- Auth (Identity Toolkit + ID-token verification) ----------
const itk = (path, body) =>
  g(`https://identitytoolkit.googleapis.com/v1/projects/${P()}/${path}`, { method: "POST", body });
/** One of Firebase's own links, made without Firebase emailing it: we send it in our design. */
const actionLink = async (requestType, email, continueUrl, more = {}) =>
  (
    await itk("accounts:sendOobCode", {
      requestType,
      email,
      returnOobLink: true,
      ...(continueUrl ? { continueUrl } : {}),
      ...more,
    })
  ).oobLink;
let _jwks = null;
async function jwks() {
  if (_jwks && _jwks.exp > Date.now()) return _jwks.keys;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  const j = await r.json();
  _jwks = { keys: j.keys, exp: Date.now() + 3600000 };
  return j.keys;
}
const auth = {
  async verifyIdToken(idToken) {
    const [h, p, s] = String(idToken || "").split(".");
    if (!h || !p || !s) throw new Error("bad token");
    const head = decodePart(h),
      payload = decodePart(p),
      now = Date.now() / 1000;
    const jwk = (await jwks()).find((k) => k.kid === head.kid);
    if (head.alg !== "RS256" || !jwk) throw new Error("unknown key");
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
      "verify",
    ]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64u(s), new TextEncoder().encode(`${h}.${p}`));
    if (
      !ok ||
      payload.aud !== P() ||
      payload.iss !== `https://securetoken.google.com/${P()}` ||
      payload.exp < now ||
      payload.iat > now + 300 ||
      !payload.sub
    )
      throw new Error("invalid token");
    return { ...payload, uid: payload.sub };
  },
  async getUserByEmail(email) {
    const j = await itk("accounts:lookup", { email: [email] });
    const u = j.users?.[0];
    if (!u) {
      const e = new Error("user not found");
      e.code = "auth/user-not-found";
      throw e;
    }
    return { uid: u.localId, email: u.email, emailVerified: !!u.emailVerified, disabled: !!u.disabled };
  },
  async createUser({ email, password, displayName, emailVerified = false, uid }) {
    const j = await itk("accounts", { email, password, displayName, emailVerified, ...(uid ? { localId: uid } : {}) });
    return { uid: j.localId, email };
  },
  /** One page of sign-in accounts: { users: [{ uid, email }], pageToken }. */
  async listUsers(maxResults = 1000, pageToken) {
    const q = new URLSearchParams({
      maxResults: String(maxResults),
      ...(pageToken ? { nextPageToken: pageToken } : {}),
    });
    const j = await g(`https://identitytoolkit.googleapis.com/v1/projects/${P()}/accounts:batchGet?${q}`);
    return {
      users: (j.users || []).map((u) => ({ uid: u.localId, email: u.email || null })),
      pageToken: j.nextPageToken,
    };
  },
  deleteUsers: (uids) => (uids.length ? itk("accounts:batchDelete", { localIds: uids, force: true }) : null),
  setCustomUserClaims: (uid, claims) =>
    itk("accounts:update", { localId: uid, customAttributes: JSON.stringify(claims) }),
  updateUser: (uid, { disabled, displayName, password, emailVerified }) =>
    itk("accounts:update", {
      localId: uid,
      ...(disabled !== undefined ? { disableUser: disabled } : {}),
      ...(displayName ? { displayName } : {}),
      ...(password ? { password } : {}),
      ...(emailVerified !== undefined ? { emailVerified } : {}),
    }),
  revokeRefreshTokens: (uid) =>
    itk("accounts:update", { localId: uid, validSince: String(Math.floor(Date.now() / 1000)) }),
  generatePasswordResetLink: (email) => actionLink("PASSWORD_RESET", email),
  generateEmailVerificationLink: (email) => actionLink("VERIFY_EMAIL", email),
  /** Opened, it comes back to `continueUrl`, which finishes the sign-in (app/(site)/account/verify). */
  generateSignInWithEmailLink: (email, continueUrl) =>
    actionLink("EMAIL_SIGNIN", email, continueUrl, { canHandleCodeInApp: true }),
};
export const adminAuth = () => auth;

// ---------- helpers ----------
export function ser(v) {
  if (v == null) return v;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (Array.isArray(v)) return v.map(ser);
  if (typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ser(x)]));
  return v;
}
export const snap = (d) => (d.exists ? { id: d.id, ...ser(d.data()) } : null);
