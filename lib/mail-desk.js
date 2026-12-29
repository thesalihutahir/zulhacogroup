import "server-only";
import { db, snap } from "./firebase-admin";
import { can } from "./rbac";
import { memo } from "./memo";
import { notifyUser } from "./notify";
import { listOrders, listRequests } from "./queries";
import { isOpen, jobRows } from "./core/jobs-list.js";
import { customerDocId, jobsOf } from "./core/customers.js";
import { MAILBOXES, addressOf, mailbox } from "./core/mailboxes.js";
import { fail, findMine, isCompany, myBoxes, okId, staffOn, threads } from "./mail";

// Working on email together: who is answering a conversation in Company Inbox, notes only staff see, whether the sender
// is a customer, and the names offered while an address is typed.

/** A conversation in Company Inbox the person may use, or an error for them. */
async function companyThread(staff, box, id) {
  const b = await findMine(staff, box);
  if (!b || !isCompany(b)) throw fail("You cannot use this address.");
  const d = okId(id) && (await threads(box).doc(id).get());
  if (!d?.exists) throw fail("That conversation is no longer there.");
  return { b, t: snap(d), ref: threads(box).doc(id) };
}
/** Who can answer it: { uid, name }, by name. */
export async function helpersFor(staff, box) {
  const b = await findMine(staff, box);
  return b && isCompany(b)
    ? (await staffOn(b))
        .map((s) => ({ uid: s.uid, name: s.name || s.email || "" }))
        .sort((a, z) => a.name.localeCompare(z.name))
    : [];
}
/** Gives a conversation to someone (`uid`), to oneself (none), or to nobody (null). */
export async function assignMail(staff, { box, id, uid }) {
  const { b, t, ref } = await companyThread(staff, box, id);
  if (uid === null) {
    await ref.update({ helperUid: null, helperName: null, open: t.last === "in" });
    return;
  }
  const to =
    !uid || uid === staff.uid
      ? { uid: staff.uid, name: staff.name || staff.email || "" }
      : (await helpersFor(staff, box)).find((s) => s.uid === uid);
  if (!to) throw fail("They cannot use this address.");
  await ref.update({ helperUid: to.uid, helperName: to.name, open: false });
  if (to.uid !== staff.uid)
    await notifyUser(to.uid, {
      title: `${staff.name || "Someone"} gave you an email to answer`,
      body: `${t.subject || "(no subject)"}, to ${b.label}`,
      href: `/admin/mail/${box}/${id}`,
      type: "mail",
    });
}
/** A note under a conversation that only staff see. Whoever answers it, and whoever wrote a note before, is told. */
export async function addMailNote(staff, { box, id, text }) {
  text = String(text || "")
    .trim()
    .slice(0, 2000);
  if (!text) throw fail("Write the note first.");
  const { t, ref } = await companyThread(staff, box, id),
    before = (await ref.collection("notes").limit(100).get()).docs.map((d) => d.data().uid),
    name = staff.name || staff.email || "";
  await ref.collection("notes").add({ uid: staff.uid, name, text, atMs: Date.now() });
  const who = new Set([t.helperUid, ...before].filter((u) => u && u !== staff.uid));
  await Promise.all(
    [...who].map((u) =>
      notifyUser(u, {
        title: `${name}: note on “${t.subject || "(no subject)"}”`,
        body: text,
        href: `/admin/mail/${box}/${id}`,
        type: "mail",
      })
    )
  );
}

/** The person who wrote, as a customer: { known, name, jobs, href, say, action }, or null when that is not theirs to
 *  see, or the address is our own or a robot's. */
export async function customerOf(staff, who) {
  const email = String(who?.email || "").toLowerCase();
  if (!email || /@zulhacogroup\.com$|^(no-?reply|mailer-daemon|postmaster|notifications?)@/i.test(email)) return null;
  const sees = can(staff, "customers:view"),
    c = sees ? await db().collection("customers").doc(customerDocId({ email })).get() : null;
  if (c?.exists) {
    const mine = (list) => jobsOf([`e:${email}`], list);
    const [requests, orders] = await Promise.all([
      can(staff, "requests:view") ? listRequests(staff).then(mine) : [],
      can(staff, "orders:view") ? listOrders(staff).then(mine) : [],
    ]);
    const jobs = jobRows(requests, orders).filter(isOpen);
    const name = c.data().name || who.name || email;
    return {
      known: true,
      title: `${name} is a customer`,
      say: jobs.length ? `${jobs.length} open ${jobs.length === 1 ? "job" : "jobs"}: ${jobs[0].ref}` : "No open job",
      action: jobs.length === 1 ? "Open job" : "Open customer",
      href: jobs.length === 1 ? `/admin/jobs/${jobs[0].id}` : `/admin/customers/${encodeURIComponent(c.id)}`,
    };
  }
  if (!sees || !can(staff, "requests:create")) return null;
  return {
    known: false,
    title: `${who.name || email} is not a customer yet`,
    say: "Making a quote adds them",
    action: "Make a quote",
    href: `/admin/jobs/new?${new URLSearchParams({ name: who.name || "", email })}`,
  };
}

/** Names and addresses that fit what is being typed: customers, staff, and people written with lately. */
export async function peopleFor(staff, q) {
  q = String(q || "")
    .trim()
    .toLowerCase();
  if (q.length < 1) return [];
  const [customers, team, recent] = await Promise.all([
    can(staff, "customers:view")
      ? memo("mail-customers", 60_000, async () =>
          (await db().collection("customers").limit(1000).get()).docs.map(snap).map((c) => ({
            name: c.name || "",
            email: c.email || "",
          }))
        )
      : [],
    memo("mail-team", 60_000, async () =>
      (await db().collection("staff").where("active", "==", true).limit(300).get()).docs
        .map(snap)
        .map((s) => {
          const own = s.mailName || (mailbox(s.ownBox)?.own && s.ownBox);
          return own && { name: s.name || "", email: addressOf(own) };
        })
        .filter(Boolean)
    ),
    memo(`mail-recent-${staff.uid}`, 60_000, async () =>
      (
        await Promise.all((await myBoxes(staff)).map((b) => threads(b.id).orderBy("lastMs", "desc").limit(60).get()))
      ).flatMap((s) => s.docs.map((d) => d.data().who).filter((w) => w?.email))
    ),
  ]);
  const out = new Map(),
    fits = (p) => p.email.toLowerCase().startsWith(q) || ` ${p.name.toLowerCase()}`.includes(` ${q}`);
  const add = (list, kind) => {
    for (const p of list || []) {
      const email = String(p.email || "").toLowerCase();
      if (!email.includes("@") || out.has(email) || !fits({ name: p.name || "", email })) continue;
      out.set(email, { name: p.name || email.split("@")[0], email, kind });
    }
  };
  add(customers, "Customer");
  add(team, "Staff");
  add(
    MAILBOXES.filter((b) => !b.own).map((b) => ({ name: b.name, email: addressOf(b.id) })),
    "Company"
  );
  add(recent, "");
  return [...out.values()].slice(0, 6);
}
