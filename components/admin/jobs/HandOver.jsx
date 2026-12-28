"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { naira, fmtWhen } from "@/lib/format";
import { play } from "@/lib/sound";
import { isOurHost } from "@/lib/core/division-address.js";
import { NO_CODE_REASONS, readCode } from "@/lib/core/counter.js";
import { Button } from "@/components/ui/core";
import { Field, TextInput, Select } from "@/components/ui/forms";
import { StickyBar } from "@/components/ui/app";
import PageHead from "@/components/shell/PageHead";
import TakePayment from "./TakePayment";
import { Choice, Done, Hint, Lines } from "./parts";

const card = "soft-fields space-y-4 rounded-card bg-card p-5 shadow-sm";

/** Job labels and other codes on our own pages open their page; anything else is not ours. */
function ownPage(text) {
  try {
    const u = new URL(text, window.location.origin);
    return (u.origin === window.location.origin || isOurHost(u.hostname)) &&
      /^\/(v|admin|invoice|quote|account)\//.test(u.pathname)
      ? u.pathname + u.search
      : null;
  } catch {
    return null;
  }
}

/** Hand a finished job over: scan the code, type it, or check the phone number when there is no code. */
export default function HandOver({ ready, canPay, me, initial = {} }) {
  const router = useRouter();
  const [tab, setTab] = useState(initial.tab || (initial.code ? "type" : "scan")),
    [job, setJob] = useState(null),
    [how, setHow] = useState("scan"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [paying, setPaying] = useState(false),
    [done, setDone] = useState(null);

  const find = useCallback(async (text, by) => {
    setBusy(true);
    setError("");
    try {
      const r = await post("/api/admin/handover", { code: text });
      play("scan", { voice: "admin" });
      setHow(by);
      setJob(r.job);
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
    }
    setBusy(false);
  }, []);
  const first = useRef(initial.code);
  useEffect(() => {
    if (first.current) find(first.current, "code");
    first.current = null;
  }, [find]);
  const scanned = useCallback(
    (text) => {
      const c = readCode(text);
      if (c && ["o", "r"].includes(c.kind)) return find(text, "scan");
      const page = ownPage(text);
      if (page) router.push(page);
      else setError("That code is not one of ours.");
    },
    [find, router]
  );

  const close = async (body) => {
    setBusy(true);
    setError("");
    try {
      const r = await post(`/api/admin/orders/${job.orderId}`, { action: "close", ...body });
      play("success", { voice: "admin" });
      setDone({
        ...job,
        owed: r.owed,
        at: Date.now(),
        checked: body.how === "phone" ? "Phone number" : "Collection code",
      });
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
    }
    setBusy(false);
  };
  const reset = (t = tab) => {
    setTab(t);
    setJob(null);
    setDone(null);
    setError("");
  };

  if (done)
    return (
      <div className="space-y-3">
        <PageHead back="/admin/jobs" close />
        <Done icon="check" title="Handed over">
          {[done.name, done.what].filter(Boolean).join(", ")}
        </Done>
        <div className={`${card} !mt-7`}>
          <Lines
            rows={[
              ["Handed over by", `${String(me).split(" ")[0]}, ${fmtWhen(done.at)}`],
              ["Checked with", done.checked],
              ["Still owed", done.owed > 0 ? naira(done.owed) : "Nothing", done.owed > 0],
            ]}
          />
        </div>
        {done.owed > 0 && (
          <Hint className="px-1">The balance is now under {done.name}’s name and on the Owed to us list.</Hint>
        )}
        <StickyBar>
          <Button variant="outline" className="flex-1 !px-3" onClick={() => reset("scan")}>
            Next one
          </Button>
          <Button className="flex-1 !px-3" href="/admin/jobs">
            Back to jobs
          </Button>
        </StickyBar>
      </div>
    );

  const first1 = job?.name.split(" ")[0];
  return (
    <div className="space-y-3">
      <PageHead title="Hand over" />
      <Choice
        card
        label="How will you check?"
        value={tab}
        onChange={reset}
        options={[
          { value: "scan", label: "Scan" },
          { value: "type", label: "Type code" },
          { value: "none", label: "No code" },
        ]}
      />
      {tab === "scan" && !job && <Camera onCode={scanned} onType={() => reset("type")} busy={busy} />}
      {tab === "type" && !job && <TypeCode busy={busy} onSubmit={(t) => find(t, "code")} start={initial.code} />}
      {tab === "none" && (
        <NoCode
          ready={ready}
          start={initial.job}
          job={job}
          setJob={(j) => {
            setJob(j);
            setError("");
          }}
          busy={busy}
          onClose={(b) => close({ how: "phone", ...b })}
          onPay={canPay ? () => setPaying(true) : null}
        />
      )}
      {error && (
        <p role="alert" className="rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      {job && tab !== "none" && (
        <>
          <div className={card}>
            <div>
              <p className="text-lg font-semibold">{job.name}</p>
              <p className="text-muted">{job.what ? `${job.what}. ` : ""}Code matches.</p>
            </div>
            <Owes job={job} />
          </div>
          {job.state === "ready" ? (
            <>
              {job.owed > 0 && (
                <p className="px-1 text-sm text-muted">
                  If {first1} collects without paying, the {naira(job.owed)} stays on {first1}’s balance.
                </p>
              )}
              <StickyBar>
                <Button
                  className="flex-1 !px-3"
                  variant={job.owed > 0 && canPay ? "outline" : "primary"}
                  loading={busy}
                  onClick={() => close({ how, code: job.code, receipt: job.receipt })}
                >
                  Hand over
                </Button>
                {job.owed > 0 && canPay && (
                  <Button className="flex-1 !px-3" disabled={busy} onClick={() => setPaying(true)}>
                    Take {naira(job.owed)}
                  </Button>
                )}
              </StickyBar>
            </>
          ) : (
            <>
              <Hint className="px-1">
                {job.state === "done"
                  ? "This job was already handed over."
                  : "This job is not marked Ready yet, so it cannot be handed over."}
              </Hint>
              <Button block variant="outline" className="!bg-card" href={`/admin/jobs/${job.id}`}>
                Open the job
              </Button>
            </>
          )}
        </>
      )}
      {job && (
        <TakePayment
          job={job}
          open={paying}
          onClose={async () => {
            setPaying(false);
            if (tab !== "none")
              await find(job.receipt ? `/v/r/${job.receipt}/${job.code}` : `/v/o/${job.ref}/${job.code}`, how);
            else {
              setJob(null);
              router.refresh();
            }
          }}
        />
      )}
    </div>
  );
}

const Owes = ({ job }) => (
  <Lines
    rows={[
      ["Total", naira(job.total)],
      ["Paid", naira(job.paid)],
      ["Still owed", job.owed > 0 ? naira(job.owed) : "Nothing", true],
    ]}
  />
);

function TypeCode({ onSubmit, busy, start = "" }) {
  const [code, setCode] = useState(start || "");
  const ok = !!readCode(code);
  return (
    <form
      className={card}
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSubmit(code);
      }}
    >
      <Field label="Collection code" hint="The 8 letters and numbers on the receipt or in the customer’s account.">
        {(p) => (
          <TextInput
            {...p}
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="K7M4 PX2R"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="!min-h-[60px] !text-2xl font-bold tracking-[0.08em]"
          />
        )}
      </Field>
      <Button type="submit" block loading={busy} disabled={!ok}>
        Find the job
      </Button>
    </form>
  );
}

function NoCode({ ready, start, job, setJob, onClose, onPay, busy }) {
  const [phone, setPhone] = useState(""),
    [reason, setReason] = useState("");
  const init = useRef(start);
  useEffect(() => {
    const j = init.current && ready.find((x) => x.id === init.current);
    if (j) setJob(j);
    init.current = null;
  }, [ready, setJob]);
  if (!ready.length)
    return (
      <div className={card}>
        <p className="font-medium">No job is ready to collect.</p>
        <p className="!mt-1 text-muted">A job shows here once production marks it Ready.</p>
      </div>
    );
  const digits = phone.replace(/\D/g, ""),
    ends = job && digits.length >= 10 && digits.endsWith(job.phoneEnd);
  return (
    <>
      <div className={card}>
        <Field label="Customer or job">
          {(p) => (
            <Select
              {...p}
              value={job?.id || ""}
              onChange={(id) => {
                setJob(ready.find((x) => x.id === id));
                setPhone("");
              }}
              ariaLabel="Customer or job"
              placeholder="Choose the job"
              searchable
              options={ready.map((x) => ({
                value: x.id,
                label: [x.name, x.what].filter(Boolean).join(", "),
                hint: x.ref,
              }))}
            />
          )}
        </Field>
        {job && !job.phoneEnd && (
          <p className="text-warning-fg">
            There is no phone number on this job, so it needs its code. Open the job to see the receipt.
          </p>
        )}
        {job?.phoneEnd && (
          <>
            <Field
              label="Number they gave"
              hint={`Ask for the full number. It must end in ${job.phoneEnd}.`}
              error={
                digits.length >= 10 && !ends
                  ? `That does not match. The number on the job ends in ${job.phoneEnd}.`
                  : ""
              }
            >
              {(p) => (
                <TextInput
                  {...p}
                  type="tel"
                  autoComplete="off"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              )}
            </Field>
            <Field label="Why is there no code?">
              {(p) => (
                <Select
                  {...p}
                  value={reason}
                  onChange={setReason}
                  ariaLabel="Why is there no code?"
                  placeholder="Choose a reason"
                  options={NO_CODE_REASONS.map((x) => ({ value: x, label: x }))}
                />
              )}
            </Field>
            <Owes job={job} />
          </>
        )}
      </div>
      {job?.phoneEnd && (
        <>
          <Hint icon="shield" className="px-1">
            Your name, the time and the reason are saved with this job.
          </Hint>
          <div className="flex gap-3">
            <Button
              className={`flex-1 !px-3 ${job.owed > 0 && onPay ? "!bg-card" : ""}`}
              variant={job.owed > 0 && onPay ? "outline" : "primary"}
              loading={busy}
              disabled={!ends || !reason}
              onClick={() => onClose({ phone, reason })}
            >
              Hand over
            </Button>
            {job.owed > 0 && onPay && (
              <Button className="flex-1 !px-3" disabled={busy} onClick={onPay}>
                Take {naira(job.owed)}
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** The camera, reading QR codes where the browser can. */
function Camera({ onCode, onType, busy }) {
  const video = useRef(null);
  const [state, setState] = useState("idle"); // idle | on | none | denied
  useEffect(() => {
    if (!("BarcodeDetector" in window)) setState("none");
  }, []);
  useEffect(() => {
    if (state !== "on") return;
    let stream,
      timer,
      stopped = false,
      last = "";
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (stopped) return;
          const text = (await detector.detect(video.current).catch(() => []))[0]?.rawValue;
          // The same code stays in view for a while: it is looked up once.
          if (text && text !== last) {
            last = text;
            onCode(text);
          }
          timer = setTimeout(tick, 300);
        };
        tick();
      } catch {
        setState("denied");
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [state, onCode]);
  return (
    <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-card bg-deep p-6 text-center text-on-band">
      {state === "on" ? (
        <>
          <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline />
          <span aria-hidden="true" className="relative h-44 w-44 rounded-[28px] ring-4 ring-white" />
          <p className="absolute inset-x-0 bottom-4 text-sm text-white">
            {busy ? "Checking the code" : "Point at the code on the receipt"}
          </p>
        </>
      ) : (
        <div className="max-w-xs space-y-4">
          <p className="text-white/85">
            {state === "idle"
              ? "Scan the code on the receipt or on the customer’s phone."
              : state === "none"
                ? "This browser cannot scan codes. Type the code instead, or use the phone app."
                : "The camera is blocked. Allow it in the browser’s settings, or type the code."}
          </p>
          {state === "idle" ? (
            <Button icon="qr" onClick={() => setState("on")}>
              Open the camera
            </Button>
          ) : (
            <Button onClick={onType}>Type the code</Button>
          )}
        </div>
      )}
    </div>
  );
}
