"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import { Button } from "@/components/ui/core";
import { Field, TextInput } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

export default function MfaChallenge() {
  const router = useRouter(),
    toast = useToast();
  const [code, setCode] = useState(""),
    [rec, setRec] = useState(false),
    [busy, setBusy] = useState(false);
  async function go(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      const r = await post("/api/session/mfa", rec ? { recovery: code } : { code });
      if (r.usedRecovery) toast.info(`Recovery code used. ${r.left} left. Make new ones in Security.`);
      router.replace("/admin");
      router.refresh();
    } catch (x) {
      toast.error(x.message);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={go} className="w-full max-w-sm space-y-5 rounded-3xl bg-card p-6 shadow-md ring-1 ring-line sm:p-8">
      <div>
        <h1 className="mb-1 !text-3xl">Enter your code</h1>
        <p className="text-sm text-muted">
          {rec
            ? "Enter one of your recovery codes."
            : "Open your authenticator app and enter the 6-digit code for Zulhaco Group."}
        </p>
      </div>
      <Field label={rec ? "Recovery code" : "6-digit code"}>
        {(p) => (
          <TextInput
            {...p}
            autoFocus
            inputMode={rec ? "text" : "numeric"}
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(rec ? e.target.value : e.target.value.replace(/[^\d ]/g, ""))}
          />
        )}
      </Field>
      <Button loading={busy} onClick={go} className="w-full">
        Continue
      </Button>
      <button
        type="button"
        className="text-sm text-link underline"
        onClick={() => {
          setRec(!rec);
          setCode("");
        }}
      >
        {rec ? "Use my authenticator app" : "I can’t use my phone"}
      </button>
    </form>
  );
}
