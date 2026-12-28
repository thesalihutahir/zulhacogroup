import "server-only";
import crypto from "node:crypto";
import PostalMime from "postal-mime";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminAuth, bucket, db, FieldValue, snap } from "./firebase-admin";
import { can, hasRole } from "./rbac";
import { audit } from "./audit";
import { siteUrl } from "./api";
import { sendLetter } from "./email";
import { mailboxCode } from "./core/email-letters.js";
import { notifyUser, staffWith } from "./notify";
import { fmtDate, fmtWhen, safeName } from "./format";
import { isTestEmail } from "./testdata";
import { requireSecret } from "./core/secrets.js";
import { signNote, readNote } from "./core/ticket.js";
import { pictureType } from "./core/chat.js";
import { plainText } from "./core/email-send.js";
import {
  addressOf,
  BIN_DAYS,
  boxesFor,
  cleanId,
  composeMail,
  FOLD,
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
  readAddresses,
  referencesFor,
  replySubject,
  safeHtml,
  senderCheck,
  sendProblem,
  splitQuote,
  withoutLinks,
  wordsOf,
} from "./core/mailboxes.js";

// Company email in the admin (Email). Each address is one record, mailboxes/{box}, holding its conversations
// (threads/{id}, with messages/{id} inside) and refs/{hash of a Message-ID}, which says where a message is kept, so an
// answer finds its conversation and the same email is never stored twice. A staff member's own address is kept under their
// account id, and mailNames/{name} says whose a name is. Attachments are in private storage, mail/.

const MAX_TEXT = 200_000,
  MAX_HTML = 600_000, // longer ones are kept as a file
  MAX_PAGE = 3_000_000,
  PAGE = 60;
export const MAX_ATTACHED = 15 * 1024 * 1024; // in one email; mail servers refuse much more
export const MAX_ATTACHMENTS = 10;
/** Never sent by email: mail servers refuse them, and a phone or computer could run them. */
const RUNS = /\.(exe|bat|cmd|com|scr|js|jse|vbs|vbe|msi|jar|apk|ps1|hta|lnk|dll|iso|html?|svg)$/i;

const forward = () => forwards(process.env.MAIL_FORWARD);
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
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

const boxRef = (box) => db().collection("mailboxes").doc(box);
const threads = (box) => boxRef(box).collection("threads");
const refDoc = (box, messageId) => boxRef(box).collection("refs").doc(hash(messageId));
const okId = (id) => /^[\w-]{6,64}$/.test(String(id || ""));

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
const findMine = async (staff, box) => (await myBoxes(staff)).find((b) => b.id === box);
export const mayUse = async (staff, box) => !!(await findMine(staff, box));
const person = (a) => ({ name: String(a?.name || "").slice(0, 120), email: String(a?.address || "").toLowerCase() });
const people = (list) =>
  (list || [])
    .flatMap((a) => (a.group ? a.group : [a]))
    .filter((a) => a.address)
    .slice(0, 50)
    .map(person);
const nameOf = (p) => p?.name || p?.email || "Unknown";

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
    answers = [...new Set([...messageIds(m.references), ...messageIds(m.inReplyTo)])];
  const known = await findThread(box, answers, subject, from.email),
    thread = known || hash(`${box}|${messageId}`),
    id = hash(messageId);
  let html = m.html ? String(m.html) : null;
  const text = (m.text?.trim() ? String(m.text) : wordsOf(html, plainText)).slice(0, MAX_TEXT);
  // A very long design (pictures written into it, usually) does not fit in the record, so it is kept as a file.
  const size = html ? Buffer.byteLength(html) : 0,
    page = size > MAX_HTML && size <= MAX_PAGE ? `mail/${box}/${id}/page` : null,
    long = size > MAX_PAGE;
  if (page) await bucket().file(page).save(Buffer.from(html), { contentType: "application/octet-stream" });
  if (page || long) html = null;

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
    quiet = isAutomatic(header),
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
      inboxMs: now,
      doneMs: FieldValue.delete(),
      binMs: FieldValue.delete(),
      unread: true,
      ...(attached ? { files: true } : {}),
    },
    { merge: true }
  );
  try {
    await batch.commit();
  } catch (e) {
    if (/already exists/i.test(e.message || "")) return { repeated: true };
    throw e;
  }
  if (!quiet) await tell(b, thread, from, subject || previewOf(text)).catch((e) => console.error("mail", e.message));
  return { thread, id };
}

/** Who hears about a new email: everyone who may use the address, or its owner. */
async function tell(b, thread, from, about) {
  const box = b.id,
    note = {
      title: b.own && !b.left ? `Email from ${nameOf(from)}` : `Email to ${b.label} from ${nameOf(from)}`,
      body: about,
      href: `/admin/mail/${box}/${thread}`,
      type: "mail",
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
  const staff = (await staffWith("mail:use", b.division)).filter((s) =>
    boxesFor(s, can, forward()).some((x) => x.id === box)
  );
  await Promise.all(staff.slice(0, 40).map((s) => notifyUser(s.uid, note)));
}

// ---------- reading ----------

const boxLabel = (b) => (b.left ? `${b.label} (left)` : b.own ? "My inbox" : b.label);
const boxName = (b) => ({ id: b.id, address: b.address, label: boxLabel(b), own: !!b.own && !b.left });
const unreadIn = (b, max) => threads(b.id).where("unread", "==", true).limit(max).get();

/** How many emails are not read, for the number in the menu. It shows "9+" from ten, so no more are counted. */
export async function unreadMail(staff) {
  if (!can(staff, "mail:open")) return 0;
  const n = await Promise.all((await myBoxes(staff)).map((b) => unreadIn(b, 10)));
  return n.reduce((sum, s) => sum + s.size, 0);
}

/** The Email screen: the person's addresses with how many unread, and the conversations of one or all of them. */
export async function loadMail(staff, { box = "all", view = "inbox" } = {}) {
  const mine = await myBoxes(staff),
    v = MAIL_VIEWS.find((x) => x.id === view) || MAIL_VIEWS[0],
    chosen = mine.some((b) => b.id === box) ? box : "all",
    from = mine.filter((b) => chosen === "all" || b.id === chosen);
  const [lists, unread, claims] = await Promise.all([
    Promise.all(from.map((b) => threads(b.id).orderBy(v.field, "desc").limit(PAGE).get())),
    Promise.all(mine.map((b) => unreadIn(b, 99))),
    claimable(staff),
  ]);
  const items = lists
    .flatMap((s, i) => s.docs.map((d) => ({ ...snap(d), box: from[i].id, boxLabel: boxLabel(from[i]) })))
    .sort((a, b) => b[v.field] - a[v.field])
    .slice(0, PAGE)
    .map((t) => ({
      id: t.id,
      box: t.box,
      boxLabel: t.boxLabel,
      who: `${v.id === "sent" ? "To " : ""}${nameOf(t.who)}`,
      email: t.who?.email || "",
      subject: t.subject || "(no subject)",
      preview: withoutLinks(t.preview),
      replied: t.last === "out",
      unread: !!t.unread,
      files: !!t.files,
      at: t[v.field],
      when: fmtWhen(t[v.field]),
      href: `/admin/mail/${t.box}/${t.id}`,
    }));
  return {
    box: chosen,
    view: v.id,
    views: MAIL_VIEWS.map(({ id, label }) => ({ id, label })),
    boxes: mine.map((b, i) => ({ ...boxName(b), unread: unread[i].size })),
    unread: unread.reduce((n, s) => n + s.size, 0),
    claims,
    // Nobody has given them an address of their own yet.
    noOwn: !mine.some((b) => b.own && !b.left) && !claims.length && !staff.protected,
    items,
  };
}

async function readThread(box, id) {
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
  const safe = safeHtml(html, (cid) => urls.get(cid) || ""),
    look = app ? { own: siteUrl() } : { newTab: true };
  return {
    html: safe,
    head: mailHead(look),
    held: m.sender === "no" && hasRemotePictures(safe) ? mailHead({ ...look, pictures: false }) : null,
    fold: folds(safe, quote) ? FOLD : null,
  };
}
const readPage = async (path) => {
  const r = await bucket().file(path).stream();
  return r.ok ? r.text() : null;
};

/** One conversation, oldest message first. null when there is none, or it is not theirs to see. */
export async function loadMailThread(staff, box, id, { app = false } = {}) {
  const b = await findMine(staff, box);
  if (!b) return null;
  const t = await readThread(box, id);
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
    place: t.binMs ? "bin" : t.inboxMs ? "inbox" : t.doneMs ? "done" : "sent",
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

const MOVES = {
  read: () => ({ unread: false }),
  unread: () => ({ unread: true }),
  done: (now) => ({ doneMs: now, inboxMs: FieldValue.delete(), binMs: FieldValue.delete(), unread: false }),
  inbox: (now) => ({ inboxMs: now, doneMs: FieldValue.delete(), binMs: FieldValue.delete() }),
  bin: (now) => ({
    binMs: now,
    inboxMs: FieldValue.delete(),
    doneMs: FieldValue.delete(),
    sentMs: FieldValue.delete(),
    unread: false,
  }),
};
export const isMove = (action) => Object.hasOwn(MOVES, action);
export async function moveMail(staff, { box, id, action }) {
  const b = await findMine(staff, box),
    t = b && okId(id) && (await threads(box).doc(id).get());
  if (!t?.exists) return false;
  const d = t.data(),
    change = MOVES[action](d.lastMs || Date.now());
  // Out of the bin, a conversation we wrote in is under Sent again; the bin remembers when.
  if (action === "bin") Object.assign(change, { binMs: Date.now(), wasSentMs: d.sentMs || d.wasSentMs || null });
  if (action === "inbox" && d.binMs && d.wasSentMs) change.sentMs = d.wasSentMs;
  await threads(box).doc(id).update(change);
  if (action === "bin" && (!b.own || b.left)) await audit(staff, "mail.bin", { id, label: b.address });
  return true;
}

/** Once a day: conversations that have been in the bin for a month are deleted, with their attachments. */
export async function emptyMailBins(now = Date.now()) {
  let n = 0;
  const people = (await db().collection("mailNames").limit(500).get()).docs.map((d) => d.data().uid);
  for (const box of new Set([...MAILBOXES.map((b) => b.id), ...people])) {
    const old = (await threads(box).orderBy("binMs", "asc").limit(40).get()).docs
      .map(snap)
      .filter((t) => t.binMs < now - BIN_DAYS * 864e5);
    for (const t of old) {
      const full = await readThread(box, t.id);
      for (const path of full.messages.flatMap((m) => [
        ...(m.files || []).map((f) => f.path),
        ...(m.page ? [m.page] : []),
      ]))
        await bucket().file(path).delete({ ignoreNotFound: true });
      const batch = db().batch();
      for (const m of full.messages) {
        batch.delete(threads(box).doc(t.id).collection("messages").doc(m.id));
        if (m.messageId) batch.delete(refDoc(box, m.messageId));
      }
      batch.delete(threads(box).doc(t.id));
      await batch.commit();
      n++;
    }
  }
  return n;
}

// ---------- sending ----------

const purpose = "mail-file";
/** Attaching a file, step 1: a one-off address to send the bytes to, and a receipt to send with the email. */
export async function startMailUpload(staff, { name, size, contentType }, origin) {
  name = String(name || "").slice(0, 200);
  if (!name || RUNS.test(name)) return { error: "That kind of file cannot be sent by email." };
  if (!(size > 0) || size > MAX_ATTACHED)
    return { error: `The files in one email can be up to ${MAX_ATTACHED / 1048576} MB together.` };
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(String(contentType || "")) ? contentType : "application/octet-stream",
    path = `mail/out/${Date.now()}-${crypto.randomBytes(8).toString("hex")}-${safeName(name)}`;
  const [url, receipt] = await Promise.all([
    bucket().file(path).uploadSession({ contentType: type, size, origin }),
    signNote(requireSecret("SESSION_SECRET"), purpose, { who: staff.uid, path, name, type }, 86400),
  ]);
  return { url, receipt, contentType: type };
}

const sender = () => {
  try {
    return getCloudflareContext().env?.EMAIL || null;
  } catch {
    return globalThis.__testMailer || null;
  }
};
const fail = (message) => Object.assign(new Error(message), { say: true });

/** Sends an email from one of our addresses, as an answer (`thread`) or a new one, and keeps a copy. The errors it
 *  throws with `say` are for the person. */
export async function sendMail(staff, { box, thread, to, cc, bcc, subject, body, files = [] }) {
  const b = await findMine(staff, box);
  if (!b) throw fail("You cannot use this address.");
  const lists = { to: readAddresses(to), cc: readAddresses(cc), bcc: readAddresses(bcc) },
    wrong = Object.values(lists).flatMap((l) => l.bad);
  if (wrong.length) throw fail(`This address does not look right: ${wrong[0]}`);
  const all = [...lists.to.list, ...lists.cc.list, ...lists.bcc.list];
  if (!lists.to.list.length) throw fail("Add who it is for.");
  if (all.length > 20) throw fail("An email can go to 20 people at most.");
  if (all.some(isTestEmail)) throw fail("That is a test address. It cannot receive email.");
  body = String(body || "")
    .trim()
    .slice(0, 50_000);
  if (!body && !files.length) throw fail("Write a message first.");
  const mailer = sender();
  if (!mailer) throw fail("Email can only be sent from the live website.");

  const before = thread ? await readThread(box, thread) : null;
  if (thread && !before) throw fail("That conversation is no longer there.");
  subject =
    String(subject || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300) || (before ? replySubject(before.subject) : "");
  if (!subject) throw fail("Add a subject.");

  const attached = [];
  for (const f of files.slice(0, MAX_ATTACHMENTS)) {
    const r = await readNote(requireSecret("SESSION_SECRET"), purpose, f);
    if (!r || r.who !== staff.uid) throw fail("An attachment has expired. Please attach it again.");
    const [meta] = await bucket()
      .file(r.path)
      .getMetadata()
      .catch(() => {
        throw fail(`${r.name} did not finish uploading. Please attach it again.`);
      });
    attached.push({ ...r, size: Number(meta.size) || 0 });
  }
  if (attached.reduce((n, f) => n + f.size, 0) > MAX_ATTACHED)
    throw fail(`The files in one email can be up to ${MAX_ATTACHED / 1048576} MB together.`);
  const bytes = [];
  for (const f of attached) bytes.push((await bucket().file(f.path).download())[0]);

  const last = before?.messages.at(-1),
    earlier = (before?.messages || []).flatMap((m) => [...(m.references || []), m.messageId]),
    name = b.own ? staff.name || "Zulhaco Group" : b.name,
    from = { email: b.address, name };
  const { text, html } = composeMail({
    body,
    sign: b.own
      ? [name, ...(staff.title ? [staff.title] : []), "Zulhaco Group", "https://zulhacogroup.com"]
      : [name, b.division === "group" ? "https://zulhacogroup.com" : `https://${b.division}.zulhacogroup.com`],
    quote: last && {
      when: fmtDate(last.atMs),
      who: nameOf(last.from),
      text: splitQuote(last.text).text.slice(0, 20_000),
    },
  });
  let sent;
  try {
    sent = await mailer.send({
      from,
      to: lists.to.list,
      ...(lists.cc.list.length ? { cc: lists.cc.list } : {}),
      ...(lists.bcc.list.length ? { bcc: lists.bcc.list } : {}),
      subject,
      text,
      html,
      ...(last?.messageId && !last.messageId.startsWith("none-")
        ? {
            headers: {
              "In-Reply-To": `<${last.messageId}>`,
              References: referencesFor(
                earlier.filter((x) => x && !x.startsWith("none-")),
                last.messageId
              ),
            },
          }
        : {}),
      ...(attached.length
        ? {
            attachments: attached.map((f, i) => ({
              filename: f.name,
              type: f.type,
              disposition: "attachment",
              content: new Uint8Array(bytes[i]),
            })),
          }
        : {}),
    });
  } catch (e) {
    console.error(`[mail] from ${b.label}: ${e.code || ""} ${e.message}`);
    throw fail(sendProblem(e.code));
  }

  // It has gone out: from here nothing may tell the person it failed, or they would send it twice.
  const now = Date.now(),
    messageId = cleanId(sent?.messageId) || `none-${crypto.randomUUID()}`,
    id = thread || hash(`${box}|${messageId}`),
    asPeople = (l) => l.map((email) => ({ name: "", email }));
  const keep = async () => {
    const batch = db().batch(),
      t = threads(box).doc(id);
    batch.set(refDoc(box, messageId), { thread: id, at: now });
    batch.set(t.collection("messages").doc(hash(messageId)), {
      way: "out",
      atMs: now,
      messageId,
      from,
      by: { uid: staff.uid, name: staff.name || staff.email || "" },
      to: asPeople(lists.to.list),
      cc: asPeople(lists.cc.list),
      bcc: asPeople(lists.bcc.list),
      subject,
      text: body,
      html: null,
      files: attached.map((f) => ({
        name: f.name,
        path: f.path,
        size: f.size,
        picture: /^image\/(png|jpeg|webp|gif)$/.test(f.type),
      })),
    });
    batch.set(
      t,
      {
        ...(before ? {} : { subject, who: { name: "", email: lists.to.list[0] } }),
        preview: previewOf(body) || "Sent a file",
        last: "out",
        lastMs: now,
        sentMs: now,
        unread: false,
        // An answer takes the conversation out of the bin, or the answer would be deleted with it.
        binMs: FieldValue.delete(),
        wasSentMs: FieldValue.delete(),
        ...(attached.length ? { files: true } : {}),
      },
      { merge: true }
    );
    await batch.commit();
  };
  let kept = true;
  await keep()
    .catch(keep)
    .catch((e) => {
      kept = false;
      console.error("mail sent but not kept", e.message);
    });
  if (!b.own || b.left)
    await audit(staff, "mail.send", { id, label: b.address }, { to: lists.to.list[0], more: all.length - 1 });
  return { id, kept };
}
