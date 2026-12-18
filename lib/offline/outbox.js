"use client";
// Offline outbox for the admin app. Front-desk actions taken without a connection are saved on this device
// (IndexedDB) and sent in order when the connection returns. Every action carries an Idempotency-Key, so a
// retry can never create a second request or record a payment twice.

const DB = "zg-admin",
  STORE = "outbox",
  EVT = "zg-outbox";

/** Actions that are safe to take offline and send later. Everything else needs a live connection. */
const QUEUEABLE = [
  [/^\/api\/admin\/requests\/new$/, () => true, "New walk-in request"],
  [/^\/api\/admin\/requests\/[^/]+$/, (b) => ["status", "note", "reply"].includes(b?.action), "Request update"],
  [/^\/api\/admin\/orders\/[^/]+$/, (b) => ["status", "note"].includes(b?.action), "Order update"],
  [
    /^\/api\/admin\/orders\/[^/]+$/,
    (b) => b?.action === "payment" && ["cash", "transfer", "other"].includes(b?.method),
    "Payment received",
  ],
  [
    /^\/api\/admin\/invoices$/,
    (b) => b?.action === "payment" && ["cash", "transfer", "other"].includes(b?.method),
    "Payment received",
  ],
  [/^\/api\/admin\/tasks$/, (b) => b?.action === "progress", "Task update"],
  [/^\/api\/admin\/expenses$/, (b) => b?.action === "submit" || !b?.action, "Expense submitted"],
];
export function queueable(url, body) {
  const hit = QUEUEABLE.find(([re, ok]) => re.test(url) && ok(body));
  return hit ? hit[2] : null;
}

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode),
      s = t.objectStore(STORE);
    let out;
    Promise.resolve(fn(s)).then((v) => {
      out = v;
    });
    t.oncomplete = () => {
      db.close();
      res(out);
    };
    t.onerror = () => {
      db.close();
      rej(t.error);
    };
  });
}
const all = (s) =>
  new Promise((res) => {
    const r = s.getAll();
    r.onsuccess = () => res(r.result || []);
  });
const ping = () => {
  try {
    window.dispatchEvent(new Event(EVT));
  } catch {}
};

export const newKey = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export async function enqueue({ url, body, key, label }) {
  await tx("readwrite", (s) => s.put({ id: key, url, body, label, at: Date.now(), tries: 0, error: null }));
  ping();
}
export const listOutbox = async () => (await tx("readonly", all)).sort((a, b) => a.at - b.at);
export async function dropOutbox(id) {
  await tx("readwrite", (s) => s.delete(id));
  ping();
}
export async function clearOutbox() {
  await tx("readwrite", (s) => s.clear());
  ping();
}
export const onOutbox = (cb) => {
  window.addEventListener(EVT, cb);
  return () => window.removeEventListener(EVT, cb);
};

let flushing = false;
/** Send everything waiting, oldest first. Stops at the first network failure; keeps server refusals for review. */
export async function flushOutbox() {
  if (flushing || !navigator.onLine) return { sent: 0 };
  flushing = true;
  let sent = 0;
  try {
    for (const it of await listOutbox()) {
      if (it.error && it.error.final) continue;
      let r;
      try {
        r = await fetch(it.url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": it.id },
          body: JSON.stringify(it.body),
        });
      } catch {
        break;
      } // still offline
      if (r.ok) {
        await dropOutbox(it.id);
        sent++;
        continue;
      }
      const j = await r.json().catch(() => ({}));
      const busy = r.status === 409 && r.headers.get("idempotent-busy") === "true";
      const final = r.status !== 401 && r.status < 500 && !busy; // 401: sign in again and retry; 5xx or still running: try later
      await tx("readwrite", (s) =>
        s.put({
          ...it,
          tries: it.tries + 1,
          error: { status: r.status, message: j.error || `Refused (${r.status})`, final },
        })
      );
      ping();
      if (r.status === 401) break;
    }
  } finally {
    flushing = false;
  }
  return { sent };
}
