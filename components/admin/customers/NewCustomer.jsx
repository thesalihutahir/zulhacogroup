"use client";
import { useState } from "react";
import Link from "@/components/ui/Link";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { phoneKey } from "@/lib/core/customers.js";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, TextInput } from "@/components/ui/forms";

export default function NewCustomer() {
  const router = useRouter();
  const [c, setC] = useState({ name: "", phone: "", email: "" }),
    [twin, setTwin] = useState(undefined), // undefined: not checked · null: nobody · the customer who has the number
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const set = (k, v) => {
    setC((p) => ({ ...p, [k]: v }));
    setError("");
    if (k === "phone") setTwin(undefined);
  };
  const check = async () => {
    const key = phoneKey(c.phone);
    if (!key) return;
    const r = await fetch(`/api/admin/customers/find?q=${key}`).catch(() => null);
    if (r?.ok) setTwin((await r.json()).results.find((x) => phoneKey(x.phone) === key) || null);
  };
  const save = async (next) => {
    setBusy(next);
    setError("");
    try {
      const r = await post("/api/admin/customers", c);
      play("success", { voice: "admin" });
      router.replace(
        next === "job"
          ? `/admin/jobs/new?customer=${encodeURIComponent(r.id)}`
          : `/admin/customers/${encodeURIComponent(r.id)}`
      );
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
      setBusy("");
    }
  };
  const ready = c.name.trim().length > 1 && phoneKey(c.phone) && !twin;
  return (
    <div className="max-w-2xl pb-20 sm:pb-0">
      <div className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm">
        <Field label="Name or business">
          {(p) => <TextInput {...p} autoComplete="off" value={c.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <Field
          label="Phone"
          hint={twin === null ? <span className="font-semibold text-success-fg">No one else has this number</span> : ""}
        >
          {(p) => (
            <TextInput
              {...p}
              type="tel"
              autoComplete="off"
              value={c.phone}
              onChange={(e) => set("phone", e.target.value)}
              onBlur={check}
            />
          )}
        </Field>
        {twin && (
          <p role="alert" className="!mt-2 text-sm text-danger-fg">
            {twin.name} already has this number.{" "}
            <Link href={`/admin/customers/${encodeURIComponent(twin.id)}`} className="font-semibold underline">
              Open {twin.name}
            </Link>
          </p>
        )}
        <Field label="Email, if they have one">
          {(p) => (
            <TextInput
              {...p}
              type="email"
              autoComplete="off"
              placeholder="Not needed"
              value={c.email}
              onChange={(e) => set("email", e.target.value)}
            />
          )}
        </Field>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      <StickyBar>
        <Button
          variant="outline"
          className="flex-1 !px-3"
          loading={busy === "save"}
          disabled={!ready || !!busy}
          onClick={() => save("save")}
        >
          Save
        </Button>
        <Button
          className="flex-1 !px-3"
          loading={busy === "job"}
          disabled={!ready || !!busy}
          onClick={() => save("job")}
        >
          Save and start a job
        </Button>
      </StickyBar>
    </div>
  );
}
