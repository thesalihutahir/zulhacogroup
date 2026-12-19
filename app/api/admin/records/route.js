import { z } from "zod";
import { db, FieldValue, snap, bucket } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { DIVISION_CODES, EXPENSE_CATEGORIES } from "@/lib/constants";
import { addJournal, assertPeriodOpen, reverseJournal } from "@/lib/ledger";
import {
  toMinor,
  ACCOUNT,
  assetBought,
  assetDisposed,
  murabahaStart,
  loanReceived,
  instalmentPaid,
  billReceived,
  billPaid,
  ownerMoney,
  moneyMoved,
  pettySpend,
} from "@/lib/core/ledger.js";
import { murabahaSchedule, autoMatch, lineKey } from "@/lib/core/records.js";
import { RECORD_SCOPES } from "@/lib/core/capabilities.js";
import { audit } from "@/lib/audit";
import { bankMonth } from "@/lib/records";

// Company money records: fixed assets, Murabaha and loans, supplier bills, owners' money, cash moves, stock counts
// and bank reconciliation. Every record that moves money writes its journal in the same commit.
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const div = z.string().refine((d) => d in DIVISION_CODES);
const money = z.number().positive().max(1e12);
const method = z.enum(["transfer", "jaiz", "cash", "petty", "paystack"]);
const category = z.string().refine((c) => EXPENSE_CATEGORIES.includes(c));
const at = (d) => Date.parse(`${d}T12:00:00+01:00`);
const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const kobo = (n) => toMinor(n);

const assetIn = z.object({
  name: z.string().min(2).max(160),
  category: z.enum(["Printing machine", "Computer", "Power and solar", "Furniture", "Vehicle", "Tools", "Other"]),
  division: div,
  serial: z.string().max(80).optional().default(""),
  location: z.string().max(120).optional().default(""),
  boughtOn: iso,
  cost: money,
  residual: z.number().min(0).max(1e12).default(0),
  lifeYears: z.number().min(0).max(50),
  funding: z.enum(["transfer", "jaiz", "cash", "credit", "owner", "opening"]),
  supplier: z.string().max(120).optional().default(""),
  notes: z.string().max(1000).optional().default(""),
});
const loanIn = z.object({
  lender: z.string().min(2).max(120),
  kind: z.enum(["murabaha", "qard"]),
  division: div,
  reference: z.string().max(80).optional().default(""),
  startedOn: iso,
  firstDue: iso,
  count: z.number().int().min(1).max(120),
  profit: z.number().min(0).max(1e12).default(0),
  amount: z.number().min(0).max(1e12).default(0),
  method: method.default("transfer"),
  items: z
    .array(
      z.object({
        name: z.string().min(2).max(160),
        category: assetIn.shape.category,
        cost: money,
        lifeYears: z.number().min(0).max(50),
        serial: z.string().max(80).optional().default(""),
      })
    )
    .max(20)
    .default([]),
  guarantor: z.string().max(160).optional().default(""),
  notes: z.string().max(1000).optional().default(""),
});
const billIn = z.object({
  supplierId: z.string().max(80).optional().nullable(),
  supplierName: z.string().min(2).max(120),
  division: div,
  category,
  description: z.string().min(3).max(300),
  amount: money,
  billDate: iso,
  dueDate: iso.optional().nullable().or(z.literal("")),
  reference: z.string().max(80).optional().default(""),
});
const payIn = z.object({ amount: money, date: iso, method, reference: z.string().max(100).optional().default("") });
const ownerIn = z.object({
  owner: z.string().min(2).max(120),
  type: z.enum(["in_loan", "in_capital", "out", "dividend", "paid_expense"]),
  amount: money,
  date: iso,
  method: method.default("transfer"),
  category: category.optional().nullable(),
  division: div.default("group"),
  note: z.string().max(300).optional().default(""),
});
const POSTABLE = ["4000", "4010", "4020", "4030", "4040", "4050", "4060", "4900", "1100", "1150", "2000", "2400", "2500", "2600", "1000", "1010", "1050", "1020", "3000"];
const BANKS = ["1000", "1010"];

async function commit(date, docs, journal) {
  await assertPeriodOpen(at(date));
  const batch = db().batch();
  for (const d of docs) d.mode === "update" ? batch.update(d.ref, d.data) : batch.create(d.ref, d.data);
  addJournal(batch, { ...journal, date: at(date) });
  await batch.commit();
}

export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    action = String(b?.action || "");
  const need = (cap, d = null) => (can(me, cap, d) ? null : bad("You do not have permission for this.", 403));
  const stamp = { by: who, createdAt: FieldValue.serverTimestamp(), createdMs: Date.now() };
  try {
    // ---------------- Fixed assets ----------------
    if (action === "asset.create") {
      const p = assetIn.safeParse(b.asset);
      if (!p.success) return bad("Check the asset details.");
      const a = p.data,
        e = need("finance:assets", a.division);
      if (e) return e;
      const ref = db().collection("assets").doc();
      await commit(
        a.boughtOn,
        [{ ref, data: { ...a, status: "in_use", depreciatedKobo: 0, loanId: null, ...stamp } }],
        {
          id: `asset-${ref.id}`,
          memo: `Asset: ${a.name}`,
          source: { type: "asset", id: ref.id, ref: a.name },
          lines: assetBought({ division: a.division, cost: kobo(a.cost), funding: a.funding }),
          by: who,
        }
      );
      await audit(me, "asset.create", { id: ref.id, label: a.name }, { amount: a.cost });
      return json({ ok: true, id: ref.id });
    }
    if (action === "asset.update") {
      const d = await db()
        .collection("assets")
        .doc(String(b.id || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      const e = need("finance:assets", d.data().division);
      if (e) return e;
      const u = z
        .object({
          name: assetIn.shape.name,
          serial: assetIn.shape.serial,
          location: assetIn.shape.location,
          notes: assetIn.shape.notes,
        })
        .safeParse(b.asset);
      if (!u.success) return bad("Check the asset details.");
      await d.ref.update({ ...u.data, updatedAt: FieldValue.serverTimestamp() });
      await audit(me, "asset.update", { id: d.id, label: u.data.name });
      return json({ ok: true });
    }
    if (action === "asset.dispose") {
      const d = await db()
        .collection("assets")
        .doc(String(b.id || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      const a = snap(d),
        e = need("finance:assets", a.division);
      if (e) return e;
      if (a.status !== "in_use") return bad("This asset is already sold or written off.");
      if (a.loanId) {
        const l = await db().collection("loans").doc(a.loanId).get();
        if (l.exists && l.data().status === "active")
          return bad("This asset is still pledged under a Murabaha. Finish paying it first.");
      }
      const p = z
        .object({ date: iso, proceeds: z.number().min(0).max(1e12), method, reason: z.string().max(300) })
        .safeParse(b.disposal);
      if (!p.success) return bad("Check the sale details.");
      const x = p.data;
      await commit(
        x.date,
        [
          {
            ref: d.ref,
            mode: "update",
            data: { status: x.proceeds ? "sold" : "written_off", disposedOn: x.date, disposal: { ...x, by: who } },
          },
        ],
        {
          id: `assetout-${a.id}`,
          memo: `${x.proceeds ? "Sold" : "Written off"}: ${a.name}`,
          source: { type: "asset-out", id: a.id, ref: a.name },
          lines: assetDisposed({
            division: a.division,
            cost: kobo(a.cost),
            depreciated: a.depreciatedKobo || 0,
            proceeds: kobo(x.proceeds),
            method: x.method,
          }),
          by: who,
        }
      );
      await audit(me, "asset.dispose", { id: a.id, label: a.name }, { amount: x.proceeds });
      return json({ ok: true });
    }
    if (action === "asset.remove") {
      const d = await db()
        .collection("assets")
        .doc(String(b.id || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      const a = snap(d),
        e = need("finance:assets", a.division);
      if (e) return e;
      if (a.loanId) return bad("This asset came with a Murabaha. Remove the Murabaha instead.");
      if (a.depreciatedKobo) return bad("Depreciation has been charged on this asset. Write it off instead.");
      await reverseJournal(`asset-${a.id}`, who, "entered by mistake");
      await d.ref.update({ status: "removed", removedBy: who });
      await audit(me, "asset.remove", { id: a.id, label: a.name });
      return json({ ok: true });
    }

    // ---------------- Murabaha and loans ----------------
    if (action === "loan.create") {
      const p = loanIn.safeParse(b.loan);
      if (!p.success) return bad("Check the financing details.");
      const l = p.data,
        e = need("finance:loans", l.division);
      if (e) return e;
      const isM = l.kind === "murabaha",
        cost = isM ? l.items.reduce((t, i) => t + i.cost, 0) : l.amount;
      if (isM && !l.items.length) return bad("List what the bank is buying for you.");
      if (!cost) return bad("Enter the amount.");
      const profit = isM ? l.profit : 0,
        schedule = murabahaSchedule({ cost, profit, count: l.count, firstDue: l.firstDue });
      const ref = db().collection("loans").doc(),
        docs = [
          {
            ref,
            data: {
              ...l,
              cost,
              profit,
              total: cost + profit,
              schedule,
              payments: [],
              profitRecognisedKobo: 0,
              status: "active",
              ...stamp,
            },
          },
        ];
      if (isM) {
        for (const it of l.items)
          docs.push({
            ref: db().collection("assets").doc(),
            data: {
              name: it.name,
              category: it.category,
              division: l.division,
              serial: it.serial,
              location: "",
              boughtOn: l.startedOn,
              cost: it.cost,
              residual: 0,
              lifeYears: it.lifeYears,
              funding: "loan",
              supplier: l.lender,
              notes: `Bought through ${l.lender} Murabaha`,
              status: "in_use",
              depreciatedKobo: 0,
              loanId: ref.id,
              ...stamp,
            },
          });
        // the lender holds a charge over what it financed until the last instalment is paid
        docs.push({
          ref: db().collection("registers").doc(),
          data: {
            kind: "charges",
            lender: l.lender,
            assets: l.items.map((i) => i.name).join("\n"),
            amount: cost + profit,
            createdOn: l.startedOn,
            registeredOn: "",
            cacRef: "",
            releasedOn: "",
            notes: `Murabaha ${l.reference || ""}. Register this charge at CAC within the time the law allows.`.trim(),
            loanId: ref.id,
            createdBy: who,
            createdAt: FieldValue.serverTimestamp(),
            createdMs: Date.now(),
            history: [],
          },
        });
      }
      await commit(l.startedOn, docs, {
        id: `loan-${ref.id}`,
        memo: isM ? `Murabaha with ${l.lender}` : `Interest-free loan from ${l.lender}`,
        source: { type: "loan", id: ref.id, ref: l.reference || l.lender },
        lines: isM
          ? murabahaStart({ division: l.division, cost: kobo(cost), profit: kobo(profit) })
          : loanReceived({ division: l.division, amount: kobo(cost), method: l.method }),
        by: who,
      });
      await audit(me, "loan.create", { id: ref.id, label: l.lender }, { amount: cost + profit });
      return json({ ok: true, id: ref.id });
    }
    if (action === "loan.pay") {
      const p = payIn.safeParse(b.payment);
      if (!p.success) return bad("Check the payment details.");
      const x = p.data,
        lref = db()
          .collection("loans")
          .doc(String(b.id || ""));
      const d0 = await lref.get();
      if (!d0.exists) return bad("Not found", 404);
      const e = need("finance:loans", d0.data().division);
      if (e) return e;
      await assertPeriodOpen(at(x.date));
      let left = 0;
      await db().runTransaction(async (tx) => {
        const cur = snap(await tx.get(lref)),
          paid = (cur.payments || []).reduce((t, q) => t + kobo(q.amount), 0),
          owe = cur.schedule.reduce((t, s) => t + s.amountKobo, 0) - paid;
        if (cur.status !== "active") throw new Error("This financing is already settled.");
        if (kobo(x.amount) > owe) throw new Error(`Only ${(owe / 100).toLocaleString("en-NG")} is left to pay.`);
        const n = (cur.payments || []).length + 1;
        left = owe - kobo(x.amount);
        addJournal(tx, {
          id: `loanpay-${cur.id}-${n}`,
          date: at(x.date),
          memo: `Instalment ${n} to ${cur.lender}`,
          source: { type: "loan-pay", id: cur.id, ref: x.reference || cur.reference || cur.lender },
          lines: instalmentPaid({ division: cur.division, amount: kobo(x.amount), method: x.method }),
          by: who,
        });
        tx.update(lref, {
          payments: FieldValue.arrayUnion({ ...x, n, by: who, at: Date.now() }),
          ...(left === 0 ? { status: "settled", settledOn: x.date } : {}),
        });
      });
      await audit(me, "loan.pay", { id: lref.id, label: d0.data().lender }, { amount: x.amount });
      return json({
        ok: true,
        message: left === 0 ? "Paid in full. Record the release of the charge at CAC." : "Recorded.",
      });
    }

    // ---------------- Supplier bills ----------------
    if (action === "bill.create") {
      const p = billIn.safeParse(b.bill);
      if (!p.success) return bad("Check the bill details.");
      const x = p.data,
        e = need("finance:bills", x.division);
      if (e) return e;
      const ref = db().collection("bills").doc();
      await commit(
        x.billDate,
        [{ ref, data: { ...x, dueDate: x.dueDate || null, paid: 0, payments: [], status: "unpaid", ...stamp } }],
        {
          id: `bill-${ref.id}`,
          memo: `Bill from ${x.supplierName}: ${x.description}`,
          source: { type: "bill", id: ref.id, ref: x.reference || x.supplierName },
          lines: billReceived({ division: x.division, category: x.category, amount: kobo(x.amount) }),
          by: who,
        }
      );
      await audit(me, "bill.create", { id: ref.id, label: x.supplierName }, { amount: x.amount });
      return json({ ok: true, id: ref.id });
    }
    if (action === "bill.pay") {
      const p = payIn.safeParse(b.payment);
      if (!p.success) return bad("Check the payment details.");
      const x = p.data,
        bref = db()
          .collection("bills")
          .doc(String(b.id || ""));
      const d0 = await bref.get();
      if (!d0.exists) return bad("Not found", 404);
      const e = need("finance:bills", d0.data().division);
      if (e) return e;
      await assertPeriodOpen(at(x.date));
      await db().runTransaction(async (tx) => {
        const cur = snap(await tx.get(bref)),
          owe = kobo(cur.amount) - kobo(cur.paid || 0);
        if (cur.status === "void") throw new Error("This bill was cancelled.");
        if (kobo(x.amount) > owe) throw new Error("That is more than is owed on this bill.");
        const n = (cur.payments || []).length + 1,
          paid = Math.round(((cur.paid || 0) + x.amount) * 100) / 100;
        addJournal(tx, {
          id: `billpay-${cur.id}-${n}`,
          date: at(x.date),
          memo: `Paid ${cur.supplierName}: ${cur.description}`,
          source: { type: "bill-pay", id: cur.id, ref: x.reference || cur.reference || cur.supplierName },
          lines: billPaid({ division: cur.division, amount: kobo(x.amount), method: x.method }),
          by: who,
        });
        tx.update(bref, {
          paid,
          status: kobo(paid) >= kobo(cur.amount) ? "paid" : "part",
          payments: FieldValue.arrayUnion({ ...x, n, by: who, at: Date.now() }),
        });
      });
      await audit(me, "bill.pay", { id: bref.id, label: d0.data().supplierName }, { amount: x.amount });
      return json({ ok: true });
    }
    if (action === "bill.void") {
      const d = await db()
        .collection("bills")
        .doc(String(b.id || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      const x = snap(d),
        e = need("finance:bills", x.division);
      if (e) return e;
      if (x.paid > 0 || x.status === "void") return bad("Only an unpaid bill can be cancelled.");
      await reverseJournal(`bill-${x.id}`, who, String(b.reason || "bill cancelled").slice(0, 200));
      await d.ref.update({ status: "void", voidedBy: who });
      await audit(me, "bill.void", { id: x.id, label: x.supplierName }, { amount: x.amount });
      return json({ ok: true });
    }

    // ---------------- Owners' money ----------------
    if (action === "owner.record") {
      const e = need("finance:owners");
      if (e) return e;
      const p = ownerIn.safeParse(b.entry);
      if (!p.success) return bad("Check the details.");
      const x = p.data;
      if (x.type === "paid_expense" && !x.category) return bad("Choose what the money was spent on.");
      const ref = db().collection("ownerMoney").doc();
      await commit(x.date, [{ ref, data: { ...x, ...stamp } }], {
        id: `owner-${ref.id}`,
        memo: `${x.owner}: ${OWNER_LABEL[x.type]}${x.note ? ` (${x.note})` : ""}`,
        source: { type: "owner", id: ref.id, ref: x.owner },
        lines: ownerMoney({ ...x, amount: kobo(x.amount) }),
        by: who,
      });
      await audit(me, "owner.record", { id: ref.id, label: x.owner }, { amount: x.amount, type: x.type });
      return json({ ok: true });
    }

    // ---------------- Cash, bank and petty cash ----------------
    if (action === "cash.move") {
      const e = need("finance:cash");
      if (e) return e;
      const p = z
        .object({
          from: method,
          to: method,
          amount: money,
          date: iso,
          note: z.string().max(300).optional().default(""),
        })
        .safeParse(b.move);
      if (!p.success || p.data.from === p.data.to) return bad("Choose two different places.");
      const x = p.data,
        ref = db().collection("cashMoves").doc();
      await commit(x.date, [{ ref, data: { ...x, type: "move", ...stamp } }], {
        id: `move-${ref.id}`,
        memo: `Moved money: ${PLACE[x.from]} to ${PLACE[x.to]}${x.note ? ` (${x.note})` : ""}`,
        source: { type: "move", id: ref.id, ref: x.note || "" },
        lines: moneyMoved({ from: x.from, to: x.to, amount: kobo(x.amount) }),
        by: who,
      });
      await audit(me, "cash.move", { id: ref.id }, { amount: x.amount, from: x.from, to: x.to });
      return json({ ok: true });
    }
    if (action === "cash.petty") {
      const p = z
        .object({ division: div, category, amount: money, date: iso, description: z.string().min(3).max(300) })
        .safeParse(b.spend);
      if (!p.success) return bad("Check the details.");
      const x = p.data,
        e = need("finance:cash", x.division);
      if (e) return e;
      const ref = db().collection("cashMoves").doc();
      await commit(x.date, [{ ref, data: { ...x, type: "petty", ...stamp } }], {
        id: `petty-${ref.id}`,
        memo: `Petty cash: ${x.description}`,
        source: { type: "petty", id: ref.id, ref: x.category },
        lines: pettySpend({ division: x.division, category: x.category, amount: kobo(x.amount) }),
        by: who,
      });
      await audit(me, "cash.petty", { id: ref.id, label: x.description }, { amount: x.amount });
      return json({ ok: true });
    }

    // ---------------- Stock count ----------------
    if (action === "stock.count") {
      const p = z
        .object({
          date: iso,
          countedBy: z.string().min(2).max(120),
          checkedBy: z.string().max(120).optional().default(""),
          notes: z.string().max(1000).optional().default(""),
          adjust: z.boolean().default(false),
          lines: z
            .array(z.object({ itemId: z.string().min(1).max(80), counted: z.number().min(0).max(1e9) }))
            .min(1)
            .max(500),
        })
        .safeParse(b.count);
      if (!p.success) return bad("Check the count.");
      const x = p.data,
        items = await Promise.all(x.lines.map((l) => db().collection("stock").doc(l.itemId).get()));
      const lines = [];
      for (let i = 0; i < items.length; i++) {
        if (!items[i].exists) continue;
        const s = snap(items[i]);
        if (!can(me, "inventory:count", s.division)) return bad(`You cannot count stock for ${s.division}.`, 403);
        lines.push({
          itemId: s.id,
          name: s.name,
          unit: s.unit,
          division: s.division,
          system: s.quantity || 0,
          counted: x.lines[i].counted,
          unitCost: s.unitCost || 0,
        });
      }
      const value = lines.reduce((t, l) => t + l.counted * l.unitCost, 0),
        ref = db().collection("stockCounts").doc();
      await ref.set({ ...x, lines, value: Math.round(value * 100) / 100, ...stamp });
      if (x.adjust)
        for (const l of lines.filter((l) => l.counted !== l.system)) {
          await db()
            .collection("stock")
            .doc(l.itemId)
            .update({ quantity: l.counted, updatedAt: FieldValue.serverTimestamp() });
          await db()
            .collection("stockMoves")
            .add({
              itemId: l.itemId,
              itemName: l.name,
              type: "count",
              qty: l.counted - l.system,
              reason: `Stock count ${x.date}`,
              ref: ref.id,
              by: who,
              at: Date.now(),
            });
        }
      await audit(me, "stock.count", { id: ref.id, label: x.date }, { items: lines.length, value });
      return json({ ok: true, id: ref.id });
    }

    // ---------------- Bank reconciliation ----------------
    if (action.startsWith("bank.")) {
      const e = need("finance:reconcile");
      if (e) return e;
    }
    if (action === "bank.import") {
      const p = z
        .object({
          bank: z.string().min(2).max(60),
          account: z.enum(["1000", "1010"]).default("1000"),
          lines: z
            .array(
              z.object({
                date: iso,
                description: z.string().max(300).default(""),
                amount: z.number().refine((n) => n !== 0 && Math.abs(n) < 1e12),
                balance: z.number().nullable().optional(),
                reference: z.string().max(100).optional().default(""),
              })
            )
            .min(1)
            .max(2000),
        })
        .safeParse(b.statement);
      if (!p.success) return bad("The statement could not be read. Check the columns.");
      let added = 0;
      for (const l of p.data.lines) {
        const id = lineKey(l, p.data.account);
        try {
          await db()
            .collection("bankLines")
            .doc(id)
            .create({
              ...l,
              account: p.data.account,
              bank: p.data.bank,
              month: l.date.slice(0, 7),
              matched: null,
              importedBy: who,
              importedMs: Date.now(),
            });
          added++;
        } catch (err) {
          if (!/already exists|ALREADY_EXISTS/i.test(err.message || "")) throw err;
        }
      }
      await audit(me, "bank.import", { id: p.data.bank }, { lines: p.data.lines.length, added });
      return json({
        ok: true,
        message: `${added} new line(s) added${added < p.data.lines.length ? `, ${p.data.lines.length - added} already there` : ""}.`,
      });
    }
    if (action === "bank.match") {
      const month = String(b.month || "").slice(0, 7),
        acc = BANKS.includes(b.account) ? b.account : "1000";
      if (!/^\d{4}-\d{2}$/.test(month)) return bad("Choose a month.");
      const { statement, ledger } = await bankMonth(month, acc);
      const r = autoMatch(
        statement.filter((s) => !s.matched),
        ledger.filter((l) => !statement.some((s) => s.matched === l.id))
      );
      for (const [sid, jid] of r.pairs)
        await db().collection("bankLines").doc(sid).update({ matched: jid, matchedBy: "auto" });
      await audit(me, "bank.match", { id: month }, { matched: r.pairs.length });
      return json({ ok: true, message: `${r.pairs.length} line(s) matched.` });
    }
    if (action === "bank.link" || action === "bank.unlink") {
      const d = await db()
        .collection("bankLines")
        .doc(String(b.lineId || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      await d.ref.update(
        action === "bank.link"
          ? { matched: String(b.journalId || "").slice(0, 120), matchedBy: who }
          : { matched: null }
      );
      return json({ ok: true });
    }
    if (action === "bank.post") {
      const d = await db()
        .collection("bankLines")
        .doc(String(b.lineId || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      const l = snap(d),
        account = String(b.account || ""),
        division = String(b.division || "group");
      if (l.matched) return bad("This line is already matched.");
      const bankAcc = BANKS.includes(l.account) ? l.account : "1000";
      if (account === bankAcc || ACCOUNT[account]?.retired || (!POSTABLE.includes(account) && ACCOUNT[account]?.type !== "expense"))
        return bad("Choose an account.");
      if (!(division in DIVISION_CODES)) return bad("Choose a division.");
      const amt = kobo(Math.abs(l.amount)),
        d1 = division === "group" ? null : division,
        lines =
          l.amount > 0
            ? [
                { account: bankAcc, debit: amt, credit: 0, division: d1 },
                { account, debit: 0, credit: amt, division: d1 },
              ]
            : [
                { account, debit: amt, credit: 0, division: d1 },
                { account: bankAcc, debit: 0, credit: amt, division: d1 },
              ];
      const jid = `bank-${l.id}`;
      await commit(l.date, [{ ref: d.ref, mode: "update", data: { matched: jid, matchedBy: who } }], {
        id: jid,
        memo: String(b.memo || l.description || "Bank line").slice(0, 300),
        source: { type: "bank", id: l.id, ref: l.reference || l.bank },
        lines,
        by: who,
      });
      await audit(me, "bank.post", { id: l.id, label: l.description }, { amount: l.amount, account });
      return json({ ok: true });
    }
    if (action === "bank.close") {
      const month = String(b.month || "").slice(0, 7),
        acc = BANKS.includes(b.account) ? b.account : "1000";
      if (!/^\d{4}-\d{2}$/.test(month)) return bad("Choose a month.");
      const { statement, ledger } = await bankMonth(month, acc);
      const matchedIds = new Set(statement.map((s) => s.matched).filter(Boolean));
      const closing = [...statement].reverse().find((s) => s.balance != null)?.balance ?? null;
      await db()
        .collection("bankRecs")
        .doc(`${acc}_${month}`)
        .set({
          month,
          account: acc,
          statementLines: statement.length,
          unmatchedBank: statement.filter((s) => !s.matched).length,
          unmatchedBooks: ledger.filter((l) => !matchedIds.has(l.id)).length,
          statementClosing: closing,
          note: String(b.note || "").slice(0, 500),
          by: who,
          at: Date.now(),
        });
      await audit(me, "bank.close", { id: month });
      return json({ ok: true });
    }
    if (action === "attach") {
      const scope = String(b.scope || ""),
        col = {
          asset: "assets",
          loan: "loans",
          bill: "bills",
          owner: "ownerMoney",
          stockcount: "stockCounts",
          bank: "bankRecs",
        }[scope];
      if (!col || !RECORD_SCOPES[scope].some((c) => can(me, c)))
        return bad("You do not have permission for this.", 403);
      const d = await db()
        .collection(col)
        .doc(String(b.id || ""))
        .get();
      if (!d.exists) return bad("Not found", 404);
      if (!String(b.path || "").startsWith(`staff/${me.uid}/`)) return bad("Upload the file first.");
      const [exists] = await bucket().file(b.path).exists();
      if (!exists) return bad("File not found");
      const f = await db()
        .collection("files")
        .add({
          kind: "record",
          scope,
          requestId: d.id,
          ref: scope,
          path: b.path,
          name: String(b.name || "document").slice(0, 200),
          status: "clean",
          visibility: "internal",
          source: "staff",
          uploadedBy: me.uid,
          createdAt: FieldValue.serverTimestamp(),
        });
      await audit(me, "record.attach", { id: d.id, label: scope });
      return json({ ok: true, id: f.id });
    }
  } catch (err) {
    return bad(err.message || "Something went wrong.");
  }
  return bad("Unknown action");
}

const OWNER_LABEL = {
  in_loan: "put money in (to be paid back)",
  in_capital: "paid for shares",
  out: "took money out",
  dividend: "dividend paid",
  paid_expense: "paid a company cost personally",
};
const PLACE = { transfer: "bank", cash: "cash", petty: "petty cash", paystack: "Paystack" };
