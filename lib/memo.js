// Tiny time-limited memory cache, per server instance. Used for data that changes rarely (settings, public content, roles)
// so most page views do not hit the database. Failed or empty lookups are never cached.
const store = new Map();
export async function memo(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v;
  const v = await fn();
  if (v !== null && v !== undefined) store.set(key, { at: Date.now(), v });
  return v;
}
export const forget = (prefix = "") => {
  for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
};
