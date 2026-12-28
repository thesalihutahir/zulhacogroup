import "server-only";
import { bucket, db, FieldValue, snap } from "./firebase-admin";
import { customerId } from "./customers";

const clean = (r) => {
  const { salt, ...rest } = r;
  return rest;
};
/** Everything we hold about one customer email. For the customer themself, internal staff notes are left out. */
export async function collectCustomerData(email, { forCustomer = false } = {}) {
  const e = String(email).toLowerCase();
  const [cust, rs, os, is, ds, ap] = await Promise.all([
    db().collection("customers").doc(customerId(e)).get(),
    db().collection("requests").where("customerEmail", "==", e).get(),
    db().collection("orders").where("customerEmail", "==", e).get(),
    db().collection("invoices").where("customerEmail", "==", e).get(),
    db().collection("donations").where("email", "==", e).get(),
    db().collection("applications").where("email", "==", e).get(),
  ]);
  const requests = [];
  for (const d of rs.docs) {
    const msgs = (await d.ref.collection("messages").get()).docs
      .map(snap)
      .filter((m) => !forCustomer || m.visibility === "customer");
    requests.push({ ...clean(snap(d)), messages: msgs });
  }
  const ids = rs.docs.map((d) => d.id),
    tm = (await Promise.all(ids.map((id) => db().collection("testimonials").doc(id).get())))
      .filter((t) => t.exists)
      .map(snap);
  return {
    generatedAt: new Date().toISOString(),
    email: e,
    profile: cust.exists ? snap(cust) : null,
    requests,
    orders: os.docs.map(snap),
    invoices: is.docs.map(snap),
    donations: ds.docs.map(snap),
    jobApplications: ap.docs.map(snap),
    feedback: tm,
  };
}
/** Remove or anonymise personal data. Invoices and payments are kept because accounting records must be retained. */
export async function eraseCustomer(email) {
  const e = String(email).toLowerCase(),
    n = { requests: 0, messages: 0, orders: 0, donations: 0, applications: 0, feedback: 0 };
  await db()
    .collection("customers")
    .doc(customerId(e))
    .delete()
    .catch(() => {});
  const rs = await db().collection("requests").where("customerEmail", "==", e).get();
  for (const d of rs.docs) {
    await d.ref.update({
      contact: { name: "Erased customer", phone: "", email: null, organisation: null },
      customerEmail: null,
      city: null,
      erasedAt: FieldValue.serverTimestamp(),
    });
    n.requests++;
    for (const m of (await d.ref.collection("messages").get()).docs)
      if (m.data().from === "customer") {
        await m.ref.update({ body: "[removed at the customer's request]", authorName: "Customer", files: [] });
        n.messages++;
      }
    // What they sent in the chat goes too, from the records and from storage.
    for (const f of (await db().collection("files").where("requestId", "==", d.id).get()).docs) {
      const x = f.data();
      if (!x.chat || x.source !== "customer") continue;
      for (const path of [x.path, x.small].filter(Boolean)) await bucket().file(path).delete({ ignoreNotFound: true });
      await f.ref.delete();
    }
    const t = await db().collection("testimonials").doc(d.id).get();
    if (t.exists) {
      await t.ref.update({ name: "" });
      n.feedback++;
    }
  }
  for (const d of (await db().collection("orders").where("customerEmail", "==", e).get()).docs) {
    await d.ref.update({
      customer: { name: "Erased customer", phone: "", email: null, organisation: null },
      customerEmail: null,
    });
    n.orders++;
  }
  for (const d of (await db().collection("notices").where("email", "==", e).get()).docs) await d.ref.delete();
  for (const d of (await db().collection("donations").where("email", "==", e).get()).docs) {
    await d.ref.update({ email: null, name: null, anonymous: true });
    n.donations++;
  }
  for (const d of (await db().collection("applications").where("email", "==", e).get()).docs) {
    for (const f of (await db().collection("files").where("requestId", "==", d.id).get()).docs) await f.ref.delete();
    await d.ref.delete();
    n.applications++;
  }
  return n;
}
