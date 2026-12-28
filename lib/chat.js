import "server-only";
import crypto from "node:crypto";
import { after } from "next/server";
import { bucket, db, FieldValue, snap } from "./firebase-admin";
import { bad, customerEmail, keyMatches, loadRequest, loadRequestByRef, siteUrl, trackUrl } from "./api";
import { getStaff } from "./session";
import { can } from "./rbac";
import { mayAct } from "./core/customer-access.js";
import { chatMessage, chatPreview, isPictureName, pictureType } from "./core/chat.js";
import { signNote, readNote } from "./core/ticket.js";
import { requireSecret } from "./core/secrets.js";
import { ALLOWED_EXT, MAX_FILE_BYTES, MAX_FILES } from "./constants";
import { safeName, esc } from "./format";
import { processFile, scannerOn } from "./scan";
import { sendEmail, wrap, button } from "./email";
import { notifyCapability, notifyUser } from "./notify";
import { pushToCustomer } from "./push";
import { getSettings } from "./settings";
import { audit } from "./audit";

// A job's chat: one conversation between the customer and Zulhaco, kept in requests/{id}/messages. Used by
// /api/chat (website, admin, app), the older message actions and the live rooms.

/** Slow follow-ups (email, phone notifications) run after the answer, so sending feels immediate. */
const later = (fn) => {
  const run = () => fn().catch((e) => console.error("chat follow-up", e.message));
  try {
    after(run);
  } catch {
    return run();
  }
};

/** Who is asking, for which job. Staff name the job by { id }, customers by { ref } and, from a tracking link, { k }.
 *  Returns { request, side, name, canSend, staff } or { error }. */
export async function chatAccess({ id, ref, k } = {}) {
  if (id) {
    let staff;
    try {
      staff = await getStaff();
    } catch (e) {
      return { error: bad(e.message, 503) };
    }
    if (!staff) return { error: bad("Not signed in", 401) };
    if (staff.mustEnroll) return { error: bad("Set up two-factor sign-in first (open Security).", 403) };
    const r = await loadRequest(String(id));
    if (!r) return { error: bad("Not found", 404) };
    const any = (...caps) => caps.some((c) => can(staff, c, r.division));
    if (!any("requests:view", "orders:view")) return { error: bad("You do not have permission for this action", 403) };
    // Production may chat with the client and leave notes on jobs they work on.
    return {
      request: r,
      side: "staff",
      name: staff.name || staff.email,
      canSend: any("requests:edit", "orders:edit"),
      staff,
    };
  }
  const r = ref ? await loadRequestByRef(String(ref)) : null;
  if (!r) return { error: bad("Not authorised", 403) };
  const ok = mayAct({ request: r, action: "message", keyOk: keyMatches(r, k), sessionEmail: await customerEmail() });
  if (!ok.ok) return { error: bad(ok.reason, 401) };
  return { request: r, side: "customer", name: r.contact?.name || "Customer", canSend: true };
}

/** The conversation, oldest first. Customers never get team notes. */
export async function loadChat(requestId, side) {
  const [ms, fs] = await Promise.all([
    db().collection("requests").doc(requestId).collection("messages").get(),
    db().collection("files").where("requestId", "==", requestId).get(),
  ]);
  return shapeChat(ms.docs.map(snap), fs.docs.map(snap), side);
}
export function shapeChat(messages, files, side) {
  const states = Object.fromEntries(files.map((f) => [f.id, f.status])),
    raw = new Set(side === "staff" ? files.filter((f) => f.unscanned).map((f) => f.id) : []);
  return messages
    .filter((m) => side === "staff" || m.visibility === "customer")
    .sort((a, b) => a.at - b.at)
    .map((m) => chatMessage(m, states))
    .map((m) => (raw.size ? { ...m, files: m.files.map((f) => (raw.has(f.id) ? { ...f, unscanned: true } : f)) } : m));
}

const purpose = "chat-file";
const whoIs = (a) => (a.side === "staff" ? a.staff.uid : "customer");
/** Step 1 of attaching a file: checks it and gives a one-off address to send the bytes to, and a receipt to put in the
 *  message. Pictures may bring a small copy (`small`: its size in bytes) that the chat shows, so opening a
 *  conversation does not download full-size artwork. */
export async function startChatUpload(a, { name, size, contentType, small }, origin) {
  name = String(name || "").slice(0, 200);
  const ext = name.split(".").pop().toLowerCase(),
    allowed = [...ALLOWED_EXT, "webp"];
  if (!name || !allowed.includes(ext)) return { error: `That file type is not accepted. Use ${allowed.join(", ")}.` };
  if (!(size > 0) || size > MAX_FILE_BYTES)
    return { error: `Files can be up to ${Math.round(MAX_FILE_BYTES / 1048576)} MB.` };
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(String(contentType || "")) ? contentType : "application/octet-stream";
  const path = `chat/${a.request.id}/${Date.now()}-${crypto.randomBytes(8).toString("hex")}-${safeName(name)}`;
  const wantsSmall = small > 0 && small <= 2 * 1024 * 1024 && isPictureName(name);
  const [url, smallUrl] = await Promise.all([
    bucket().file(path).uploadSession({ contentType: type, size, origin }),
    wantsSmall
      ? bucket().file(`${path}.small.jpg`).uploadSession({ contentType: "image/jpeg", size: small, origin })
      : null,
  ]);
  const receipt = await signNote(
    requireSecret("SESSION_SECRET"),
    purpose,
    { job: a.request.id, who: whoIs(a), path, name, type, small: wantsSmall },
    86400
  );
  return { url, smallUrl, receipt, contentType: type };
}

const side = (n) => (Number.isInteger(n) && n > 0 && n < 30000 ? n : null);
/** Turns receipts into file records. Customers' files are only opened once they are known to be safe: a real picture
 *  is (it is shown as a picture and can never run), anything else waits for the virus check. */
async function attach(a, list, visibility) {
  const out = [];
  for (const f of list) {
    const r = await readNote(requireSecret("SESSION_SECRET"), purpose, f?.receipt);
    if (!r || r.job !== a.request.id || r.who !== whoIs(a))
      throw new Error("An attachment has expired. Please attach it again.");
    const file = bucket().file(r.path);
    const [meta] = await file.getMetadata().catch(() => {
      throw new Error(`${r.name} did not finish uploading. Please attach it again.`);
    });
    if (Number(meta.size) > MAX_FILE_BYTES) throw new Error(`${r.name} is too large.`);
    const kind = isPictureName(r.name) ? pictureType(await file.head(16)) : null,
      small =
        !!kind &&
        r.small &&
        pictureType(
          await bucket()
            .file(`${r.path}.small.jpg`)
            .head(16)
            .catch(() => [])
        ),
      clean = a.side === "staff" || (!!kind && !scannerOn());
    // A fixed id per upload, so sending the same message again never makes a second record.
    const ref = db().collection("files").doc(crypto.createHash("sha256").update(r.path).digest("hex").slice(0, 24));
    await ref
      .create({
        requestId: a.request.id,
        ref: a.request.ref,
        path: r.path,
        name: r.name,
        status: clean ? "clean" : "pending",
        source: a.side,
        visibility,
        kind: "file",
        chat: true,
        type: kind || r.type,
        ...(small ? { small: `${r.path}.small.jpg` } : {}),
        uploadedBy: a.staff?.uid || null,
        ...(clean ? {} : { attempts: 0 }),
        createdAt: FieldValue.serverTimestamp(),
      })
      .catch((e) => {
        if (!/already exists/i.test(e.message || "")) throw e;
      });
    if (!clean) later(() => processFile(ref.id));
    out.push({
      id: ref.id,
      name: r.name,
      size: Number(meta.size) || 0,
      picture: !!kind,
      small: !!small,
      w: side(f.w),
      h: side(f.h),
    });
  }
  return out;
}

/** Sends a message with words, files or both. `internal` (staff only) leaves a team note the customer never sees.
 *  `sendId` makes a repeated send (a flaky connection) safe: the same id is stored once. */
export async function sendChat(a, { body, files = [], internal = false, sendId }) {
  body = String(body || "")
    .trim()
    .slice(0, 4000);
  files = (Array.isArray(files) ? files : []).slice(0, MAX_FILES);
  if (!body && !files.length) throw new Error("Write a message first.");
  internal = internal && a.side === "staff";
  const r = a.request,
    ref = db().collection("requests").doc(r.id),
    visibility = internal ? "internal" : "customer",
    id = /^[\w-]{16,64}$/.test(String(sendId || "")) ? `${a.side}-${sendId}` : null,
    msg = id ? ref.collection("messages").doc(id) : ref.collection("messages").doc();
  if (id && (await msg.get()).exists) return { id: msg.id };
  const attached = await attach(a, files, visibility);
  try {
    await msg.create({
      at: FieldValue.serverTimestamp(),
      from: a.side,
      authorName: a.name,
      uid: a.staff?.uid || null,
      body,
      visibility,
      ...(attached.length ? { files: attached } : {}),
    });
  } catch (e) {
    if (/already exists/i.test(e.message || "")) return { id: msg.id };
    throw e;
  }
  const said = chatPreview({ body, files: attached });
  later(() => (a.side === "staff" ? tellCustomer(a, ref, said, internal) : tellStaff(r, said)));
  return { id: msg.id };
}

async function tellCustomer(a, ref, said, internal) {
  const r = a.request;
  await audit(a.staff, internal ? "request.note" : "request.message", { id: r.id, ref: r.ref });
  if (internal) return;
  if (!r.firstResponseAt)
    await ref.update({ firstResponseAt: FieldValue.serverTimestamp(), firstResponseMs: Date.now() });
  await Promise.all([
    pushToCustomer(r.customerEmail, {
      title: `New message about ${r.ref}`,
      body: said,
      href: `/account/jobs/${encodeURIComponent(r.ref)}`,
      sound: "message",
    }),
    r.customerEmail &&
      sendEmail({
        to: r.customerEmail,
        event: "request.message",
        subject: `New message about ${r.ref}`,
        html: wrap(
          "New message from Zulhaco",
          `<p>${esc(said).replace(/\n/g, "<br>")}</p>${button(trackUrl(r), "View and reply")}`
        ),
      }),
  ]);
}

async function tellStaff(r, said) {
  const title = `Customer message on ${r.ref}`,
    href = `/admin/jobs/${r.id}`,
    note = { title, body: said, href, type: "request" };
  const [settings, os] = await Promise.all([
    getSettings(),
    db().collection("orders").where("requestId", "==", r.id).limit(1).get(),
  ]);
  // The production person on the job hears it too (proof changes are often sent as messages).
  const prod = os.empty ? null : os.docs[0].data().assignedTo;
  await Promise.all([
    r.assignedTo ? notifyUser(r.assignedTo, note) : notifyCapability("requests:edit", r.division, note),
    prod && prod !== r.assignedTo && notifyUser(prod, note),
    sendEmail({
      to: [
        ...new Set(
          [settings.divisionEmails?.[r.division], r.assignedEmail, ...(settings.notifyEmails || [])].filter(Boolean)
        ),
      ],
      event: "customer.action",
      subject: title,
      html: wrap(title, `<p>${esc(said)}</p>${button(`${siteUrl()}${href}`, "Open in admin")}`),
    }),
  ]);
}
