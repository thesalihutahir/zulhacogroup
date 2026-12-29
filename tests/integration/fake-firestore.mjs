// An in-memory stand-in for Google's Firestore and OAuth REST endpoints. The app's real data layer talks to it unchanged.
import crypto from "node:crypto";

/** Emails that have a sign-in account (Firebase Authentication), and whether the address is confirmed. */
export const signIns = new Map();
export function installFakeGoogle() {
  const { privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id: "test",
    client_email: "t@test.iam",
    private_key: privateKey,
  });
  process.env.SESSION_SECRET = "test-secret";
  process.env.LINK_SECRET = "test-link";
  // keys Google would use to sign Firebase sign-in tokens
  const idPair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }),
    jwk = { ...idPair.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
  const docs = new Map(); // "coll/id[/sub/id]" -> { fields }
  const calls = { commits: 0, queries: 0, gets: 0, aborts: 0 };
  const versions = new Map(),
    txReads = new Map();
  let clock = 0,
    txSeq = 0;
  const now = () => new Date().toISOString();
  const json = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const err = (status, message) => json(status, { error: { code: status, message } });
  const pathOf = (name) => name.split("/documents/")[1];

  const val = (v) =>
    v && "integerValue" in v
      ? Number(v.integerValue)
      : v && "doubleValue" in v
        ? v.doubleValue
        : v && "stringValue" in v
          ? v.stringValue
          : v && "booleanValue" in v
            ? v.booleanValue
            : v && "timestampValue" in v
              ? v.timestampValue
              : v && "nullValue" in v
                ? null
                : JSON.stringify(v);
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const getAt = (fields, dotted) => {
    let o = { mapValue: { fields } };
    for (const k of dotted.split(".")) {
      o = o?.mapValue?.fields?.[k];
      if (!o) return undefined;
    }
    return o;
  };
  const setAt = (fields, dotted, v) => {
    const parts = dotted.split(".");
    let o = fields;
    for (let i = 0; i < parts.length - 1; i++) {
      o[parts[i]] = o[parts[i]] || { mapValue: { fields: {} } };
      o[parts[i]].mapValue.fields = o[parts[i]].mapValue.fields || {};
      o = o[parts[i]].mapValue.fields;
    }
    if (v === undefined) delete o[parts.at(-1)];
    else o[parts.at(-1)] = v;
  };

  function applyWrite(store, w) {
    if (w.delete) {
      store.delete(pathOf(w.delete));
      return null;
    }
    const path = pathOf(w.update.name),
      cur = store.get(path);
    if (w.currentDocument?.exists === false && cur) return err(409, `Document already exists: ${path}`);
    if (w.currentDocument?.exists === true && !cur) return err(404, `No document to update: ${path}`);
    let fields;
    if (w.updateMask) {
      fields = JSON.parse(JSON.stringify(cur?.fields || {}));
      for (const p of w.updateMask.fieldPaths) setAt(fields, p, getAt(w.update.fields || {}, p));
    } else fields = JSON.parse(JSON.stringify(w.update.fields || {}));
    for (const t of w.updateTransforms || []) {
      const e = getAt(fields, t.fieldPath);
      if (t.setToServerValue) setAt(fields, t.fieldPath, { timestampValue: now() });
      else if (t.increment) {
        const base = e ? val(e) : 0,
          add = val(t.increment),
          sum = base + add;
        setAt(fields, t.fieldPath, Number.isInteger(sum) ? { integerValue: String(sum) } : { doubleValue: sum });
      } else if (t.appendMissingElements) {
        const arr = e?.arrayValue?.values || [];
        for (const v of t.appendMissingElements.values) if (!arr.some((x) => eq(x, v))) arr.push(v);
        setAt(fields, t.fieldPath, { arrayValue: { values: arr } });
      }
    }
    store.set(path, { fields });
    return null;
  }
  const docJson = (path, d) => ({
    name: `projects/test/databases/(default)/documents/${path}`,
    fields: d.fields,
    createTime: now(),
    updateTime: now(),
  });

  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    url = String(url);
    if (url.startsWith("https://www.googleapis.com/service_accounts/v1/jwk/")) return json(200, { keys: [jwk] });
    if (url.startsWith("https://oauth2.googleapis.com/token"))
      return json(200, { access_token: "tok", expires_in: 3600 });
    // With FIRESTORE_EMULATOR_HOST set (npm run test:emulator), Firestore calls go to Google's real emulator
    // instead of this in-memory copy, to check the REST client against Google's own implementation.
    const emu = process.env.FIRESTORE_EMULATOR_HOST;
    if (emu && url.startsWith("https://firestore.googleapis.com/"))
      return realFetch(url.replace("https://firestore.googleapis.com", `http://${emu}`), {
        ...opts,
        headers: { ...(opts.headers || {}), Authorization: "Bearer owner" },
      });
    if (url.endsWith("accounts:sendOobCode")) return json(200, { oobLink: "http://x/reset" });
    if (url.endsWith("accounts:update")) return json(200, {});
    if (url.endsWith("accounts:lookup")) {
      const [email] = JSON.parse(opts.body).email || [];
      return json(
        200,
        signIns.has(email) ? { users: [{ localId: email, email, emailVerified: signIns.get(email) }] } : {}
      );
    }
    const m = url.match(/\/documents(.*)$/);
    if (!url.includes("firestore.googleapis.com") || !m) return err(404, `unhandled ${url}`);
    const rest = m[1],
      body = opts.body ? JSON.parse(opts.body) : null;
    // Transactions are optimistic here: a commit is aborted (409) if a document the transaction read has changed since.
    if (rest.startsWith(":beginTransaction")) {
      const id = `tx${++txSeq}`;
      txReads.set(id, new Map());
      return json(200, { transaction: id });
    }
    if (rest.startsWith(":rollback")) {
      txReads.delete(body?.transaction);
      return json(200, {});
    }
    if (rest.startsWith(":commit")) {
      calls.commits++;
      if (body.transaction) {
        const reads = txReads.get(body.transaction) || new Map();
        txReads.delete(body.transaction);
        for (const [p, v] of reads)
          if ((versions.get(p) || 0) !== v) {
            calls.aborts++;
            return err(409, "ABORTED: Transaction lock timeout or conflict");
          }
      }
      const copy = new Map([...docs].map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
      for (const w of body.writes) {
        const e = applyWrite(copy, w);
        if (e) return e;
      }
      for (const w of body.writes) {
        const p = pathOf(w.delete || w.update.name);
        versions.set(p, ++clock);
      }
      docs.clear();
      for (const [k, v] of copy) docs.set(k, v);
      return json(200, { writeResults: body.writes.map(() => ({})) });
    }
    if (rest.includes(":runQuery")) {
      calls.queries++;
      const parent = rest.split(":runQuery")[0].replace(/^\//, ""),
        q = body.structuredQuery,
        coll = q.from[0].collectionId,
        prefix = parent ? `${parent}/${coll}/` : `${coll}/`;
      let rows = [...docs].filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes("/"));
      const filters = q.where ? (q.where.compositeFilter ? q.where.compositeFilter.filters : [q.where]) : [];
      for (const f of filters) {
        // The real one refuses "equal to null": it wants IS_NULL.
        if (f.fieldFilter?.value && "nullValue" in f.fieldFilter.value) return err(400, "use IS_NULL for null");
        const { field, value } = f.unaryFilter ? { ...f.unaryFilter, value: { nullValue: null } } : f.fieldFilter;
        rows = rows.filter(([, d]) => {
          const x = getAt(d.fields, field.fieldPath);
          if (f.fieldFilter?.op === "ARRAY_CONTAINS") return !!x?.arrayValue?.values?.some((v) => eq(v, value));
          return x !== undefined && eq(x, value);
        });
      }
      for (const o of [...(q.orderBy || [])].reverse()) {
        rows = rows.filter(([, d]) => getAt(d.fields, o.field.fieldPath) !== undefined);
        rows.sort((a, b) => {
          const x = val(getAt(a[1].fields, o.field.fieldPath)),
            y = val(getAt(b[1].fields, o.field.fieldPath));
          return (x < y ? -1 : x > y ? 1 : 0) * (o.direction === "DESCENDING" ? -1 : 1);
        });
      }
      if (q.startAt) {
        const [o] = q.orderBy,
          at = val(q.startAt.values[0]);
        rows = rows.filter(([, d]) => {
          const x = val(getAt(d.fields, o.field.fieldPath));
          return o.direction === "DESCENDING" ? x < at : x > at;
        });
      }
      if (q.limit) rows = rows.slice(0, q.limit);
      return json(200, rows.length ? rows.map(([p, d]) => ({ document: docJson(p, d) })) : [{ readTime: now() }]);
    }
    const path = decodeURIComponent(rest.replace(/^\//, "").split("?")[0]);
    calls.gets++;
    const d = docs.get(path);
    const tq = /[?&]transaction=([^&]+)/.exec(rest);
    if (tq && txReads.has(decodeURIComponent(tq[1])))
      txReads.get(decodeURIComponent(tq[1])).set(path, versions.get(path) || 0);
    if (globalThis.__beforeTxRead && tq) await globalThis.__beforeTxRead(path);
    return d ? json(200, docJson(path, d)) : err(404, "NOT_FOUND");
  };
  return { docs, calls, idPrivateKey: idPair.privateKey, reset: () => docs.clear() };
}
