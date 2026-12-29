import "server-only";
import crypto from "node:crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { bucket, db, FieldValue, snap } from "./firebase-admin";
import { audit } from "./audit";
import { contactFor } from "./email";
import { notifyUser } from "./notify";
import { getRolesMap, protectedUid } from "./roles-store";
import { fmtDate, fmtWhen, safeName } from "./format";
import { isTestEmail } from "./testdata";
import { requireSecret } from "./core/secrets.js";
import { signNote, readNote } from "./core/ticket.js";
import { normalizeStaff, roleLabel } from "./core/roles.js";
import { LOOK, personalHtml } from "./core/email-design.js";
import { bodyText, cleanBody, fromText, picturesIn } from "./core/mail-body.js";
import {
  cleanId,
  composeText,
  mailHead,
  plainSubject,
  previewOf,
  readAddresses,
  referencesFor,
  replySubject,
  safeHtml,
  sendProblem,
  splitQuote,
} from "./core/mailboxes.js";
import {
  fail,
  findMine,
  hash,
  isCompany,
  keepHtml,
  myBoxes,
  nameOf,
  noteWords,
  okId,
  readPage,
  readThread,
  refDoc,
  threads,
  timerDoc,
  wakeMail,
} from "./mail";

// Writing email: files, drafts, how it looks, sending now or later, and ready answers. A draft is mailDrafts/{id} and
// belongs to one person; `sendMs` on it means it is waiting to go out. mailTimers/{id} is what the job that runs every
// five minutes looks at (runMailTimers): emails to send and hidden conversations to bring back.

export const MAX_ATTACHED = 15 * 1024 * 1024; // in one email; mail servers refuse much more
export const MAX_ATTACHMENTS = 10;
const MB = MAX_ATTACHED / 1048576;
/** Never sent by email: mail servers refuse them, and a phone or computer could run them. */
const RUNS = /\.(exe|bat|cmd|com|scr|js|jse|vbs|vbe|msi|jar|apk|ps1|hta|lnk|dll|iso|html?|svg)$/i;
const SHOWN = /^image\/(png|jpeg|webp|gif)$/;
const purpose = "mail-file";
const keyOf = (path) => hash(path).slice(0, 20);
const outPath = (name) => `mail/out/${Date.now()}-${crypto.randomBytes(8).toString("hex")}-${safeName(name)}`;

/** Attaching a file, step 1: a one-off address to send the bytes to, and a receipt to send with the email. `key` names
 *  the file from then on; a picture inside the words is <img src="cid:key">. */
export async function startMailUpload(staff, { name, size, contentType }, origin) {
  name = String(name || "").slice(0, 200);
  if (!name || RUNS.test(name)) return { error: "That kind of file cannot be sent by email." };
  if (!(size > 0) || size > MAX_ATTACHED) return { error: `The files in one email can be up to ${MB} MB together.` };
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(String(contentType || "")) ? contentType : "application/octet-stream",
    path = outPath(name);
  const [url, receipt] = await Promise.all([
    bucket().file(path).uploadSession({ contentType: type, size, origin }),
    signNote(requireSecret("SESSION_SECRET"), purpose, { who: staff.uid, path, name, type }, 86400),
  ]);
  return { url, receipt, contentType: type, key: keyOf(path) };
}
/** The files of an email being written: receipts of new ones, and { key } for those its draft has already. */
async function filesOf(staff, list, had = []) {
  const out = had.filter((f) => f.hidden); // the pictures inside a forwarded email
  for (const f of (Array.isArray(list) ? list : []).slice(0, MAX_ATTACHMENTS + 10)) {
    const old = had.find((x) => x.key === f?.key);
    if (old) {
      if (!old.hidden) out.push(old);
      continue;
    }
    const r = await readNote(requireSecret("SESSION_SECRET"), purpose, typeof f === "string" ? f : f?.receipt);
    if (!r || r.who !== staff.uid) throw fail("An attachment has expired. Please attach it again.");
    const [meta] = await bucket()
      .file(r.path)
      .getMetadata()
      .catch(() => {
        throw fail(`${r.name} did not finish uploading. Please attach it again.`);
      });
    out.push({ key: keyOf(r.path), name: r.name, path: r.path, type: r.type, size: Number(meta.size) || 0 });
  }
  return out;
}

// ---------- how it looks ----------

/** The name and position under an email: the person's own, or for a shared address its name with who wrote. */
function signerOf(staff, b) {
  const map = staff.map,
    roles = [...new Set((staff.assignments || []).map((a) => roleLabel(a.roleId, map)))],
    position = String(staff.title || "").trim() || roles.join(", ").replace(/, ([^,]*)$/, " and $1"),
    divisions = [...new Set((staff.assignments || []).flatMap((a) => a.divisions || []))],
    own = b.own && !b.left,
    name = staff.name || "Zulhaco Group";
  const division = own
      ? divisions.length === 1 && LOOK[divisions[0]]
        ? divisions[0]
        : "group"
      : b.division || "group",
    c = contactFor(division);
  return {
    division,
    contact: c,
    from: own ? name : b.left ? c.name : b.name,
    person: {
      name: own ? name : b.left ? c.name : b.name,
      role: own ? [position, c.name].filter(Boolean).join(", ") : [name, position].filter(Boolean).join(", "),
      email: b.address,
      phone: c.phones[0],
    },
  };
}
/** The addresses someone can write from, with the card that goes under each. */
export const sendersFor = async (staff) =>
  (await myBoxes(staff)).map((b) => {
    const s = signerOf(staff, b);
    return {
      id: b.id,
      address: b.address,
      company: isCompany(b),
      division: s.division,
      card: { name: s.person.name, role: s.person.role, email: b.address },
    };
  });
/** The person a draft belongs to, as a request of theirs would load them. */
async function staffOf(uid) {
  const [d, map] = await Promise.all([db().collection("staff").doc(uid).get(), getRolesMap()]);
  return d.exists && d.data().active !== false ? { ...normalizeStaff(uid, d.data(), protectedUid()), map } : null;
}
/** The email a draft forwards, as it goes under the words: { rows, html, text }. */
async function forwardedOf(staff, fwd) {
  if (!fwd || !(await findMine(staff, fwd.box))) return null;
  const d = await threads(fwd.box).doc(fwd.thread).collection("messages").doc(fwd.msg).get();
  if (!d.exists) return null;
  const m = d.data(),
    list = (l) => (l || []).map((p) => (p.name ? `${p.name} <${p.email}>` : p.email)).join(", "),
    raw = m.html || (m.page && (await readPage(m.page)));
  const rows = [
    ["From", list([m.from])],
    ["Date", fmtDate(m.atMs)],
    ["Subject", m.subject || ""],
    ["To", list(m.to)],
    ...(m.cc?.length ? [["Copy to", list(m.cc)]] : []),
  ];
  const html = raw
    ? safeHtml(raw, (cid) => (fwd.cids?.[cid] ? `cid:${fwd.cids[cid]}` : ""))
        .replace(/<title\b[\s\S]*?<\/title\s*>/gi, "")
        .replace(/<!doctype[^>]*>|<\/?(html|head|body)\b[^>]*>/gi, "")
    : fromText(m.text).replace(/<p>/g, '<p style="margin:0">');
  return { rows, html, text: m.text || "" };
}
/** Everything about an email before it is sent: { subject, text, html, from, before, words }. */
async function compose(staff, b, e) {
  const before = e.thread ? await readThread(b.id, e.thread) : null;
  if (e.thread && !before) throw fail("That conversation is no longer there.");
  const s = signerOf(staff, b),
    last = before?.messages.at(-1),
    forwarded = await forwardedOf(staff, e.fwd),
    words = bodyText(e.html),
    c = s.contact;
  const quote = last && {
    when: fmtDate(last.atMs),
    who: nameOf(last.from),
    text: splitQuote(last.text).text.slice(0, 20_000),
  };
  return {
    before,
    last,
    words,
    from: { email: b.address, name: s.from },
    subject: e.subject || (before ? replySubject(before.subject) : ""),
    text: composeText({
      words,
      sign: [s.person.name, s.person.role, s.person.email, s.person.phone, c.address, `https://${c.web}`],
      quote,
      forwarded,
    }),
    html: personalHtml({ division: s.division, body: e.html, person: s.person, reply: !!before, quote, forwarded }, c),
  };
}
const oneLine = (s) =>
  String(s || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
/** What came from the page, cleaned. `body`: plain writing, from app versions before there was formatting. */
const wordsOf = (e) => cleanBody(e.html === undefined ? fromText(String(e.body || "").slice(0, 50_000)) : e.html);

// ---------- sending ----------

const sender = () => {
  try {
    return getCloudflareContext().env?.EMAIL || null;
  } catch {
    return globalThis.__testMailer || null;
  }
};
/** Can it go out? Throws what is missing, for the person; otherwise the addresses. */
function checked(e, before) {
  const lists = { to: readAddresses(e.to), cc: readAddresses(e.cc), bcc: readAddresses(e.bcc) },
    wrong = Object.values(lists).flatMap((l) => l.bad),
    all = Object.values(lists).flatMap((l) => l.list);
  if (wrong.length) throw fail(`This address does not look right: ${wrong[0]}`);
  if (!lists.to.list.length) throw fail("Add who it is for.");
  if (all.length > 20) throw fail("An email can go to 20 people at most.");
  if (all.some(isTestEmail)) throw fail("That is a test address. It cannot receive email.");
  if (!bodyText(e.html) && !e.files.length && !e.fwd) throw fail("Write a message first.");
  if (!e.subject && !before) throw fail("Add a subject.");
  if (e.files.reduce((n, f) => n + f.size, 0) > MAX_ATTACHED)
    throw fail(`The files in one email can be up to ${MB} MB together.`);
  return { to: lists.to.list, cc: lists.cc.list, bcc: lists.bcc.list, all };
}

/** Sends an email from one of our addresses, as an answer (`thread`) or a new one, and keeps a copy. The errors it
 *  throws with `say` are for the person. */
export async function sendMail(staff, input) {
  const b = await findMine(staff, input.box);
  if (!b) throw fail("You cannot use this address.");
  return deliver(staff, b, {
    ...input,
    html: wordsOf(input),
    subject: oneLine(input.subject),
    files: await filesOf(staff, input.files),
    fwd: null,
  });
}
async function deliver(staff, b, e) {
  const box = b.id,
    who = checked(e, e.thread);
  const mailer = sender();
  if (!mailer) throw fail("Email can only be sent from the live website.");
  const { before, last, words, from, subject, text, html } = await compose(staff, b, e);
  const inside = new Set(picturesIn(e.html)),
    files = e.files.filter((f) => !f.inside || f.hidden || inside.has(f.key)), // a picture taken out of the words again
    bytes = [];
  for (const f of files) bytes.push((await bucket().file(f.path).download())[0]);
  const within = (f) => f.hidden || inside.has(f.key);
  const earlier = (before?.messages || []).flatMap((m) => [...(m.references || []), m.messageId]);
  let sent;
  try {
    sent = await mailer.send({
      from,
      to: who.to,
      ...(who.cc.length ? { cc: who.cc } : {}),
      ...(who.bcc.length ? { bcc: who.bcc } : {}),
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
      ...(files.length
        ? {
            attachments: files.map((f, i) => ({
              filename: f.name,
              type: f.type,
              ...(within(f) ? { disposition: "inline", contentId: f.key } : { disposition: "attachment" }),
              content: new Uint8Array(bytes[i]),
            })),
          }
        : {}),
    });
  } catch (err) {
    console.error(`[mail] from ${b.label}: ${err.code || ""} ${err.message}`);
    throw fail(sendProblem(err.code));
  }

  // It has gone out: from here nothing may tell the person it failed, or they would send it twice.
  const now = Date.now(),
    messageId = cleanId(sent?.messageId) || `none-${crypto.randomUUID()}`,
    msg = hash(messageId),
    id = e.thread || hash(`${box}|${messageId}`),
    // "Amina Bello <amina@x.com>": the name is for our own lists.
    names = new Map(
      [e.to, e.cc, e.bcc]
        .flatMap((l) => String(l || "").split(","))
        .map((x) => /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(x))
        .filter(Boolean)
        .map(([, name, email]) => [email.toLowerCase(), name.slice(0, 120)])
    ),
    asPeople = (l) => l.map((email) => ({ name: names.get(email) || "", email })),
    writer = staff.name || staff.email || "",
    attached = files.filter((f) => !within(f));
  const keep = async () => {
    const batch = db().batch(),
      t = threads(box).doc(id),
      { html: design, page } = await keepHtml(html, `mail/${box}/${msg}/page`);
    batch.set(refDoc(box, messageId), { thread: id, at: now });
    batch.set(t.collection("messages").doc(msg), {
      way: "out",
      atMs: now,
      messageId,
      from,
      by: { uid: staff.uid, name: writer },
      to: asPeople(who.to),
      cc: asPeople(who.cc),
      bcc: asPeople(who.bcc),
      subject,
      text: words,
      html: design,
      ...(page ? { page } : {}),
      quoted: !!before,
      files: files.map((f) => ({
        name: f.name,
        path: f.path,
        size: f.size,
        picture: SHOWN.test(f.type),
        ...(within(f) ? { cid: f.key, inside: true } : {}),
      })),
    });
    batch.set(
      t,
      {
        ...(before ? {} : { subject, who: asPeople(who.to)[0] }),
        preview: previewOf(words) || "Sent a file",
        last: "out",
        lastMs: now,
        sentMs: now,
        unread: false,
        // An answer takes the conversation out of the bin, or the answer would be deleted with it.
        binMs: FieldValue.delete(),
        spamMs: FieldValue.delete(),
        wasSentMs: FieldValue.delete(),
        ...(attached.length ? { files: true } : {}),
        // In a shared address, whoever answers first goes on answering.
        ...(isCompany(b)
          ? {
              open: FieldValue.delete(),
              answeredBy: writer,
              ...(before?.helperUid ? {} : { helperUid: staff.uid, helperName: writer }),
            }
          : {}),
      },
      { merge: true }
    );
    noteWords(batch, box, id, now, {
      first: !before,
      about: [...who.all, ...names.values(), subject, ...attached.map((f) => f.name)],
      body: words,
    });
    await batch.commit();
  };
  let kept = true;
  await keep()
    .catch(keep)
    .catch((err) => {
      kept = false;
      console.error("mail sent but not kept", err.message);
    });
  if (isCompany(b))
    await audit(staff, "mail.send", { id, label: b.address }, { to: who.to[0], more: who.all.length - 1 }).catch(
      () => {}
    );
  return { id, box, kept };
}

// ---------- drafts ----------

const drafts = () => db().collection("mailDrafts");
const draftUrl = (id, f) => `/api/admin/mail/file?${new URLSearchParams({ draft: id, key: f.key, view: "1" })}`;
async function myDraft(staff, id) {
  const d = okId(id) && (await drafts().doc(id).get());
  return d?.exists && d.data().uid === staff.uid ? snap(d) : null;
}
/** A draft as the writing page opens it. */
const opened = (d) => ({
  id: d.id,
  box: d.box,
  thread: d.thread || null,
  to: d.to,
  cc: d.cc,
  bcc: d.bcc,
  subject: d.subject,
  html: d.html,
  files: d.files
    .filter((f) => !f.hidden)
    .map((f) => ({
      key: f.key,
      name: f.name,
      size: f.size,
      inside: !!f.inside,
      view: SHOWN.test(f.type) ? draftUrl(d.id, f) : null,
    })),
  forwards: d.fwd ? { from: d.fwd.from, subject: d.fwd.subject, at: d.fwd.when } : null,
  sendMs: d.sendMs || null,
  sendWhen: d.sendMs ? fmtDate(d.sendMs) : null,
  problem: d.problem || null,
  when: fmtWhen(d.atMs),
});
export async function loadDraft(staff, id) {
  const d = await myDraft(staff, id);
  return d && opened(d);
}
/** The answer the person had begun in a conversation. */
export async function draftOn(staff, thread) {
  const d = (await drafts().where("thread", "==", thread).limit(20).get()).docs
    .map(snap)
    .find((x) => x.uid === staff.uid && !x.sendMs);
  return d ? opened(d) : null;
}
const BUSY = "This email is going out now. Look under Sent.";
/** Keeps what is being written. Body: { draft?, box, thread?, to, cc, bcc, subject, html, files: [{ key, receipt? }] }. */
export async function saveDraft(staff, e) {
  const b = await findMine(staff, e.box);
  if (!b) throw fail("You cannot use this address.");
  const old = e.draft ? await myDraft(staff, e.draft) : null;
  if (e.draft && !old) throw fail("This draft was sent or deleted. Look under Sent.");
  if (old?.sending || old?.sendMs) throw fail(BUSY);
  if (!old && (await drafts().where("uid", "==", staff.uid).limit(201).get()).size > 200)
    throw fail("You have 200 drafts. Delete some first.");
  const inside = new Set(picturesIn(e.html)),
    line = (v) => String(v || "").slice(0, 4000);
  const d = {
    uid: staff.uid,
    box: b.id,
    thread: old ? old.thread : okId(e.thread) ? e.thread : null,
    to: line(e.to),
    cc: line(e.cc),
    bcc: line(e.bcc),
    subject: oneLine(e.subject),
    html: wordsOf(e),
    files: (await filesOf(staff, e.files, old?.files)).map((f) => (f.hidden ? f : { ...f, inside: inside.has(f.key) })),
    fwd: old?.fwd || null,
    atMs: Date.now(),
  };
  const ref = drafts().doc(old?.id);
  await db().runTransaction(async (tx) => {
    // The five-minute job, or another open page, may have sent it in the meantime.
    if (old) {
      const now = await tx.get(ref);
      if (!now.exists || now.data().sendMs || now.data().sending) throw fail(BUSY);
    }
    tx.set(ref, d);
  });
  return opened({ ...d, id: ref.id });
}
export async function dropDraft(staff, id) {
  const d = await myDraft(staff, id);
  if (!d || d.sending) return false;
  const batch = db().batch();
  batch.delete(drafts().doc(id));
  batch.delete(timerDoc(`send-${id}`));
  await batch.commit();
  for (const f of d.files)
    await bucket()
      .file(f.path)
      .delete({ ignoreNotFound: true })
      .catch(() => {});
  return true;
}
/** Drafts, or with `later` the emails waiting to go out, as lib/mail.js's lists. */
export async function draftList(staff, { scope = "all", box = "all", later = false } = {}) {
  const boxes = (await myBoxes(staff)).filter(
    (b) => (scope === "all" || (scope === "company") === isCompany(b)) && (box === "all" || b.id === box)
  );
  const all = (await drafts().where("uid", "==", staff.uid).limit(250).get()).docs.map(snap);
  const soon = Date.now() + 60_000; // about to go out: it can still be stopped, but is in neither list
  return all
    .filter((d) => boxes.some((b) => b.id === d.box) && (later ? d.sendMs > soon : !d.sendMs))
    .sort((a, b) => (later ? a.sendMs - b.sendMs : b.atMs - a.atMs))
    .map((d) => ({
      id: d.id,
      box: d.box,
      boxLabel: boxes.find((b) => b.id === d.box).label,
      draft: true,
      who: d.to || "No address yet",
      email: readAddresses(d.to).list[0] || "",
      subject: d.subject || "(no subject)",
      preview: d.problem || previewOf(bodyText(d.html)) || "Nothing written yet",
      problem: !!d.problem,
      files: d.files.some((f) => !f.inside && !f.hidden),
      at: later ? d.sendMs : d.atMs,
      when: later ? fmtDate(d.sendMs) : fmtWhen(d.atMs),
      href: `/admin/mail/new?draft=${d.id}`,
    }));
}
export async function draftCounts(staff, scope) {
  const [a, b] = await Promise.all([draftList(staff, { scope }), draftList(staff, { scope, later: true })]);
  return { drafts: a.length, later: b.length };
}

/** A draft that forwards one message, with its files. */
export async function startForward(staff, { box, id, msg }) {
  const b = await findMine(staff, box),
    d = b && okId(id) && okId(msg) && (await threads(box).doc(id).collection("messages").doc(msg).get());
  if (!d?.exists) throw fail("That email is no longer there.");
  const m = d.data(),
    cids = {},
    files = [];
  if ((m.files || []).reduce((n, f) => n + (f.size || 0), 0) > MAX_ATTACHED)
    throw fail(`Its files are more than ${MB} MB, so it cannot be forwarded. Download them and send them another way.`);
  for (const f of m.files || []) {
    const path = outPath(f.name),
      file = bucket().file(path);
    await bucket().file(f.path).copy(file);
    const [meta] = await file.getMetadata(),
      key = keyOf(path);
    if (f.cid) cids[f.cid] = key;
    files.push({
      key,
      name: f.name,
      path,
      type: meta.contentType || "application/octet-stream",
      size: f.size,
      ...(f.inside ? { hidden: true, inside: true } : {}),
    });
  }
  const ref = drafts().doc();
  await ref.set({
    uid: staff.uid,
    box,
    thread: null,
    to: "",
    cc: "",
    bcc: "",
    subject: `Fwd: ${plainSubject(m.subject) || "(no subject)"}`,
    html: "",
    files,
    fwd: { box, thread: id, msg, cids, from: nameOf(m.from), subject: m.subject || "", when: fmtDate(m.atMs) },
    atMs: Date.now(),
  });
  return { draft: ref.id };
}

/** How a draft looks when it arrives: a page for a sealed frame. */
export async function previewDraft(staff, id) {
  const d = await myDraft(staff, id),
    b = d && (await findMine(staff, d.box));
  if (!b) throw fail("This draft is no longer there.");
  const { html, subject, from } = await compose(staff, b, d);
  const safe = safeHtml(html, (key) => {
    const f = d.files.find((x) => x.key === key);
    return f ? draftUrl(id, f) : "";
  });
  return { subject, from: `${from.name} <${from.email}>`, html: safe, head: mailHead() };
}

// ---------- sending later, and stopping it ----------

const UNDO = 10_000,
  STUCK = 10 * 60_000;
/** Sends a draft at `at` (a time), or in ten seconds, so that it can still be stopped. Checks everything now. */
export async function queueDraft(staff, id, at) {
  const d = await myDraft(staff, id),
    b = d && (await findMine(staff, d.box)),
    now = Date.now();
  if (!b) throw fail("This draft is no longer there.");
  if (d.sending || d.sendMs) throw fail(BUSY);
  at = at ? Number(at) : now + UNDO;
  if (!(at > now) || at > now + 366 * 864e5) throw fail("Choose a time from now on.");
  if (!sender()) throw fail("Email can only be sent from the live website.");
  checked(d, d.thread);
  const batch = db().batch();
  batch.update(drafts().doc(id), { sendMs: at, problem: null });
  batch.set(timerDoc(`send-${id}`), { kind: "send", atMs: at, draft: id });
  await batch.commit();
  return { draft: id, sendMs: at, when: fmtDate(at) };
}
/** Stops an email that was going to be sent: it is a draft again. */
export async function stopDraft(staff, id) {
  if (!okId(id)) throw fail(BUSY);
  await db().runTransaction(async (tx) => {
    const d = await tx.get(drafts().doc(id));
    if (!d.exists || d.data().uid !== staff.uid || d.data().sending) throw fail("Too late: it has been sent.");
    tx.update(drafts().doc(id), { sendMs: FieldValue.delete() });
    tx.delete(timerDoc(`send-${id}`));
  });
}
/** Sends a waiting draft. Only one of the page and the five-minute job gets to do it. null: it was sent already. */
export async function sendDraft(id, staff = null) {
  const now = Date.now(),
    ref = drafts().doc(id),
    timer = timerDoc(`send-${id}`);
  const d = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref),
      v = s.exists ? s.data() : null;
    if (!v || !v.sendMs || v.sending || (staff && v.uid !== staff.uid) || v.sendMs > now + UNDO) return null;
    tx.update(ref, { sending: now });
    return { ...v, id };
  });
  if (!d) return null;
  let sent;
  try {
    const who = staff || (await staffOf(d.uid)),
      b = who && (await findMine(who, d.box));
    if (!b) throw fail("You can no longer use this address.");
    sent = await deliver(who, b, d);
  } catch (e) {
    const why = e.say ? e.message : "The email could not be sent. Please try again.";
    if (!e.say) console.error("mail draft", e.message);
    await notSent(d, why, !staff);
    throw fail(why);
  }
  const batch = db().batch();
  batch.delete(ref);
  batch.delete(timer);
  await batch.commit().catch((e) => console.error("mail draft left behind", e.message));
  return sent;
}
async function notSent(d, problem, say) {
  const batch = db().batch();
  batch.update(drafts().doc(d.id), { problem, sendMs: FieldValue.delete(), sending: FieldValue.delete() });
  batch.delete(timerDoc(`send-${d.id}`));
  await batch.commit();
  if (say)
    await notifyUser(d.uid, {
      title: "An email was not sent",
      body: `${d.subject || "Your answer"}, to ${d.to}: ${problem}`,
      href: `/admin/mail/new?draft=${d.id}`,
      type: "mail",
    });
}
/** Every five minutes: sends what is due and brings back what was hidden until now. */
export async function runMailTimers(now = Date.now()) {
  const due = (await db().collection("mailTimers").orderBy("atMs", "asc").limit(50).get()).docs
    .map(snap)
    .filter((t) => t.atMs <= now);
  let sent = 0,
    back = 0;
  for (const t of due)
    try {
      if (t.kind === "snooze") {
        await wakeMail(t);
        await timerDoc(t.id).delete();
        back++;
        continue;
      }
      const d = await drafts().doc(t.draft).get(),
        v = d.exists ? snap(d) : null;
      if (!v?.sendMs) await timerDoc(t.id).delete();
      else if (v.sending) {
        // It stopped half way, so nobody can say whether it left. Sending it again could send it twice.
        if (v.sending < now - STUCK)
          await notSent(v, "We are not sure this was sent. Look under Sent before you send it again.", true);
      } else if (await sendDraft(t.draft)) sent++;
    } catch (e) {
      console.error("mail timer", t.id, e.message);
    }
  return { sent, back };
}

/** A file of a draft: { path, name, picture }, or null. */
export async function draftFile(staff, { draft, key }) {
  const f = (await myDraft(staff, draft))?.files.find((x) => x.key === key);
  return f ? { path: f.path, name: f.name, picture: SHOWN.test(f.type) } : null;
}

// ---------- ready answers ----------

const answers = () => db().collection("mailReplies");
/** Short answers kept for everyone who uses Company Inbox. */
export const readyAnswers = async () =>
  (await answers().limit(200).get()).docs
    .map(snap)
    .map((a) => ({ id: a.id, title: a.title, html: a.html, text: bodyText(a.html) }))
    .sort((a, b) => a.title.localeCompare(b.title));
export async function saveAnswer(staff, { id, title, html, body }) {
  title = oneLine(title).slice(0, 80);
  html = wordsOf({ html, body }).replace(/<img [^>]*>/g, "");
  if (!title || !bodyText(html)) throw fail("Add a name and the words.");
  const ref = answers().doc(okId(id) ? id : undefined);
  await ref.set({ title, html, uid: staff.uid, atMs: Date.now() });
  return { id: ref.id };
}
export const dropAnswer = (id) => okId(id) && answers().doc(id).delete();
