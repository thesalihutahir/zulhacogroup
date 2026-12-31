"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_FILES, MAX_FILE_BYTES, ALLOWED_EXT } from "@/lib/constants";
import { OTHER, requestSummary } from "@/lib/core/request-form.js";
import { post } from "@/lib/api-client";
import { mainUrl } from "@/lib/core/division-address.js";
import { getAttribution } from "@/lib/attribution";
import { shortDay } from "@/lib/core/jobs-list.js";
import { naira } from "@/lib/format";
import { play } from "@/lib/sound";
import PageHead from "@/components/shell/PageHead";
import { Screen } from "@/components/client/parts";
import { googleBack, googleSignIn, GoogleMark, sayAuth, sendSignInLink } from "@/components/AccountAuth";
import { Done, Lines } from "@/components/admin/jobs/parts";
import { SizeFields, sizeOf } from "@/components/admin/pricing/PriceCheck";
import { sizeText } from "@/lib/core/pricing.js";
import { Button, Icon, Spinner } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Item, Items } from "@/components/ui/rows";
import { Checkbox, Field, FileDropzone, DatePicker, Select, Textarea, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

const DRAFT = "zg_request",
  DRAFT_HOURS = 24; // a file's pass lasts as long
const card = "soft-fields space-y-3.5 rounded-card bg-card p-[18px] shadow-sm";
const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const isEmail = (v) => /^\S+@\S+\.\S+$/.test(v);

/** Sends one file straight to private storage and reports how far it is. */
function put(url, file, onPct) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? res() : rej(new Error("Upload failed")));
    x.onerror = () => rej(new Error("Upload failed"));
    x.send(file);
  });
}

/**
 * Two screens: what they need, then who to reply to. Nobody has to make an account first: a visitor leaves an email
 * address, and proves it is theirs with Google or the link we send before they can see the job.
 * What is typed is kept on this device for a day, so a closed page or a sign-in loses nothing.
 */
export default function RequestForm({ division: d, start, fresh, me: signedIn, home }) {
  const toast = useToast();
  const [me, setMe] = useState(signedIn);
  const [s, setS] = useState(() => {
    const hit = d.choices.find((c) => c.name.toLowerCase() === start.item.toLowerCase());
    return {
      item: hit ? hit.id : start.item ? OTHER : "",
      other: hit ? "" : start.item,
      qty: start.qty,
      size: start.size ? { w: String(start.size.w), h: String(start.size.h) } : { w: "", h: "" },
      extras: start.extras,
      due: "",
      notes: start.notes,
      name: signedIn?.name || "",
      phone: signedIn?.phone || "",
      email: "",
    };
  });
  const [files, setFiles] = useState([]),
    [step, setStep] = useState(1),
    [errs, setErrs] = useState({}),
    [guide, setGuide] = useState(null),
    [busy, setBusy] = useState(""),
    [done, setDone] = useState(null),
    [hp, setHp] = useState("");
  const opened = useRef(Date.now()),
    ready = useRef(false);
  const set = (k, v) => {
    setS((p) => ({ ...p, [k]: v }));
    setErrs((p) => ({ ...p, [k]: undefined }));
  };
  const go = (n) => {
    setErrs({});
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  const choice = d.choices.find((c) => c.id === s.item) || null;
  const itemName = s.item === OTHER ? s.other.trim() : choice?.name || "",
    size = choice?.size ? sizeOf(s.size) : undefined,
    qty = d.quantity ? Number(s.qty) || 0 : 0,
    // Only this item's own extras count: one kept from an earlier choice or an older price list does not.
    extras = (choice?.extras || []).map((x) => x.label).filter((x) => s.extras?.includes(x));

  // Bring back what was typed before, unless they came to order something in particular.
  useEffect(() => {
    try {
      const x = JSON.parse(localStorage.getItem(DRAFT) || "null");
      if (x && Date.now() - x.at < DRAFT_HOURS * 3600e3 && x.division === d.id) {
        const who = { name: x.s.name, phone: x.s.phone, email: x.s.email };
        setS((p) => {
          const n = fresh ? { ...p, ...who } : { ...p, ...x.s };
          return { ...n, name: n.name || p.name, phone: n.phone || p.phone };
        });
        if (!fresh) {
          setFiles(x.files || []);
          if (x.step === 2) setStep(2);
        }
      }
    } catch {}
    ready.current = true;
    // Back from Google's own page (used where a popup is blocked).
    googleBack()
      .then((u) => u && welcome(u))
      .catch((e) => toast.error(sayAuth(e)));
  }, []); // eslint-disable-line
  useEffect(() => {
    if (!ready.current || done) return;
    try {
      const kept = files
        .filter((f) => f.status === "done")
        .map(({ id, name, path, pass }) => ({ id, name, path, pass, status: "done" }));
      localStorage.setItem(DRAFT, JSON.stringify({ division: d.id, s, step, files: kept, at: Date.now() }));
    } catch {}
  }, [d.id, s, step, files, done]);

  // The guide price follows the item, its extras, the number and the date.
  const priced = choice?.priced && qty > 0 && (!choice.size || size),
    sized = sizeText(size);
  useEffect(() => {
    setGuide(null);
    if (!priced) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await post("/api/requests/price", { item: s.item, qty, size, extras, due: s.due }).catch(() => null);
      if (live && r?.total) setGuide(r.total);
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [priced, s.item, qty, sized, extras.join("|"), s.due]); // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    const e = {};
    if (!s.item) e.item = "Choose what you need.";
    else if (s.item === OTHER && s.other.trim().length < 2) e.other = "Tell us what it is.";
    if (d.quantity && qty < 1) e.qty = "How many?";
    if (files.some((f) => f.status === "sending")) e.files = "Wait for your file to finish.";
    setErrs(e);
    if (!Object.keys(e).length) go(2);
  }

  async function addFiles(list) {
    const room = MAX_FILES - files.length;
    if (list.length > room) toast.info(`You can add up to ${MAX_FILES} files.`);
    setErrs((p) => ({ ...p, files: undefined }));
    await Promise.all(
      list.slice(0, room).map(async (file) => {
        const id = Math.random().toString(36).slice(2),
          change = (x) => setFiles((p) => p.map((f) => (f.id === id ? { ...f, ...x } : f)));
        const wrong = !ALLOWED_EXT.includes(file.name.split(".").pop().toLowerCase())
          ? "We cannot take that type of file"
          : file.size > MAX_FILE_BYTES
            ? "Larger than 25 MB"
            : "";
        setFiles((p) => [...p, { id, name: file.name, status: wrong ? "failed" : "sending", pct: 0, msg: wrong }]);
        if (wrong) return;
        try {
          const r = await post("/api/requests/upload", { name: file.name, size: file.size });
          await put(r.url, file, (pct) => change({ pct }));
          change({ status: "done", path: r.path, pass: r.pass });
        } catch (e) {
          change({
            status: "failed",
            msg: e.message === "Upload failed" ? "It did not upload. Try again, or send without it" : e.message,
          });
        }
      })
    );
  }

  const welcome = (u) => {
    setMe({ email: u.email.toLowerCase(), name: u.displayName || "", phone: "" });
    setS((p) => ({ ...p, name: p.name || u.displayName || "" }));
    toast.success(`Signed in as ${u.email}`);
  };
  async function google() {
    setBusy("google");
    try {
      const u = await googleSignIn();
      if (u) welcome(u);
    } catch (e) {
      const m = sayAuth(e);
      if (m) toast.error(m);
    }
    setBusy("");
  }

  async function send() {
    const e = {};
    if (s.name.trim().length < 2) e.name = "Enter your name.";
    if (s.phone.replace(/\D/g, "").length < 7) e.phone = "Enter a phone or WhatsApp number.";
    if (!me && !isEmail(s.email.trim())) e.email = "Enter your email address.";
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy("send");
    try {
      const summary = requestSummary(itemName, qty);
      const r = await post("/api/requests", {
        division: d.id,
        serviceSlug: start.service?.title === itemName ? start.service.slug : null,
        serviceTitle: start.service?.title === itemName ? start.service.title : null,
        summary,
        priceItemId: choice?.priced ? choice.id : null,
        extras,
        size: size || null,
        answers: {
          [d.key]: itemName,
          ...(qty ? { quantity: String(qty) } : {}),
          ...(sized ? { size: sized } : {}),
          ...(s.notes.trim() ? { notes: s.notes.trim() } : {}),
        },
        deadline: s.due || null,
        contact: { name: s.name.trim(), phone: s.phone.trim(), email: me ? null : s.email.trim() },
        files: files.filter((f) => f.status === "done").map(({ path, name, pass }) => ({ path, name, pass })),
        consent: true,
        hp,
        openedAt: opened.current,
        attribution: getAttribution(),
      });
      // A visitor proves the address is theirs with a link; until then the job stays closed to them.
      const link = r.signedIn ? null : await sendSignInLink(r.email, `/account/jobs/${r.ref}`);
      try {
        localStorage.removeItem(DRAFT);
      } catch {}
      play("success");
      setDone({ ...r, summary, link });
      window.scrollTo({ top: 0 });
    } catch (x) {
      play("error");
      toast.error(x.message);
    }
    setBusy("");
  }

  const options = useMemo(
    () => [...d.choices.map((c) => ({ value: c.id, label: c.name })), { value: OTHER, label: "Something else" }],
    [d]
  );
  const world = d.id;

  if (done)
    return (
      <Screen world={world}>
        <PageHead back={home} close />
        <div className="pb-24 pt-10 sm:pb-0">
          <Done title="We have your request">We will send the price to {done.email} and your phone.</Done>
          <Items label="Your request" className="mt-7">
            <Item icon="file" title={done.summary} sub={`Request ${done.ref}`} />
          </Items>
          {!done.signedIn && (
            <p className="mx-auto mt-5 max-w-[40ch] text-center text-sm text-muted">
              {done.link
                ? "To follow it here, open the sign-in link we just sent to your email."
                : "To follow it here, sign in with the same email address."}
            </p>
          )}
          <StickyBar>
            {/* A full page load, so the account opens with its own menu. */}
            <Button
              size="lg"
              className="flex-1"
              onClick={() => window.location.assign(mainUrl(`/account/jobs/${done.ref}`))}
            >
              See my request
            </Button>
          </StickyBar>
        </div>
      </Screen>
    );

  if (step === 1)
    return (
      <Screen world={world}>
        <PageHead title="What do you need?" sub="Step 1 of 2" back={home} />
        <div className="space-y-3 pb-24 sm:pb-0">
          <section className="flex items-center justify-between gap-4 rounded-card bg-card px-[18px] py-3.5 shadow-sm">
            {me ? (
              <p className="flex min-w-0 items-center gap-2.5 text-[15px]">
                <Icon name="success" size={20} className="shrink-0 text-success-fg" />
                <span className="min-w-0 truncate">Signed in as {me.email}</span>
              </p>
            ) : (
              <>
                <p className="text-[15px] leading-snug">
                  <span className="font-medium">You don&rsquo;t need an account to ask.</span>
                  <span className="block text-[13px] text-muted">
                    Have one already? Sign in and we fill in your details.
                  </span>
                </p>
                <Button
                  href={mainUrl(`/account/login?next=${encodeURIComponent(`/request-quote?division=${d.id}`)}`)}
                  variant="outline"
                  className="shrink-0"
                >
                  Sign in
                </Button>
              </>
            )}
          </section>
          <section className={card}>
            <Field label="Item" error={errs.item}>
              {(p) => (
                <Select
                  {...p}
                  value={s.item}
                  onChange={(v) => set("item", v)}
                  options={options}
                  ariaLabel="Item"
                  placeholder="Choose what you need"
                />
              )}
            </Field>
            {s.item === OTHER && (
              <Field label="What is it?" error={errs.other}>
                {(p) => (
                  <TextInput {...p} value={s.other} maxLength={120} onChange={(e) => set("other", e.target.value)} />
                )}
              </Field>
            )}
            {choice?.size && <SizeFields value={s.size} onChange={(v) => set("size", v)} />}
            {choice?.extras && (
              <fieldset>
                <legend className="field-label">Extras</legend>
                <div className="grid justify-items-start">
                  {choice.extras.map((x) => (
                    <Checkbox
                      key={x.label}
                      className="min-h-[44px] items-center"
                      checked={extras.includes(x.label)}
                      onChange={(on) =>
                        set("extras", on ? [...extras, x.label] : extras.filter((label) => label !== x.label))
                      }
                      label={x.price ? `${x.label}, ${naira(x.price)} each` : x.label}
                    />
                  ))}
                </div>
              </fieldset>
            )}
            <div className={`grid gap-3.5 ${d.quantity ? "grid-cols-2" : ""}`}>
              {d.quantity && (
                <Field
                  label="How many?"
                  error={errs.qty}
                  hint={
                    choice?.minQty > 1 && qty < choice.minQty ? `The smallest order is ${choice.minQty}` : undefined
                  }
                >
                  {(p) => (
                    <TextInput
                      {...p}
                      inputMode="numeric"
                      autoComplete="off"
                      value={s.qty}
                      onChange={(e) => set("qty", e.target.value.replace(/\D/g, "").slice(0, 7))}
                    />
                  )}
                </Field>
              )}
              <Field label="Needed by">
                {(p) => (
                  <DatePicker
                    {...p}
                    value={s.due}
                    onChange={(v) => set("due", v)}
                    min={today()}
                    placeholder="Any day"
                    ariaLabel="Needed by"
                    show={shortDay}
                  />
                )}
              </Field>
            </div>
            <Field label="Tell us more">
              {(p) => (
                <Textarea
                  {...p}
                  rows={3}
                  maxLength={1900}
                  value={s.notes}
                  placeholder={world === "prints" ? "Size, paper, colours, wording" : "What should we know?"}
                  onChange={(e) => set("notes", e.target.value)}
                />
              )}
            </Field>
            {files.length < MAX_FILES && (
              <FileDropzone
                slim
                onFiles={addFiles}
                accept={ALLOWED_EXT.map((x) => `.${x}`).join(",")}
                label="Add your design or a sample"
                hint="Photo, PDF or design file, up to 25 MB"
              />
            )}
            {files.length > 0 && (
              <ul aria-label="Your files" className="divide-y divide-line">
                {files.map((f) => (
                  <li key={f.id} className="flex min-h-[52px] items-center gap-3">
                    {f.status === "sending" ? (
                      <Spinner size={18} />
                    ) : (
                      <Icon
                        name={f.status === "failed" ? "error" : "file"}
                        size={20}
                        className={f.status === "failed" ? "text-danger-fg" : "text-primary"}
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{f.name}</span>
                      {f.status !== "done" && (
                        <span
                          className={`block text-[13px] ${f.status === "failed" ? "text-danger-fg" : "text-muted"}`}
                        >
                          {f.status === "failed" ? f.msg : `${f.pct}%`}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-tint"
                    >
                      <Icon name="close" size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {errs.files && (
              <p role="alert" className="text-sm text-danger-fg">
                {errs.files}
              </p>
            )}
          </section>
          {guide && (
            <section className="rounded-card bg-card p-[18px] shadow-sm" aria-live="polite">
              <Lines rows={[["Guide price", naira(guide), true]]} />
              <p className="mt-2 text-sm text-muted">We confirm the price before you pay.</p>
            </section>
          )}
          <StickyBar>
            <Button size="lg" className="flex-1" onClick={next}>
              Next
            </Button>
          </StickyBar>
        </div>
      </Screen>
    );

  const sent = files.filter((f) => f.status === "done");
  return (
    <Screen world={world}>
      <PageHead title="Who should we reply to?" sub="Step 2 of 2" back={() => go(1)} />
      <form
        noValidate
        className="space-y-3 pb-24 sm:pb-0"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) send();
        }}
      >
        {!me && (
          <>
            <Button
              type="button"
              variant="outline"
              size="lg"
              block
              className="!bg-card"
              loading={busy === "google"}
              disabled={!!busy}
              onClick={google}
            >
              {busy !== "google" && <GoogleMark />}
              Continue with Google
            </Button>
            <p className="py-1 text-center text-sm text-muted">or fill this in</p>
          </>
        )}
        <section className={card}>
          <Field label="Your name" error={errs.name}>
            {(p) => (
              <TextInput
                {...p}
                name="name"
                autoComplete="name"
                maxLength={120}
                value={s.name}
                onChange={(e) => set("name", e.target.value)}
              />
            )}
          </Field>
          <Field label="Phone or WhatsApp" error={errs.phone}>
            {(p) => (
              <TextInput
                {...p}
                name="tel"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={30}
                value={s.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
            )}
          </Field>
          <Field
            label="Email"
            error={errs.email}
            hint={
              me
                ? "You are signed in with this address."
                : "We send your price and a sign-in link here. No password to make."
            }
          >
            {(p) => (
              <TextInput
                {...p}
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                maxLength={160}
                readOnly={!!me}
                value={me ? me.email : s.email}
                onChange={(e) => set("email", e.target.value)}
              />
            )}
          </Field>
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
            value={hp}
            onChange={(e) => setHp(e.target.value)}
          />
        </section>
        <section className="rounded-card bg-card p-[18px] shadow-sm">
          <Lines
            rows={[
              ["Item", qty ? `${itemName}, ${qty.toLocaleString("en-NG")}` : itemName],
              sized ? ["Size", sized] : null,
              extras.length ? ["Extras", extras.join(", ")] : null,
              s.due ? ["Needed by", shortDay(s.due)] : null,
              sent.length ? [sent.length > 1 ? "Files" : "File", sent.length > 1 ? sent.length : sent[0].name] : null,
              guide ? ["Guide price", naira(guide)] : null,
            ].filter(Boolean)}
          />
        </section>
        <p className="px-4 text-center text-[13px] text-muted">
          By sending this you agree to our{" "}
          <a href={mainUrl("/privacy")} target="_blank" rel="noopener" className="font-medium text-link underline">
            privacy policy
          </a>
          .
        </p>
        <StickyBar>
          <Button type="submit" size="lg" className="flex-1" loading={busy === "send"} disabled={!!busy}>
            Send request
          </Button>
        </StickyBar>
      </form>
    </Screen>
  );
}
