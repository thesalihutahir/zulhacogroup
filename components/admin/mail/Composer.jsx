"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api-client";
import { put } from "@/lib/chat-upload";
import { useRouter } from "@/lib/navigation";
import { readAddresses } from "@/lib/core/mailboxes.js";
import { Button, Icon, IconButton } from "@/components/ui/core";
import { Field, Select, Textarea, TextInput } from "@/components/ui/forms";
import { useDialogs, useToast } from "@/components/ui/feedback";

const MOST = 15 * 1048576,
  MANY = 10;
export const sizeOf = (n) =>
  n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`;

/** Writing an email: a new one, or an answer in a conversation (`thread`). What is typed is kept on this device until it
 *  is sent. */
export default function Composer({
  boxes,
  box: startBox,
  thread,
  to: startTo = "",
  cc: startCc = "",
  onClose,
  onSent,
}) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs();
  const [box, setBox] = useState(boxes.some((b) => b.id === startBox) ? startBox : boxes[0].id),
    [to, setTo] = useState(startTo),
    [cc, setCc] = useState(startCc),
    [bcc, setBcc] = useState(""),
    [copies, setCopies] = useState(!!startCc),
    [subject, setSubject] = useState(""),
    [body, setBody] = useState(""),
    [files, setFiles] = useState([]),
    [busy, setBusy] = useState(false),
    pick = useRef(null),
    slot = `zg-mail-draft:${thread || "new"}`;
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(slot) || "null");
      if (!d) return;
      setBody(d.body || "");
      if (!thread) {
        setSubject(d.subject || "");
        if (!startTo) setTo(d.to || "");
        if (boxes.some((b) => b.id === d.box)) setBox(d.box);
        setCc(d.cc || "");
        setBcc(d.bcc || "");
        if (d.cc || d.bcc) setCopies(true);
      }
    } catch {}
    // Once, on opening: a page refresh must not put back what has changed since.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const keep = (d) => {
    try {
      if (d) sessionStorage.setItem(slot, JSON.stringify(d));
      else sessionStorage.removeItem(slot);
    } catch {}
  };
  const typed = (change) => keep({ box, body, subject, to, cc, bcc, ...change });

  const update = (key, change) => setFiles((l) => l.map((f) => (f.key === key ? { ...f, ...change } : f)));
  const add = (list) => {
    let total = files.reduce((n, f) => n + f.size, 0);
    const fresh = [];
    for (const file of list) {
      if (files.length + fresh.length >= MANY) {
        toast.info(`Up to ${MANY} files in one email.`);
        break;
      }
      if (total + file.size > MOST) {
        toast.error(`${file.name} does not fit. The files in one email can be up to 15 MB together.`);
        continue;
      }
      total += file.size;
      fresh.push({ key: `${Date.now()}-${Math.random()}`, name: file.name || "file", size: file.size, file, done: 0 });
    }
    setFiles([...files, ...fresh]);
    fresh.forEach(async (f) => {
      try {
        const s = await post("/api/admin/mail/upload", { name: f.name, size: f.size, contentType: f.file.type });
        await put(s.url, f.file, s.contentType, (done) => update(f.key, { done }));
        update(f.key, { receipt: s.receipt, done: 1 });
      } catch (e) {
        toast.error(`${f.name}: ${e.message}`);
        setFiles((l) => l.filter((x) => x.key !== f.key));
      }
    });
  };
  const waiting = files.some((f) => !f.receipt);
  const send = async () => {
    const wrong = [to, cc, bcc].flatMap((x) => readAddresses(x).bad)[0];
    if (wrong) return toast.error(`This address does not look right: ${wrong}`);
    if (!readAddresses(to).list.length) return toast.error("Add who it is for.");
    if (!thread && !subject.trim()) return toast.error("Add a subject.");
    if (!body.trim() && !files.length) return toast.error("Write a message first.");
    setBusy(true);
    try {
      const r = await post("/api/admin/mail", {
        action: "send",
        box,
        thread,
        to,
        cc,
        bcc,
        subject,
        body,
        files: files.map((f) => f.receipt),
      });
      keep(null);
      toast.success(r.kept === false ? "Sent, but we could not keep a copy here." : "Sent.");
      if (onSent) onSent();
      else router.push(`/admin/mail/${box}/${r.id}`);
    } catch (e) {
      toast.error(
        e.noAnswer ? "The connection dropped. Look under Sent before trying again: it may have gone out." : e.message
      );
      setBusy(false);
    }
  };
  const drop = async () => {
    if (
      (body.trim() || files.length) &&
      !(await dialogs.confirm({
        title: "Discard this email?",
        message: "What you wrote will be lost.",
        confirmLabel: "Discard",
        danger: true,
      }))
    )
      return;
    keep(null);
    if (onClose) onClose();
    else router.push("/admin/mail");
  };
  return (
    <form
      className="space-y-4 rounded-card bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !waiting) send();
      }}
    >
      {boxes.length > 1 && (
        <Field label="From">
          {(a) => (
            <Select
              {...a}
              value={box}
              onChange={(v) => {
                setBox(v);
                typed({ box: v });
              }}
              options={boxes.map((b) => ({ value: b.id, label: b.address }))}
            />
          )}
        </Field>
      )}
      <Field label="To" hint={thread ? undefined : "For more than one person, put a comma between the addresses."}>
        {(a) => (
          <TextInput
            {...a}
            type="text"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              typed({ to: e.target.value });
            }}
          />
        )}
      </Field>
      {copies ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Copy to">
            {(a) => (
              <TextInput
                {...a}
                inputMode="email"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                value={cc}
                onChange={(e) => {
                  setCc(e.target.value);
                  typed({ cc: e.target.value });
                }}
              />
            )}
          </Field>
          <Field label="Hidden copy to">
            {(a) => (
              <TextInput
                {...a}
                inputMode="email"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                value={bcc}
                onChange={(e) => {
                  setBcc(e.target.value);
                  typed({ bcc: e.target.value });
                }}
              />
            )}
          </Field>
        </div>
      ) : (
        <Button size="sm" variant="soft" onClick={() => setCopies(true)}>
          Add copies
        </Button>
      )}
      {!thread && (
        <Field label="Subject">
          {(a) => (
            <TextInput
              {...a}
              maxLength={300}
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                typed({ subject: e.target.value });
              }}
            />
          )}
        </Field>
      )}
      <Field label="Message" hint="Our name and web address are added underneath.">
        {(a) => (
          <Textarea
            {...a}
            rows={thread ? 7 : 11}
            maxLength={50000}
            value={body}
            autoFocus={!!thread}
            onChange={(e) => {
              setBody(e.target.value);
              typed({ body: e.target.value });
            }}
          />
        )}
      </Field>
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((f) => (
            <li key={f.key} className="flex items-center gap-3 rounded-row bg-tint py-1.5 pl-4 pr-1.5 text-sm">
              <Icon name="file" size={18} className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
              <span className="shrink-0 text-muted">{f.receipt ? sizeOf(f.size) : `${Math.round(f.done * 100)}%`}</span>
              <IconButton
                icon="close"
                label={`Remove ${f.name}`}
                onClick={() => setFiles((l) => l.filter((x) => x.key !== f.key))}
              />
            </li>
          ))}
        </ul>
      )}
      <input
        ref={pick}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          add([...e.target.files]);
          e.target.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" icon="send" loading={busy} disabled={busy || waiting}>
          {waiting ? "Adding files…" : "Send"}
        </Button>
        <Button variant="soft" icon="clip" disabled={busy} onClick={() => pick.current?.click()}>
          Attach
        </Button>
        <Button variant="ghost" disabled={busy} onClick={drop}>
          Discard
        </Button>
      </div>
    </form>
  );
}
