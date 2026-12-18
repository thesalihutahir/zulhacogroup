import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";

export async function GET(req) {
  const g = await staffGuard(null, null, { allowEnroll: true });
  if (g.error) return g.error;
  if (new URL(req.url).searchParams.get("count")) {
    // light check used by the bell: at most 10 documents are read
    const n = (
      await db().collection("inbox").where("uid", "==", g.staff.uid).where("read", "==", false).limit(10).get()
    ).size;
    return json({ unread: n });
  }
  const rows = (await db().collection("inbox").where("uid", "==", g.staff.uid).limit(80).get()).docs
    .map(snap)
    .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0));
  return json({
    items: rows
      .slice(0, 30)
      .map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        href: n.href,
        type: n.type,
        read: !!n.read,
        at: n.createdMs,
      })),
    unread: rows.filter((n) => !n.read).length,
  });
}
export async function POST(req) {
  const g = await staffGuard(null, null, { allowEnroll: true });
  if (g.error) return g.error;
  const b = await readJson(req);
  if (b?.action === "read") {
    const d = await db()
      .collection("inbox")
      .doc(String(b.id || ""))
      .get();
    if (d.exists && d.data().uid === g.staff.uid) await d.ref.update({ read: true });
    return json({ ok: true });
  }
  if (b?.action === "readAll") {
    const s = await db().collection("inbox").where("uid", "==", g.staff.uid).limit(80).get();
    await Promise.all(s.docs.filter((d) => !d.data().read).map((d) => d.ref.update({ read: true })));
    return json({ ok: true });
  }
  return bad("Unknown action");
}
