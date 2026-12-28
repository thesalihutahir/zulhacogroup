import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireSecret } from "./core/secrets.js";
import { signNote } from "./core/ticket.js";
import { changesFrom } from "./core/live-changes.js";

// Live updates. Every write to the database passes through lib/firebase-admin.js, which hands it to `announce` here.
// The rooms that care are told what kind of thing changed, never its contents, and open pages reload it for themselves.
// Off Cloudflare (local `next dev`, tests) there are no rooms and pages fall back to checking every so often.
const cf = () => {
  try {
    const { env, ctx } = getCloudflareContext();
    return env?.LIVE ? { rooms: env.LIVE, ctx } : null;
  } catch {
    return null;
  }
};
export const liveOn = () => !!cf();
export const STAFF_ROOM = "staff";
export const customerRoom = (email) => `customer:${String(email).toLowerCase()}`;
export const chatRoom = (requestId) => `chat:${requestId}`;

/** A one-minute pass to open a connection to one room (live/worker.js checks it). */
export const livePass = (data) =>
  signNote(requireSecret("SESSION_SECRET"), "live", { id: crypto.randomUUID(), ...data }, 60);

const owners = new Map(); // request id → customer email, kept while this server instance lives
async function ownerOf(change, lookup) {
  if (change.email) return change.email;
  let id = change.requestId;
  if (!id && !change.gone) {
    const d = await lookup(change.path);
    if (d?.customerEmail) return d.customerEmail;
    id = d?.requestId;
  }
  if (!id) return null;
  if (!owners.has(id)) {
    if (owners.size > 2000) owners.clear();
    owners.set(id, (await lookup(`requests/${id}`))?.customerEmail || null);
  }
  return owners.get(id);
}

/** Tells the rooms about finished writes, after the answer has gone out. Never throws and never slows the write.
 *  `lookup(path)` reads one document's data. */
export function announce(writes, lookup) {
  const on = cf();
  if (!on) return;
  const changes = changesFrom(writes);
  if (!changes.length) return;
  const tell = (room, event, side) => on.rooms.getByName(room).tell(event, side);
  const work = async () => {
    const jobs = [
      tell(STAFF_ROOM, { t: "change", what: [...new Set(changes.map((c) => c.what))], uids: uidsIn(changes) }),
    ];
    for (const c of changes)
      if (c.chat) jobs.push(tell(chatRoom(c.chat), { t: "messages" }, c.internal ? "staff" : null));
    const mine = new Map();
    for (const c of changes.filter((x) => x.customer)) {
      const email = await ownerOf(c, lookup).catch(() => null);
      if (email) mine.set(email, new Set([...(mine.get(email) || []), c.what]));
    }
    for (const [email, what] of mine) jobs.push(tell(customerRoom(email), { t: "change", what: [...what] }));
    await Promise.allSettled(jobs);
  };
  on.ctx.waitUntil(work().catch((e) => console.error("live", e.message)));
}
/** Whose notifications changed, so only their bell checks. */
const uidsIn = (changes) => [...new Set(changes.filter((c) => c.what === "inbox" && c.uid).map((c) => c.uid))];
