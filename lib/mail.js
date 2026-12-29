import "server-only";
import crypto from "node:crypto";
import PostalMime from "postal-mime";
import { adminAuth, bucket, db, FieldValue, snap } from "./firebase-admin";
import { can, hasRole } from "./rbac";
import { audit } from "./audit";
import { siteUrl } from "./api";
import { sendLetter } from "./email";
import { mailboxCode } from "./core/email-letters.js";
import { notifyUser, staffWith } from "./notify";
import { fmtDate, fmtWhen, safeName } from "./format";
import { requireSecret } from "./core/secrets.js";
import { signNote, readNote } from "./core/ticket.js";
import { findWords, searchWords } from "./core/mail-body.js";
import { pictureType } from "./core/chat.js";
import { plainText } from "./core/email-send.js";
import {
  addressOf,
  BIN_DAYS,
  boxesFor,
  cleanId,
  FOLD,
  foldersOf,
  folds,
  forwards,
  hasRemotePictures,
  isAutomatic,
  MAIL_VIEWS,
  mailbox,
  mailHead,
  MAILBOXES,
  messageIds,
  nameProblem,
  plainSubject,
  previewOf,
  safeHtml,
  senderCheck,
  splitQuote,
  withoutLinks,
  wordsOf,
} from "./core/mailboxes.js";

// Company email in the admin (Email). Each address is one record, mailboxes/{box}, holding its conversations
// (threads/{id}, with messages/{id} inside) and refs/{hash of a Message-ID}, which says where a message is kept, so an
// answer finds its conversation and the same email is never stored twice. A staff member's own address is kept under their
// account id, and mailNames/{name} says whose a name is. Attachments are in private storage, mail/. finds/{thread} holds
// the words a conversation is found by, and blocked/{hash of an address} the senders whose email goes to spam.
// Writing and sending are in lib/mail-send.js; who is answering, staff notes and the customer in lib/mail-desk.js.

const MAX_TEXT = 200_000,
  MAX_HTML = 600_000, // longer ones are kept as a file
  MAX_PAGE = 3_000_000,
  PAGE = 60;

const forward = () => forwards(process.env.MAIL_FORWARD);
export const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
/** An address as the pages show it. */
const shown = (b, name = b.id) => ({ ...b, address: addressOf(name), label: `${name}@` });
/** The address given to a staff member. It is kept under their account, not its name, so it can be renamed. */
const personBox = (s) => shown({ id: s.uid, own: true, uid: s.uid, left: s.active === false }, s.mailName);
const nameDoc = (name) => db().collection("mailNames").doc(name);

/** The address an email arrived at, by the name before the @: the company's own, or a staff member's (an earlier name of
 *  theirs still works). */
export async function findBox(name) {
  name = String(name || "").toLowerCase();
  if (mailbox(name)) return shown(mailbox(name));
  if (nameProblem(name)) return null;
  const n = await nameDoc(name).get();
  if (!n.exists) return null;
  const s = await db().collection("staff").doc(n.data().uid).get();
  return s.exists ? personBox({ ...s.data(), uid: s.id }) : null;
}
/** May this person be given the address? Returns why not, or null. `target`: their staff record, if they have one. */
export async function mailNameProblem(name, target) {
  const wrong = nameProblem(name);
  if (wrong) return wrong;
  const n = await nameDoc(name).get();
  return n.exists && n.data().uid !== target?.uid ? `${addressOf(name)} is taken. Add a surname or an initial.` : null;
}
/** After mailNameProblem. False when someone else was given the name in the same moment. */
export async function giveMailName(name, uid) {
  try {
    await nameDoc(name).create({ uid, at: Date.now() });
    return true;
  } catch (e) {
    const n = await nameDoc(name).get(); // theirs already (an earlier name), or somebody's
    if (!n.exists) throw e;
    return n.data().uid === uid;
  }
}
/** The personal company address (the directors') someone has, or null. `s`: their staff record. */
export const ownedBy = (s) => {
  const me = String(s?.email || "").toLowerCase(),
    b = MAILBOXES.find((x) => x.own && (s?.ownBox === x.id || (me && forward()[x.id] === me)));
  return b ? addressOf(b.id) : null;
};

// ---------- a director connects their own address ----------
// The address belongs to whoever reads the Gmail it is listed with. Someone who signs in to the admin with another email
// proves it with a code sent to that Gmail, so nobody can take somebody else's private address.

const LEADS = ["ceo", "cfo", "coo", "cmo"],
  CODE_MINUTES = 15;
/** The personal addresses this person could connect: those nobody has connected yet, for leaders who have none. */
export async function claimable(staff) {
  if (!staff || staff.protected || ownedBy(staff)) return [];
  if (!staff.director && !LEADS.some((r) => hasRole(staff, r))) return [];
  const free = await Promise.all(
    MAILBOXES.filter((b) => b.own && forward()[b.id]).map(async (b) => !(await nameDoc(b.id).get()).exists && b)
  );
  return free.filter(Boolean).map((b) => ({ id: b.id, address: addressOf(b.id) }));
}
const claimDoc = (uid) => db().collection("mailClaims").doc(uid);
const codeHash = (uid, box, code) =>
  crypto.createHmac("sha256", requireSecret("SESSION_SECRET")).update(`mail-claim|${uid}|${box}|${code}`).digest("hex");
/** Step 1: sends the code. */
export async function startClaim(staff, box) {
  if (!(await claimable(staff)).some((b) => b.id === box)) throw fail("This address cannot be connected to you.");
  const code = String(crypto.randomInt(1e6)).padStart(6, "0");
  await claimDoc(staff.uid).set({ box, code: codeHash(staff.uid, box, code), at: Date.now(), tries: 0 });
  const r = await sendLetter({
    to: forward()[box],
    event: "mail.claim",
    ...mailboxCode({ address: addressOf(box), name: staff.name || staff.email, code, minutes: CODE_MINUTES }),
  });
  if (r?.status !== "sent") throw fail("The code could not be sent. Please try again.");
}
/** Step 2: the code is right, so the address is theirs. */
export async function finishClaim(staff, code) {
  const problem = await db().runTransaction(async (tx) => {
    const d = await tx.get(claimDoc(staff.uid)),
      c = d.exists ? d.data() : null;
    if (!c || c.at < Date.now() - CODE_MINUTES * 60000 || c.tries >= 5) return "Ask for a new code and try again.";
    if (c.code !== codeHash(staff.uid, c.box, String(code || "").replace(/\D/g, ""))) {
      tx.update(claimDoc(staff.uid), { tries: c.tries + 1 });
      return "That code is not right. Check the newest email.";
    }
    if ((await tx.get(nameDoc(c.box))).exists) return "This address is connected to someone already.";
    tx.create(nameDoc(c.box), { uid: staff.uid, at: Date.now() });
    tx.set(db().collection("staff").doc(staff.uid), { ownBox: c.box }, { merge: true });
    tx.delete(claimDoc(staff.uid));
    return null;
  });
  if (problem) throw fail(problem);
  await audit(staff, "mail.claim", { id: staff.uid, label: staff.name || staff.email });
}

export const fail = (message) => Object.assign(new Error(message), { say: true });

export const boxRef = (box) => db().collection("mailboxes").doc(box);
export const threads = (box) => boxRef(box).collection("threads");
export const refDoc = (box, messageId) => boxRef(box).collection("refs").doc(hash(messageId));
export const okId = (id) => /^[\w-]{6,64}$/.test(String(id || ""));

/** Every address the person may use: their own, the shared ones, and for the CEO those of people who have left. */
export async function myBoxes(staff) {
  const left = hasRole(staff, "ceo")
    ? (await db().collection("staff").where("active", "==", false).limit(200).get()).docs
        .map((d) => ({ ...d.data(), uid: d.id }))
        .filter((s) => s.mailName)
    : [];
  return [
    ...(staff.mailName ? [personBox(staff)] : []),
    ...boxesFor(staff, can, forward()).map((b) => shown(b)),
    ...left.map(personBox),
  ];
}
export const findMine = async (staff, box) => (await myBoxes(staff)).find((b) => b.id === box);
export const mayUse = async (staff, box) => !!(await findMine(staff, box));
/** Is it one of the shared ones, or that of somebody who has left (Company Inbox), and not the person's own? */
export const isCompany = (b) => !b.own || !!b.left;
const inScope = (scope) => (b) => (scope === "mine" ? !isCompany(b) : scope === "company" ? isCompany(b) : true);
const person = (a) => ({ name: String(a?.name || "").slice(0, 120), email: String(a?.address || "").toLowerCase() });
const people = (list) =>
  (list || [])
    .flatMap((a) => (a.group ? a.group : [a]))
    .filter((a) => a.address)
    .slice(0, 50)
    .map(person);
export const nameOf = (p) => p?.name || p?.email || "Unknown";

// ---------- receiving ----------

/** The conversation an email belongs to: the one holding a message it answers, else a recent one with the same person
 *  and subject (some mail apps leave the reference out). */
async function findThread(box, answers, subject, from) {
  for (const id of answers.slice(-12).reverse()) {
    const d = await refDoc(box, id).get();
    if (d.exists) return d.data().thread;
  }
  if (!/^\s*re\s*:/i.test(subject)) return null;
  const recent = await threads(box).orderBy("lastMs", "desc").limit(60).get();
  return (
    recent.docs
      .map(snap)
      .find(
        (t) => t.who?.email === from && plainSubject(t.subject).toLowerCase() === plainSubject(subject).toLowerCase()
      )?.id || null
  );
}

/** Where an email's HTML is kept: in its record, or as a file when it does not fit there (pictures written into it,
 *  usually). `long`: too long for either. */
export async function keepHtml(html, path) {
  const size = html ? Buffer.byteLength(html) : 0;
  if (size <= MAX_HTML) return { html: html || null, page: null, long: false };
  if (size > MAX_PAGE) return { html: null, page: null, long: true };
  await bucket().file(path).save(Buffer.from(html), { contentType: "application/octet-stream" });
  return { html: null, page: path, long: false };
}
export const blockedDoc = (box, email) =>
  boxRef(box)
    .collection("blocked")
    .doc(hash(String(email || "").toLowerCase()));
/** Adds a message's words to what its conversation is found by. */
export const noteWords = (batch, box, thread, at, { first, about, body }) =>
  batch.set(
    boxRef(box).collection("finds").doc(thread),
    { atMs: at, w: FieldValue.arrayUnion(...findWords({ about, body, most: first ? 200 : 60 })) },
    { merge: true }
  );

/** Keeps one incoming email. b: from findBox. raw: the message as it arrived; `cut`: only its first part, because it was very large. */
export async function receiveMail(b, raw, { cut = false } = {}) {
  const box = b.id,
    m = await PostalMime.parse(raw),
    header = (k) => m.headers.find((h) => h.key === k)?.value || "";
  const messageId = cleanId(m.messageId) || `none-${hash(Buffer.from(raw).toString("latin1").slice(0, 20000))}`;
  if ((await refDoc(box, messageId).get()).exists) return { repeated: true };

  const from = person(m.from?.group ? m.from.group[0] : m.from),
    subject = String(m.subject || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300),
    now = Date.now(),
    blocked = (await blockedDoc(box, from.email).get()).exists,
    answers = [...new Set([...messageIds(m.references), ...messageIds(m.inReplyTo)])];
  const known = await findThread(box, answers, subject, from.email),
    thread = known || hash(`${box}|${messageId}`),
    id = hash(messageId);
  const whole = m.html ? String(m.html) : null,
    text = (m.text?.trim() ? String(m.text) : wordsOf(whole, plainText)).slice(0, MAX_TEXT),
    { html, page, long } = await keepHtml(whole, `mail/${box}/${id}/page`);

  const files = [];
  if (!cut)
    for (const a of (m.attachments || []).slice(0, 30)) {
      const bytes = new Uint8Array(a.content),
        name = String(a.filename || (a.mimeType === "message/rfc822" ? "email.eml" : "attachment")).slice(0, 200),
        kind = pictureType(bytes),
        path = `mail/${box}/${id}/${files.length}-${safeName(name)}`;
      // What a picture really is comes from its bytes; everything else is only ever downloaded.
      await bucket()
        .file(path)
        .save(bytes, { contentType: kind || "application/octet-stream" });
      files.push({
        name,
        path,
        size: bytes.length,
        picture: !!kind,
        ...(a.contentId ? { cid: cleanId(a.contentId) } : {}),
        ...(a.contentId && (a.related || a.disposition === "inline") && kind ? { inside: true } : {}),
      });
    }
  const attached = files.some((f) => !f.inside),
    quiet = blocked || isAutomatic(header),
    was = known ? (await threads(box).doc(known).get()).data() : null,
    helper = isCompany(b) && was?.helperUid ? was.helperUid : null,
    replyTo = people(m.replyTo)[0];

  const batch = db().batch(),
    t = threads(box).doc(thread);
  batch.create(refDoc(box, messageId), { thread, at: now });
  batch.create(t.collection("messages").doc(id), {
    way: "in",
    atMs: now,
    messageId,
    references: answers.slice(-20),
    from,
    to: people(m.to),
    cc: people(m.cc),
    replyTo: replyTo && replyTo.email !== from.email ? replyTo : null,
    subject,
    text,
    html,
    ...(page ? { page } : {}),
    files,
    cut: cut || long ? (cut ? "files" : "layout") : null,
    sender: senderCheck(header("authentication-results"), from.email),
  });
  batch.set(
    t,
    {
      who: from,
      ...(known ? {} : { subject: subject || "(no subject)" }),
      preview: previewOf(text),
      last: "in",
      lastMs: now,
      ...(blocked ? { ...PLACES(), spamMs: now } : { ...PLACES(), inboxMs: now }),
      unread: !blocked,
      ...(isCompany(b) && !quiet && !helper ? { open: true } : {}),
      ...(attached ? { files: true } : {}),
    },
    { merge: true }
  );
  noteWords(batch, box, thread, now, {
    first: !known,
    about: [from.name, from.email, subject, ...files.filter((f) => !f.inside).map((f) => f.name)],
    body: splitQuote(text).text,
  });
  try {
    await batch.commit();
  } catch (e) {
    if (/already exists/i.test(e.message || "")) return { repeated: true };
    throw e;
  }
  if (!quiet)
    await tell(b, thread, from, subject || previewOf(text), helper).catch((e) => console.error("mail", e.message));
  return { thread, id };
}

/** Who hears about a new email: its owner, or for a shared address whoever is answering that conversation, else everyone
 *  who may use it. */
async function tell(b, thread, from, about, helper) {
  const box = b.id,
    note = {
      title: b.own && !b.left ? `Email from ${nameOf(from)}` : `Email to ${b.label} from ${nameOf(from)}`,
      body: about,
      href: `/admin/mail/${box}/${thread}`,
      type: "email",
    };
  if (b.uid && !b.left) return notifyUser(b.uid, note);
  if (b.left) {
    const ceos = (await staffWith("mail:open")).filter((s) => hasRole(s, "ceo"));
    return Promise.all(ceos.map((s) => notifyUser(s.uid, note)));
  }
  if (b.own) {
    const n = await nameDoc(box).get(),
      owner = n.exists
        ? n.data()
        : await adminAuth()
            .getUserByEmail(forward()[box] || "")
            .catch(() => null);
    return owner && notifyUser(owner.uid, note);
  }
  const staff = await staffOn(b),
    theirs = staff.filter((s) => s.uid === helper);
  await Promise.all((theirs.length ? theirs : staff).slice(0, 40).map((s) => notifyUser(s.uid, note)));
}
/** Everyone who may use a shared address. */
export const staffOn = async (b) =>
  b.own
    ? []
    : (await staffWith("mail:use", b.division)).filter((s) => boxesFor(s, can, forward()).some((x) => x.id === b.id));

// ---------- reading ----------

export const boxLabel = (b) => (b.left ? `${b.label} (left)` : b.own ? "My inbox" : b.label);
export const boxName = (b) => ({ id: b.id, address: b.address, label: boxLabel(b), own: !!b.own && !b.left });
export const unreadIn = (b, max) => threads(b.id).where("unread", "==", true).limit(max).get();

/** How many emails are not read, for the number in the menu. It shows "9+" from ten, so no more are counted. */
export async function unreadMail(staff) {
  if (!can(staff, "mail:open")) return 0;
  const n = await Promise.all((await myBoxes(staff)).map((b) => unreadIn(b, 10)));
  return n.reduce((sum, s) => sum + s.size, 0);
}

/** A conversation as the lists show it. `field`: the time the list is ordered by. */
const listed = (t, b, field, me, sent) => ({
  id: t.id,
  box: b.id,
  boxLabel: boxLabel(b),
  who: `${sent ? "To " : ""}${nameOf(t.who)}`,
  email: t.who?.email || "",
  subject: t.subject || "(no subject)",
  preview: withoutLinks(t.preview),
  replied: t.last === "out",
  unread: !!t.unread,
  star: !!t.starMs,
  files: !!t.files,
  at: t[field] || t.lastMs,
  when: field === "snoozeMs" ? `Until ${fmtDate(t.snoozeMs)}` : fmtWhen(t[field] || t.lastMs),
  // Shared addresses only: who answers it, or that nobody does yet.
  ...(isCompany(b)
    ? {
        open: !!t.open,
        helper: t.helperUid ? { name: t.helperName || "", me: t.helperUid === me } : null,
        answered: t.last === "out" ? t.answeredBy || t.helperName || "" : "",
      }
    : {}),
  href: `/admin/mail/${b.id}/${t.id}`,
});
const FILTERS = { unread: (t) => t.unread, files: (t) => t.files, star: (t) => t.starMs };

/** One list: { items, next }. `next` goes back in as `before` for the older ones. */
async function pageOf(staff, from, v, { before = null, filter = null } = {}) {
  const keep = FILTERS[filter] || (() => true);
  if (v.where) {
    const [field, value] = v.where(staff);
    const lists = await Promise.all(from.map((b) => threads(b.id).where(field, "==", value).limit(200).get()));
    return {
      items: lists
        .flatMap((s, i) => s.docs.map((d) => [snap(d), from[i]]))
        .filter(([t]) => !t.binMs && !t.spamMs && keep(t))
        .sort(([a], [b]) => b.lastMs - a.lastMs)
        .map(([t, b]) => listed(t, b, "lastMs", staff.uid)),
      next: null,
    };
  }
  let items = [],
    at = before;
  // With a filter one page may hold few that fit, so a few more are read.
  for (let round = 0; round < (filter ? 5 : 1); round++) {
    const lists = await Promise.all(
      from.map((b) => {
        const q = threads(b.id).orderBy(v.field, "desc").limit(PAGE);
        return (at ? q.startAfter(at) : q).get();
      })
    );
    const all = lists
        .flatMap((s, i) => s.docs.map((d) => [snap(d), from[i]]))
        .sort(([a], [b]) => b[v.field] - a[v.field]),
      page = all.slice(0, PAGE);
    items = [
      ...items,
      ...page.filter(([t]) => keep(t)).map(([t, b]) => listed(t, b, v.field, staff.uid, v.id === "sent")),
    ];
    at = all.length > PAGE || lists.some((s) => s.size === PAGE) ? page.at(-1)[0][v.field] : null;
    if (!at || items.length >= 30) break;
  }
  return { items, next: at };
}

/** Conversations holding every word looked for, newest first: by the words kept for each, and among the recent ones by
 *  name and subject (those kept before there were words). Not the bin or spam. */
async function findMail(staff, from, q, filter) {
  const words = searchWords(q),
    keep = FILTERS[filter] || (() => true);
  if (!words.length) return [];
  const each = await Promise.all(
    from.map(async (b) => {
      const [hits, recent] = await Promise.all([
        boxRef(b.id).collection("finds").where("w", "array-contains", words[0]).limit(150).get(),
        threads(b.id).orderBy("lastMs", "desc").limit(PAGE).get(),
      ]);
      const ids = hits.docs
          .map(snap)
          .filter((f) => words.every((w) => f.w.includes(w)))
          .sort((x, y) => y.atMs - x.atMs)
          .slice(0, 40)
          .map((f) => f.id),
        have = new Map(recent.docs.map((d) => [d.id, snap(d)])),
        looks = (t) => {
          const about = findWords({ about: [t.who?.name, t.who?.email, t.subject], body: t.preview });
          return words.every((w) => about.includes(w));
        };
      const more = await Promise.all(ids.filter((id) => !have.has(id)).map((id) => threads(b.id).doc(id).get()));
      return [
        ...[...have.values()].filter((t) => ids.includes(t.id) || looks(t)),
        ...more.filter((d) => d.exists).map(snap),
      ]
        .filter((t) => !t.binMs && !t.spamMs && keep(t))
        .map((t) => listed(t, b, "lastMs", staff.uid));
    })
  );
  return each
    .flat()
    .sort((a, b) => b.at - a.at)
    .slice(0, 80);
}

/** The Email screen: the person's addresses with how many unread, and the conversations of one or all of them.
 *  `scope`: "mine" or "company" for one of the two inboxes; app versions from before them ask for everything. */
export async function loadMail(
  staff,
  { scope = "all", box = "all", view = "inbox", q = "", filter = "", before } = {}
) {
  const mine = (await myBoxes(staff)).filter(inScope(scope)),
    chosen = mine.some((b) => b.id === box) ? box : "all",
    from = mine.filter((b) => chosen === "all" || b.id === chosen),
    folders = foldersOf(scope),
    v = folders.find((x) => x.id === view) || folders[0];
  const [page, unread, claims, waiting] = await Promise.all([
    q
      ? findMail(staff, from, q, filter).then((items) => ({ items, next: null }))
      : v.drafts
        ? { items: [], next: null } // lib/mail-send.js's draftList
        : pageOf(staff, from, v, { before: Number(before) || null, filter }),
    Promise.all(mine.map((b) => unreadIn(b, 99))),
    scope === "company" ? [] : claimable(staff),
    scope === "company"
      ? Promise.all([
          Promise.all(mine.map((b) => threads(b.id).where("open", "==", true).limit(99).get())),
          Promise.all(mine.map((b) => threads(b.id).where("helperUid", "==", staff.uid).limit(99).get())),
        ])
      : null,
  ]);
  const sum = (lists) => lists.reduce((n, s) => n + s.size, 0),
    all = sum(unread);
  return {
    scope,
    box: chosen,
    view: v.id,
    views: folders.map(({ id, label }) => ({ id, label })),
    counts: {
      inbox: all,
      ...(waiting ? { open: sum(waiting[0]), helping: sum(waiting[1]) } : {}),
    },
    boxes: mine.map((b, i) => ({ ...boxName(b), unread: unread[i].size })),
    unread: all,
    claims,
    // Nobody has given them an address of their own yet.
    noOwn: scope !== "company" && !mine.some((b) => !isCompany(b)) && !claims.length && !staff.protected,
    ...page,
  };
}

/** What Email opens with: My Inbox, and Company Inbox for those who may use a shared address. */
export async function loadMailHome(staff) {
  const boxes = await myBoxes(staff),
    own = boxes.filter((b) => !isCompany(b)),
    company = boxes.filter(isCompany);
  const [claims, unread, latest, open] = await Promise.all([
    claimable(staff),
    Promise.all(boxes.map((b) => unreadIn(b, 99))),
    pageOf(staff, own, MAIL_VIEWS[0]),
    Promise.all(company.map((b) => threads(b.id).where("open", "==", true).limit(99).get())),
  ]);
  const count = (b) => unread[boxes.indexOf(b)].size,
    total = (list) => list.reduce((n, b) => n + count(b), 0);
  return {
    mine: own.length ? { address: own[0].address, unread: total(own), items: latest.items.slice(0, 3) } : null,
    company: company.length
      ? {
          unread: total(company),
          open: open.reduce((n, s) => n + s.size, 0),
          boxes: company.map((b) => ({ ...boxName(b), about: b.left ? b.address : b.about, unread: count(b) })),
        }
      : null,
    claims,
    noOwn: !own.length && !claims.length && !staff.protected,
  };
}

export async function readThread(box, id) {
  if (!okId(id)) return null;
  const [t, ms] = await Promise.all([
    threads(box).doc(id).get(),
    threads(box).doc(id).collection("messages").orderBy("atMs", "asc").limit(200).get(),
  ]);
  return t.exists ? { ...snap(t), messages: ms.docs.map(snap) } : null;
}
const fileUrl = (box, thread, msg, n, view) =>
  `/api/admin/mail/file?${new URLSearchParams({ box, thread, msg, n: String(n), ...(view ? { view: "1" } : {}) })}`;

const PICTURE = "mail-picture";
/** The picture a signed address from loadMailThread stands for: { path, name, picture }, or null. */
export async function mailPicture(note) {
  const q = await readNote(requireSecret("SESSION_SECRET"), PICTURE, note);
  if (!q) return null;
  const d = await threads(q.box).doc(q.thread).collection("messages").doc(q.msg).get(),
    f = d.exists && d.data().files?.[q.n];
  return f?.picture ? f : null;
}
/** An email as its sender designed it: { html, head, held, fold }. The website and the app put them together the same
 *  way. `held`: the head to use until the person asks for the pictures, because the sender could not be confirmed.
 *  The app's web view has no session, so there the pictures inside the email have signed addresses. */
async function designOf(box, thread, m, quote, app) {
  const html = m.html || (m.page && (await readPage(m.page)));
  if (!html) return null;
  const urls = new Map();
  for (const [n, f] of (m.files || []).entries())
    if (f.cid && f.picture && !urls.has(f.cid))
      urls.set(
        f.cid,
        app
          ? `${siteUrl()}/api/app/mail/picture?k=${await signNote(requireSecret("SESSION_SECRET"), PICTURE, { box, thread, msg: m.id, n }, 86400)}`
          : fileUrl(box, thread, m.id, n, true)
      );
  // It is always shown on white, so its colours for a dark screen must not come on with the person's own dark mode.
  const safe = safeHtml(html, (cid) => urls.get(cid) || "").replace(
      /prefers-color-scheme\s*:\s*dark/gi,
      "prefers-color-scheme:none"
    ),
    look = app ? { own: siteUrl() } : { newTab: true };
  return {
    html: safe,
    head: mailHead(look),
    held: m.sender === "no" && hasRemotePictures(safe) ? mailHead({ ...look, pictures: false }) : null,
    fold: m.quoted || folds(safe, quote) ? FOLD : null,
  };
}
export const readPage = async (path) => {
  const r = await bucket().file(path).stream();
  return r.ok ? r.text() : null;
};

/** One conversation, oldest message first. null when there is none, or it is not theirs to see. */
export async function loadMailThread(staff, box, id, { app = false } = {}) {
  const b = await findMine(staff, box);
  if (!b) return null;
  const [t, notes] = await Promise.all([
    readThread(box, id),
    isCompany(b) && okId(id) ? threads(box).doc(id).collection("notes").orderBy("atMs", "asc").limit(100).get() : null,
  ]);
  if (!t) return null;
  const last = [...t.messages].reverse().find((m) => m.way === "in") || t.messages.at(-1),
    us = b.address;
  const read = async (m) => {
    const { text, quote } = m.way === "in" ? splitQuote(m.text) : { text: m.text, quote: "" };
    return {
      id: m.id,
      mine: m.way === "out",
      from: nameOf(m.from),
      email: m.from?.email || "",
      by: m.by?.name || "",
      to: (m.to || []).map((p) => p.email),
      cc: (m.cc || []).map((p) => p.email),
      bcc: (m.bcc || []).map((p) => p.email),
      at: m.atMs,
      when: fmtDate(m.atMs),
      text,
      quote,
      design: await designOf(box, id, m, quote, app),
      sender: m.sender || null,
      note:
        m.cut === "files"
          ? "This email is very large. Its attachments are in Gmail."
          : m.cut === "layout"
            ? "This email is very long, so only its words are shown."
            : null,
      files: (m.files || [])
        .map((f, n) => ({
          name: f.name,
          size: f.size,
          picture: !!f.picture,
          inside: !!f.inside,
          url: fileUrl(box, id, m.id, n),
          view: f.picture ? fileUrl(box, id, m.id, n, true) : null,
        }))
        .filter((f) => !f.inside),
    };
  };
  const messages = await Promise.all(t.messages.map(read));
  // Who an answer goes to: the last person who wrote; "Reply to all" adds everyone else on that email.
  const to = last ? (last.way === "in" ? [(last.replyTo || last.from).email] : last.to.map((p) => p.email)) : [];
  const others = last
    ? [...(last.to || []), ...(last.cc || [])].map((p) => p.email).filter((e) => e !== us && !to.includes(e))
    : [];
  return {
    id,
    box: boxName(b),
    subject: t.subject || "(no subject)",
    unread: !!t.unread,
    star: !!t.starMs,
    place: t.binMs
      ? "bin"
      : t.spamMs
        ? "spam"
        : t.snoozeMs
          ? "snoozed"
          : t.inboxMs
            ? "inbox"
            : t.doneMs
              ? "done"
              : "sent",
    until: t.snoozeMs ? fmtDate(t.snoozeMs) : null,
    who: { name: t.who?.name || "", email: t.who?.email || "" },
    company: notes
      ? {
          open: !!t.open,
          helper: t.helperUid ? { uid: t.helperUid, name: t.helperName || "", me: t.helperUid === staff.uid } : null,
          notes: notes.docs
            .map(snap)
            .map((n) => ({ id: n.id, name: n.name, text: n.text, mine: n.uid === staff.uid, when: fmtWhen(n.atMs) })),
        }
      : null,
    reply: { to: to.filter(Boolean), cc: [...new Set(others)] },
    messages,
  };
}

/** An attachment: { path, name, picture }, or null. */
export async function mailFile(staff, { box, thread, msg, n }) {
  if (!okId(thread) || !okId(msg) || !(await mayUse(staff, box))) return null;
  const d = await threads(box).doc(thread).collection("messages").doc(msg).get();
  return (d.exists && d.data().files?.[Number(n)]) || null;
}

// ---------- sorting ----------

/** A conversation is in one of these places at a time. */
function PLACES() {
  const gone = FieldValue.delete();
  return { inboxMs: gone, doneMs: gone, binMs: gone, spamMs: gone, snoozeMs: gone };
}
const closed = () => ({ unread: false, open: FieldValue.delete() });
const MOVES = {
  read: () => ({ unread: false }),
  unread: () => ({ unread: true }),
  star: () => ({ starMs: Date.now() }),
  unstar: () => ({ starMs: FieldValue.delete() }),
  done: (last) => ({ ...PLACES(), doneMs: last, ...closed() }),
  inbox: (last) => ({ ...PLACES(), inboxMs: last }),
  snooze: (last, until) => ({ ...PLACES(), snoozeMs: until, unread: false }),
  bin: () => ({ ...PLACES(), binMs: Date.now(), sentMs: FieldValue.delete(), ...closed() }),
  spam: () => ({ ...PLACES(), spamMs: Date.now(), sentMs: FieldValue.delete(), ...closed() }),
  block: () => MOVES.spam(), // and everything they send from now on
};
const AWAY = ["bin", "spam", "block"];
export const isMove = (action) => Object.hasOwn(MOVES, action);
export const timerDoc = (id) => db().collection("mailTimers").doc(id);
/** Moves one conversation. `until`: for "snooze", when it comes back. False when it is not there. */
export async function moveMail(staff, { box, id, action, until }) {
  const b = await findMine(staff, box),
    t = b && okId(id) && (await threads(box).doc(id).get());
  if (!t?.exists) return false;
  const d = t.data(),
    now = Date.now();
  until = Number(until);
  if (action === "snooze" && !(until > now && until < now + 366 * 864e5)) throw fail("Choose a time from now on.");
  const change = MOVES[action](d.lastMs || now, until);
  // Out of the bin, a conversation we wrote in is under Sent again; the bin remembers when.
  if (AWAY.includes(action)) change.wasSentMs = d.sentMs || d.wasSentMs || null;
  if (action === "inbox" && (d.binMs || d.spamMs) && d.wasSentMs) change.sentMs = d.wasSentMs;
  const batch = db().batch(),
    timer = timerDoc(`snooze-${box}-${id}`),
    sender = d.who?.email;
  batch.update(threads(box).doc(id), change);
  if (action === "snooze") batch.set(timer, { kind: "snooze", atMs: until, box, thread: id });
  else if (d.snoozeMs && Object.hasOwn(change, "snoozeMs")) batch.delete(timer);
  if (action === "block" && sender) batch.set(blockedDoc(box, sender), { email: sender, at: now, by: staff.uid });
  // "Not spam" also lets the sender in again.
  if (action === "inbox" && d.spamMs && sender) batch.delete(blockedDoc(box, sender));
  await batch.commit();
  if (AWAY.includes(action) && isCompany(b)) await audit(staff, `mail.${action}`, { id, label: b.address });
  return true;
}
/** Several at once: how many were moved. */
export async function moveMany(staff, items, action, until) {
  let n = 0;
  for (const { box, id } of items.slice(0, 100)) if (await moveMail(staff, { box, id, action, until })) n++;
  return n;
}
/** A hidden conversation whose time has come is new in the inbox again. */
export async function wakeMail({ box, thread }) {
  const ref = threads(box).doc(thread),
    d = await ref.get();
  if (!d.exists || !d.data().snoozeMs || d.data().snoozeMs > Date.now()) return;
  await ref.update({ ...PLACES(), inboxMs: Date.now(), unread: true });
}

/** Once a day: conversations that have been in the bin or in spam for a month are deleted, with their attachments. */
export async function emptyMailBins(now = Date.now()) {
  let n = 0;
  const people = (await db().collection("mailNames").limit(500).get()).docs.map((d) => d.data().uid);
  for (const box of new Set([...MAILBOXES.map((b) => b.id), ...people]))
    for (const place of ["binMs", "spamMs"]) {
      const old = (await threads(box).orderBy(place, "asc").limit(40).get()).docs
        .map(snap)
        .filter((t) => t[place] < now - BIN_DAYS * 864e5);
      for (const t of old) {
        await deleteThread(box, t.id);
        n++;
      }
    }
  return n;
}
async function deleteThread(box, id) {
  const full = await readThread(box, id),
    ref = threads(box).doc(id);
  for (const path of full.messages.flatMap((m) => [...(m.files || []).map((f) => f.path), ...(m.page ? [m.page] : [])]))
    await bucket().file(path).delete({ ignoreNotFound: true });
  const batch = db().batch();
  for (const m of full.messages) {
    batch.delete(ref.collection("messages").doc(m.id));
    if (m.messageId) batch.delete(refDoc(box, m.messageId));
  }
  for (const d of (await ref.collection("notes").limit(200).get()).docs) batch.delete(d.ref);
  batch.delete(boxRef(box).collection("finds").doc(id));
  batch.delete(ref);
  await batch.commit();
}
