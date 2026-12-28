import { json, bad, limited, readJson, sameOrigin } from "@/lib/api";
import { getCustomer, getStaff, getStaffSession, renewSession } from "@/lib/session";
import { liveOn, livePass, chatRoom, customerRoom, STAFF_ROOM } from "@/lib/live";
import { chatAccess } from "@/lib/chat";

export const dynamic = "force-dynamic";

/** Opens the live connection for a page or the app. Body: { side: "staff" | "customer" } for the whole account, or
 *  { chat: { id } } (staff) / { chat: { ref, k } } (customer) for one job's chat.
 *  Answers { live, pass }: connect to /api/live/socket?pass=… ; with live false the page checks now and then instead.
 *  Pages call this while they are in use, so it is also where a sign-in is renewed. */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "live", 120, 60000, { shared: false })) return bad("Too many connections. Slow down.", 429);
  const b = await readJson(req);
  let to;
  if (b?.chat) {
    const a = await chatAccess(b.chat);
    if (a.error) return a.error;
    to = { room: chatRoom(a.request.id), side: a.side, name: a.name, chat: true };
  } else if (b?.side === "staff") {
    let staff;
    try {
      staff = await getStaff();
    } catch (e) {
      return bad(e.message, 503);
    }
    if (!staff) return bad("Not signed in", 401);
    await renewSession(await getStaffSession());
    to = { room: STAFF_ROOM, side: "staff", uid: staff.uid };
  } else {
    const s = await getCustomer();
    if (!s) return bad("Not signed in", 401);
    await renewSession(s);
    to = { room: customerRoom(s.email), side: "customer" };
  }
  return json({ live: liveOn(), ...(liveOn() ? { pass: await livePass(to) } : {}), uid: to.uid });
}
