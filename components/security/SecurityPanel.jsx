"use client";
import { useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { groupSecret } from "@/lib/core/totp.js";
import { Badge, Button, Icon } from "@/components/ui/core";
import { Field, TextInput } from "@/components/ui/forms";
import { useToast, useDialogs } from "@/components/ui/feedback";
import { useAct } from "@/components/admin/useAct";
import { ChangePassword } from "@/components/AccountAuth";

const Card = ({ title, children }) => (
  <section className="space-y-4 rounded-card bg-card p-[18px] shadow-sm sm:p-6">
    <h3 className="!text-base !font-semibold">{title}</h3>
    {children}
  </section>
);

/** Password, second sign-in step and devices. `email`: shows the password part (left out while the second step is forced). */
export default function SecurityPanel({ enabled, recoveryLeft, enrolledOn, policy, forced, email }) {
  const router = useRouter(),
    toast = useToast(),
    dialogs = useDialogs(),
    { busy, run } = useAct();
  const [setup, setSetup] = useState(null),
    [code, setCode] = useState(""),
    [codes, setCodes] = useState(null),
    [off, setOff] = useState(""),
    [manage, setManage] = useState(false);
  const start = () =>
    run(async () => {
      const r = await post("/api/admin/security", { action: "totp.start" });
      setSetup(r);
      return { message: "Add it to your authenticator app, then enter the 6-digit code." };
    });
  const confirm = () =>
    run(async () => {
      const r = await post("/api/admin/security", { action: "totp.confirm", code });
      setCodes(r.recoveryCodes);
      setSetup(null);
      setCode("");
      return { message: "Two-factor sign-in is on." };
    });
  const copy = (t, m) => {
    navigator.clipboard?.writeText(t);
    toast.success(m);
  };
  const download = () => {
    const blob = new Blob(
        [`Zulhaco Group recovery codes\nEach code works once. Keep them somewhere safe.\n\n${codes.join("\n")}\n`],
        { type: "text/plain" }
      ),
      a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "zulhaco-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="max-w-3xl space-y-3">
      {forced && (
        <p className="rounded-2xl bg-warning-bg p-4 text-warning-fg">
          Your role requires two-factor sign-in. Set it up now to continue.
        </p>
      )}
      {email && (
        <Card title="Password">
          <ChangePassword email={email} staff />
        </Card>
      )}
      <Card title="Second step">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={enabled ? "success" : "warning"} dot>
            {enabled ? "On" : "Off"}
          </Badge>
          {enabled && (
            <span className="text-sm text-muted">
              Since {enrolledOn} · {recoveryLeft} recovery code{recoveryLeft === 1 ? "" : "s"} left
            </span>
          )}
        </div>
        <p className="text-muted">
          After your password, you enter a 6-digit code from an authenticator app (such as Google Authenticator,
          Microsoft Authenticator or Authy). This protects the account even if the password is stolen.
        </p>
        {!enabled && !setup && !codes && (
          <Button icon="shield" loading={busy} onClick={start}>
            Set up two-factor sign-in
          </Button>
        )}
        {setup && (
          <div className="space-y-4 rounded-2xl bg-panel/60 p-4">
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>
                On your phone, tap <strong className="font-normal">Open authenticator app</strong>, or add a new account
                in your app and choose “Enter a setup key”.
              </li>
              <li>
                Setup key:{" "}
                <button
                  type="button"
                  onClick={() => copy(setup.secret, "Setup key copied.")}
                  className="rounded-lg bg-card px-2 py-1 font-mono tracking-wider ring-1 ring-line"
                  aria-label="Copy setup key"
                >
                  {groupSecret(setup.secret)}
                </button>
              </li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <a
              href={setup.uri}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line px-4 no-underline hover:bg-panel"
            >
              <Icon name="phone" size={18} />
              Open authenticator app
            </a>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Field label="6-digit code">
                  {(p) => (
                    <TextInput
                      {...p}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={7}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
                    />
                  )}
                </Field>
              </div>
              <Button loading={busy} disabled={code.replace(/\s/g, "").length !== 6} onClick={confirm}>
                Turn on
              </Button>
            </div>
          </div>
        )}
        {codes && (
          <div className="space-y-3 rounded-2xl bg-success-bg p-4 text-success-fg">
            <p>
              <strong className="font-normal">Save your recovery codes now.</strong> They are shown only once. Each
              works one time if you lose your phone.
            </p>
            <ul className="grid grid-cols-2 gap-2 font-mono text-lg">
              {codes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => copy(codes.join("\n"), "Recovery codes copied.")}>
                Copy
              </Button>
              <Button size="sm" variant="outline" icon="download" onClick={download}>
                Download
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setCodes(null);
                  router.refresh();
                }}
              >
                I have saved them
              </Button>
            </div>
          </div>
        )}
        {enabled && !codes && !manage && (
          <Button size="sm" variant="soft" onClick={() => setManage(true)}>
            {policy ? "New recovery codes" : "Change or turn off"}
          </Button>
        )}
        {enabled && !codes && manage && (
          <div className="space-y-3 border-t border-line pt-4">
            <Field
              label="To turn it off or make new recovery codes, enter a current code"
              hint={policy ? "Your role requires two-factor, so it cannot be turned off." : undefined}
            >
              {(p) => (
                <TextInput
                  {...p}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={off}
                  onChange={(e) => setOff(e.target.value.replace(/[^\d ]/g, ""))}
                />
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={busy || off.replace(/\s/g, "").length !== 6}
                onClick={async () => {
                  const r = await run(
                    () => post("/api/admin/security", { action: "recovery.regenerate", code: off }),
                    "New recovery codes created."
                  );
                  if (r?.recoveryCodes) {
                    setCodes(r.recoveryCodes);
                    setOff("");
                    setManage(false);
                  }
                }}
              >
                New recovery codes
              </Button>
              {!policy && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy || off.replace(/\s/g, "").length !== 6}
                  onClick={async () => {
                    if (
                      await run(
                        () => post("/api/admin/security", { action: "totp.disable", code: off }),
                        "Two-factor sign-in is off."
                      )
                    ) {
                      setOff("");
                      setManage(false);
                      router.refresh();
                    }
                  }}
                >
                  Turn off
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setManage(false);
                  setOff("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>
      <Card title="Devices">
        <p className="text-muted">
          Lost a laptop or phone, or signed in on a shared computer? Sign out everywhere. You will need to sign in again
          on this device too.
        </p>
        <Button
          variant="outline"
          icon="logout"
          loading={busy}
          onClick={async () => {
            if (
              await dialogs.confirm({
                title: "Sign out of every device?",
                message: "All your active sessions end now.",
                confirmLabel: "Sign out everywhere",
              })
            ) {
              await post("/api/admin/security", { action: "sessions.revoke" });
              window.location.assign("/admin/login");
            }
          }}
        >
          Sign out everywhere
        </Button>
      </Card>
    </div>
  );
}
