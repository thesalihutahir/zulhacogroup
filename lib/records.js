import "server-only";
import { db, snap } from "./firebase-admin";
import { addJournal, assertPeriodOpen } from "./ledger";
import { depreciation, murabahaProfit } from "./core/ledger.js";
import { depreciationChargeKobo, profitDueKobo } from "./core/records.js";
import { monthEnd } from "./core/books.js";
import { moneyRow } from "./core/money-view.js";

/** The month's statement lines and the bank entries in the books, ready to compare. */
export async function bankMonth(month, account = "1000") {
  const [sl, js] = await Promise.all([
    db().collection("bankLines").where("month", "==", month).get(),
    db().collection("journals").where("month", "==", month).get(),
  ]);
  const statement = sl.docs
    .map(snap)
    .filter((s) => (s.account || "1000") === account)
    .sort((a, b) => a.date.localeCompare(b.date) || a.importedMs - b.importedMs);
  const ledger = [];
  for (const j of js.docs.map(snap)) {
    const amt = (j.lines || []).filter((l) => l.account === account).reduce((t, l) => t + l.debit - l.credit, 0);
    if (amt)
      ledger.push({
        id: j.id,
        date: new Date((j.date || 0) + 3600000).toISOString().slice(0, 10),
        amountKobo: amt,
        memo: j.memo || "",
        name: moneyRow(j, account)?.name || "",
        ref: j.source?.ref || "",
        by: j.by || "",
      });
  }
  return { statement, ledger };
}

/**
 * Month-end entries: depreciation on every asset in use and the month's share of Murabaha profit. Each is worked
 * out from what is due by the end of the month less what is already charged, so a missed month is caught up and
 * running it twice adds nothing.
 */
export async function runMonthEnd(month, by = "Automatic, month end") {
  const date = Date.parse(`${monthEnd(month)}T12:00:00+01:00`);
  await assertPeriodOpen(date);
  const [as, ls] = await Promise.all([
    db().collection("assets").where("status", "==", "in_use").get(),
    db().collection("loans").limit(500).get(),
  ]);
  let dep = 0,
    fin = 0;
  for (const d of as.docs) {
    await db().runTransaction(async (tx) => {
      await assertPeriodOpen(date, tx);
      const a = snap(await tx.get(d.ref)),
        jref = db().collection("journals").doc(`dep-${a.id}-${month}`);
      if (a.status !== "in_use" || (await tx.get(jref)).exists) return;
      const amt = depreciationChargeKobo(a, month);
      if (!amt) return;
      addJournal(tx, {
        id: jref.id,
        date,
        memo: `Depreciation: ${a.name}`,
        source: { type: "depreciation", id: a.id, ref: a.name },
        lines: depreciation({ division: a.division, amount: amt }),
        by,
      });
      tx.update(d.ref, { depreciatedKobo: (a.depreciatedKobo || 0) + amt, lastDepreciation: month });
      dep += amt;
    });
  }
  for (const d of ls.docs) {
    if (d.data().kind !== "murabaha") continue;
    await db().runTransaction(async (tx) => {
      await assertPeriodOpen(date, tx);
      const l = snap(await tx.get(d.ref)),
        jref = db().collection("journals").doc(`mur-${l.id}-${month}`);
      if ((await tx.get(jref)).exists) return;
      const amt = profitDueKobo(l.schedule || [], month) - (l.profitRecognisedKobo || 0);
      if (amt <= 0) return;
      addJournal(tx, {
        id: jref.id,
        date,
        memo: `Murabaha profit for ${month}: ${l.lender}`,
        source: { type: "murabaha-profit", id: l.id, ref: l.reference || l.lender },
        lines: murabahaProfit({ division: l.division, amount: amt }),
        by,
      });
      tx.update(d.ref, { profitRecognisedKobo: (l.profitRecognisedKobo || 0) + amt });
      fin += amt;
    });
  }
  return { depreciationKobo: dep, murabahaProfitKobo: fin };
}
