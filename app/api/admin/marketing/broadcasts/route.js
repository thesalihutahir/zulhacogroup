import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, unsubUrl } from "@/lib/api";
import { recipients } from "@/lib/marketing";
import { sendEmail, wrap } from "@/lib/email";
import { audit } from "@/lib/audit";
import { esc } from "@/lib/format";

export const maxDuration = 60;
const BATCH = 40;
const draft = z.object({
  id: z.string().optional(),
  subject: z.string().min(3).max(140),
  body: z.string().min(10).max(6000),
});

export async function POST(req) {
  const g = await staffGuard("marketing:broadcast");
  if (g.error) return g.error;
  const me = g.staff,
    b = await readJson(req);

  if (b?.action === "save") {
    const p = draft.safeParse(b);
    if (!p.success) return bad("Add a subject and a message (at least 10 characters).");
    const ref = p.data.id ? db().collection("broadcasts").doc(p.data.id) : db().collection("broadcasts").doc();
    if (p.data.id) {
      const cur = await ref.get();
      if (!cur.exists || cur.data().status !== "draft") return bad("Only drafts can be edited.");
    }
    await ref.set(
      {
        subject: p.data.subject,
        body: p.data.body,
        status: "draft",
        updatedAt: FieldValue.serverTimestamp(),
        ...(p.data.id ? {} : { createdAt: FieldValue.serverTimestamp(), createdBy: me.name || me.email }),
      },
      { merge: true }
    );
    await audit(me, "broadcast.save", { id: ref.id });
    return json({ ok: true, id: ref.id });
  }
  if (b?.action === "delete") {
    const d = await db()
      .collection("broadcasts")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    if (d.data().status !== "draft") return bad("Only drafts can be deleted.");
    await d.ref.delete();
    await audit(me, "broadcast.delete", { id: d.id });
    return json({ ok: true });
  }
  if (b?.action === "send") {
    const d = await db()
      .collection("broadcasts")
      .doc(String(b.id || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    const x = snap(d);
    if (x.status === "sent") return bad("This broadcast has already been sent.");
    const list = await recipients();
    const total = x.status === "sending" ? x.total : list.length,
      cursor = x.status === "sending" ? x.cursor : 0;
    const slice = list.slice(cursor, cursor + BATCH);
    const paras = x.body
      .split(/\n\n+/)
      .map((t) => `<p>${esc(t).replace(/\n/g, "<br>")}</p>`)
      .join("");
    for (const c of slice) {
      await sendEmail({
        to: c.email,
        event: "broadcast",
        subject: x.subject,
        html: wrap(
          x.subject,
          `${paras}<p style="font-size:12px;color:#667">You receive this because you agreed to news and offers from Zulhaco. <a href="${unsubUrl(c.email)}">Unsubscribe</a></p>`
        ),
      });
    }
    const next = cursor + slice.length,
      done = next >= Math.min(total, list.length) || !slice.length;
    await d.ref.update({
      status: done ? "sent" : "sending",
      total,
      cursor: next,
      sent: next,
      ...(done ? { sentAt: FieldValue.serverTimestamp(), sentBy: me.name || me.email } : {}),
    });
    await audit(me, "broadcast.send", { id: d.id }, { batch: slice.length, done });
    return json({
      ok: true,
      done,
      sent: next,
      total,
      message: done
        ? `Sent to ${next} people. Finished.`
        : `Sent ${next} of ${total}. Send the next batch to continue.`,
    });
  }
  return bad("Unknown action");
}
