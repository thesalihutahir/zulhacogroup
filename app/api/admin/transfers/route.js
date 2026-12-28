import { z } from "zod";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";
import { idempotent } from "@/lib/idempotency";
import { naira } from "@/lib/format";
import { transferWords, canPrepare, sendsAlone } from "@/lib/core/transfers.js";
import {
  approveTransfer,
  checkTransfer,
  declineTransfer,
  finishWithCode,
  getTransfer,
  nameCheck,
  prepareTransfer,
  reviewTransfer,
  sendTransfer,
} from "@/lib/transfers";
import { banksFor, seesTransfer } from "@/lib/transfers-page";

const id = z.string().regex(/^zgt-[0-9a-f]{24}$/);
const account = { accountNumber: z.string().regex(/^\d{10}$/), bankCode: z.string().min(1).max(20) };
const details = {
  ...account,
  bankName: z.string().min(1).max(80),
  amount: z.number().positive().max(1e10),
  purpose: z.string().min(3).max(200),
  category: z.string().max(60),
};
const bill = z.object({ path: z.string().max(400), name: z.string().max(200) }).nullish();
/** Who is asking, proved again: a fresh sign-in token (password), or the key a trusted phone keeps behind its fingerprint. */
const proof = { idToken: z.string().max(5000).optional(), phoneKey: z.string().max(200).optional() };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("name"), ...account }),
  z.object({ action: z.literal("banks"), accountNumber: account.accountNumber }),
  z.object({
    action: z.literal("send"),
    ...details,
    ...proof,
    bill,
    again: z.boolean().optional(),
  }),
  z.object({ action: z.literal("review"), ...details }),
  z.object({
    action: z.literal("prepare"),
    ...details,
    bill,
    again: z.boolean().optional(),
  }),
  z.object({ action: z.literal("approve"), id, code: z.string().max(12).optional(), ...proof }),
  z.object({ action: z.literal("decline"), id, note: z.string().max(300).optional() }),
  z.object({ action: z.literal("finish"), id, otp: z.string().max(10) }),
  z.object({ action: z.literal("check"), id }),
]);

/** What to say after money was sent, or an approval was kept. */
function done(t) {
  if (t.status === "failed") return json({ error: `${t.error} No money was sent.`, id: t.id }, 502);
  return json({
    ok: true,
    id: t.id,
    status: t.status,
    message:
      {
        awaiting_approval: "Your approval is recorded. The other director must approve too.",
        received: `${naira(t.amountKobo / 100)} was received.`,
        otp: "Paystack wants the code it sent to the company phone.",
        sending: "Paystack has not answered yet. Do not send it again: we keep checking.",
      }[t.status] || "Sent to Paystack. It shows Received when the bank confirms.",
  });
}

/** Sending money: check a name, review, ask for approval, approve and send, refuse, and ask Paystack what happened. */
async function handlePOST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the account number, the bank, the amount and what it is for.");
  const b = p.data;
  try {
    if (b.action === "name") {
      if (!canPrepare(me)) return bad("You cannot prepare transfers.", 403);
      return json({ name: await nameCheck(b) });
    }
    if (b.action === "banks") {
      if (!canPrepare(me)) return bad("You cannot prepare transfers.", 403);
      return json({ banks: await banksFor(b.accountNumber) });
    }
    if (b.action === "send") {
      const t = await sendTransfer(me, b, b);
      await audit(
        me,
        "transfer.send_alone",
        { id: t.id, label: t.to.accountName },
        { amount: t.amountKobo / 100, status: t.status }
      );
      return done(t);
    }
    if (b.action === "review") return json(await reviewTransfer(me, b));
    if (b.action === "prepare") {
      const t = await prepareTransfer(me, b);
      await audit(me, "transfer.prepare", { id: t.id, label: t.to }, { amount: t.amountKobo / 100 });
      return json({ ok: true, id: t.id, message: `Sent to ${t.approvers.join(" or ")} for approval.` });
    }
    const before = await getTransfer(b.id);
    if (!before || !seesTransfer(me, before)) return bad("Transfer not found.", 404);
    const about = [{ id: b.id, label: before.to.accountName }, { amount: before.amountKobo / 100 }];
    if (b.action === "check") {
      const t = await checkTransfer(b.id);
      return json({
        ok: true,
        status: t.status,
        message: `Paystack says: ${transferWords(t.status)[0].toLowerCase()}.`,
      });
    }
    if (b.action === "decline") {
      const t = await declineTransfer(me, b.id, b.note);
      await audit(me, t.status === "withdrawn" ? "transfer.withdraw" : "transfer.decline", ...about);
      return json({
        ok: true,
        message: t.status === "withdrawn" ? "Withdrawn. Nothing was sent." : "Refused. Nothing was sent.",
      });
    }
    const t =
      b.action === "approve"
        ? await approveTransfer(me, b.id, b.code, { proof: b })
        : await finishWithCode(me, b.id, b.otp);
    await audit(me, "transfer.approve", ...about);
    return done(t);
  } catch (e) {
    return json({ error: e.message, code: e.code || null }, e.status || 400);
  }
}

/** Safe to send twice (double taps, a weak connection): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "transfers");
