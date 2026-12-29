import test from "node:test";
import assert from "node:assert/strict";
import { moneyRow, byDay, findRows, paymentRow, refundRow, transferRow, payoutRow } from "../lib/core/money-view.js";

const T = Date.parse("2026-12-24T10:00:00Z");
const j = (lines, x = {}) => ({ id: "j", date: T, memo: "Something", lines, ...x });
const dr = (account, debit) => ({ account, debit, credit: 0 }),
  cr = (account, credit) => ({ account, debit: 0, credit });

test("a journal reads as money in, out, moved, or not money at all", () => {
  const paid = moneyRow(
    j([dr("1000", 4500000), cr("2100", 4500000)], { source: { type: "payment", ref: "ZP-1", name: "Amina Bello" } })
  );
  assert.deepEqual(
    [paid.kind, paid.name, paid.account, paid.ref, paid.text, paid.status],
    ["in", "Amina Bello", "Moniepoint", "ZP-1", "+₦45,000", "Received"]
  );
  const spent = moneyRow(
    j([dr("5200", 100), cr("1010", 100)], { memo: "Expense: Shop rent", source: { type: "expense" } })
  );
  assert.deepEqual([spent.kind, spent.name, spent.text, spent.status], ["out", "Shop rent", "−₦1", "Paid"]);
  assert.equal(moneyRow(j([dr("5300", 100), cr("1510", 100)])), null);
});

test("a payout moves money between our accounts; each account sees only its own side", () => {
  const p = j([dr("1000", 21240000), cr("1020", 21240000)], { source: { type: "settlement" } });
  const all = moneyRow(p);
  assert.deepEqual(
    [all.kind, all.name, all.account, all.text, all.status],
    ["move", "Paystack payout", "Paystack to Moniepoint", "₦212,400", "Moved"]
  );
  assert.equal(moneyRow(p, "1000").text, "+₦212,400");
  assert.equal(moneyRow(p, "1020").text, "−₦212,400");
  assert.equal(moneyRow(p, "1010"), null);
});

test("a corrected entry says so", () => {
  const r = moneyRow(j([dr("1000", 500000), cr("4000", 500000)], { reversed: true }));
  assert.deepEqual([r.status, r.tone], ["Corrected", "info"]);
});

test("search finds a name, a reference or an amount, within one kind", () => {
  const rows = [
    { kind: "in", name: "Amina Bello", account: "Moniepoint", ref: "ZP-1", amount: 45000 },
    { kind: "out", name: "Shop rent", account: "Moniepoint", ref: "", amount: -150000 },
  ];
  assert.equal(findRows(rows, { q: "amina" }).length, 1);
  assert.equal(findRows(rows, { q: "₦150,000" })[0].name, "Shop rent");
  assert.equal(findRows(rows, { q: "zp-1" }).length, 1);
  assert.equal(findRows(rows, { q: "₦" }).length, 0);
  assert.equal(findRows(rows, { kind: "out" }).length, 1);
  assert.equal(findRows(rows, {}).length, 2);
  const at = (when) => ({ when });
  assert.deepEqual(
    byDay([at("Today, 9:00 AM"), at("Today, 8:00 AM"), at("Yesterday, 1:00 PM")]).map((d) => [d.day, d.rows.length]),
    [
      ["Today", 2],
      ["Yesterday", 1],
    ]
  );
});

const attempt = (x) => ({
  reference: "R1",
  kind: "invoice",
  number: "INV-1",
  name: "Zainab Lawal",
  amountKobo: 3500000,
  method: "card",
  createdMs: T,
  ...x,
});
test("money Paystack has but our books do not is never shown as failed", () => {
  const r = paymentRow(attempt({ status: "failed" }), { status: "success" });
  assert.equal(r.status, "Not in our books yet");
  assert.deepEqual(r.actions[0].body, { action: "check", reference: "R1" });
  assert.equal(paymentRow(attempt({ status: "failed" })).status, "Failed");
});
test("only a finished job payment offers a refund, and only to those who may ask", () => {
  const labels = (a, o) => paymentRow(attempt(a), null, o).actions.map((x) => x.label);
  assert.deepEqual(labels({ status: "success" }, { canRefund: true }), ["Refund"]);
  assert.deepEqual(labels({ status: "success" }), []);
  assert.deepEqual(labels({ status: "success", kind: "donation" }, { canRefund: true }), []);
  assert.deepEqual(labels({ status: "needs_review" }, { canResolve: true }), ["Mark as sorted"]);
});
test("refund buttons follow what the person may do", () => {
  const r = { id: "z", status: "awaiting_approval", amountKobo: 100, reference: "R1", createdMs: T };
  assert.deepEqual(
    refundRow(r, { canApprove: true }).actions.map((a) => a.label),
    ["Approve and send", "Refuse"]
  );
  assert.deepEqual(
    refundRow(r, { canWithdraw: true }).actions.map((a) => a.label),
    ["Withdraw"]
  );
  assert.deepEqual(refundRow(r).actions, []);
});
test("money sent out is received only when Paystack says success", () => {
  const s = (status) => transferRow({ status, amount: 100, reference: "t", createdAt: T }).status;
  assert.deepEqual(["success", "pending", "otp", "received", "failed", "reversed"].map(s), [
    "Received",
    "Being sent",
    "Being sent",
    "Being sent",
    "Failed",
    "Came back",
  ]);
});
test("a payout asks a person to look at the bank before the books move", () => {
  const p = { id: 7, status: "success", total_amount: 100, settlement_date: "2026-12-24" };
  assert.deepEqual(payoutRow(p, { canPost: true }).actions[0].body, { action: "confirmSettlement", id: "7" });
  assert.equal(payoutRow(p, { booked: true, canPost: true }).actions.length, 0);
  assert.equal(payoutRow({ ...p, status: "pending" }, { canPost: true }).status, "On its way");
  assert.equal(payoutRow(p).actions.length, 0);
});
test("a refunded payment does not look like one that is still waiting", () => {
  assert.equal(paymentRow(null, { reference: "R1", status: "reversed", amount: 100000 }).status, "Refunded");
  assert.equal(
    paymentRow(null, { reference: "R1", status: "reversal_pending", amount: 100000 }).status,
    "Being refunded"
  );
  assert.equal(paymentRow(attempt({ status: "success" }), { status: "reversed" }).status, "Refunded");
  assert.equal(paymentRow(attempt({ status: "success" }), { status: "success" }).status, "Successful");
  assert.equal(paymentRow(attempt({ status: "pending" })).status, "Waiting");
});
