"use client";
import { useEffect, useState } from "react";
import { Button, Badge, Icon } from "@/components/ui/core";
import { TextInput } from "@/components/ui/forms";
import { post } from "@/lib/api-client";
import { useAct } from "./useAct";

const DIVS = { "*": "All", prints: "Prints", multimedia: "Multimedia", apparel: "Apparel", aid: "Aid" };

/** Super Admin only: add test logins and fake records, clear them, and the one-way go-live clear-out. */
export default function TestDataPanel({ status = {} }) {
  const { busy, run } = useAct();
  const [confirm, setConfirm] = useState("");
  const [mode, setMode] = useState(null); // "clear" | "golive"
  // Counting takes a few seconds, so the page opens first. Counted again after records are added or cleared.
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (status.locked) return;
    let here = true;
    setPreview(null);
    fetch("/api/admin/testdata", { cache: "no-store" })
      .then((r) => r.json())
      .then((r) => r.preview || Promise.reject())
      .catch(() => ({ blocked: "The records could not be counted, so nothing can be cleared. Open this page again." }))
      .then((p) => here && setPreview(p));
    return () => {
      here = false;
    };
  }, [status.locked, status.seededAt, status.clearedAt]);
  const logins = status.logins || [];

  if (status.locked)
    return (
      <Shell>
        <p className="flex items-center gap-2">
          <Icon name="lock" size={18} className="text-muted" />
          The site is live. Test data was cleared and is switched off for good.
        </p>
      </Shell>
    );

  const word = mode === "golive" ? "GO LIVE" : "CLEAR";
  return (
    <Shell>
      {!status.seededAt ? (
        <div className="space-y-3">
          <p className="text-muted">
            Adds a sign-in for each company position and two test clients, then fake requests, quotes, orders, invoices
            and payments. No email is sent and no money moves. Takes about a minute.
          </p>
          <Button
            icon="plus"
            loading={busy && !mode}
            disabled={busy}
            onClick={() => run(() => post("/api/admin/testdata", { action: "seed" }), "Test logins and data added.")}
          >
            Add test logins and data
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p>
            Password for every test sign-in:{" "}
            <code className="whitespace-nowrap rounded bg-tint px-1.5 py-0.5 font-mono">{status.password}</code>
          </p>
          <p className="text-sm text-muted">Staff sign in at /admin/login, clients at /account/login.</p>
          <ul className="divide-y divide-line rounded-row border border-line">
            {logins.map((l) => (
              <li key={l.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <span className="min-w-0 flex-1 basis-52">
                  <span className="block font-medium">{l.role}</span>
                  <span className="block break-all text-sm text-muted">{l.email}</span>
                </span>
                {l.divisions?.length > 0 && (
                  <Badge className="max-w-full !whitespace-normal">
                    {l.divisions.map((d) => DIVS[d] || d).join(", ")}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
          {status.problems?.length > 0 && (
            <details className="rounded-row bg-warning-bg p-3 text-sm text-warning-fg">
              <summary>{status.problems.length} test records could not be made</summary>
              <ul className="mt-2 list-disc pl-5">
                {status.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <div className="mt-6 border-t border-line pt-5">
        <h3 className="!text-base !font-semibold">Clear</h3>
        <p className="mt-1 text-sm text-muted">
          {!preview
            ? "Counting the records that would go… "
            : preview.blocked
              ? ""
              : `Now: ${preview.records || 0} records and ${preview.accounts || 0} sign-in accounts would go (every client and every test login). `}
          Your account, other staff you added yourself, settings, roles and website content stay.
          {preview?.real > 0 &&
            ` ${preview.real} records of real payments and transfers stay too, with their customers and the whole job each belongs to.`}
        </p>
        {preview?.blocked && (
          <p className="mt-2 rounded-row bg-warning-bg p-3 text-sm text-warning-fg">{preview.blocked}</p>
        )}
        {!mode ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              icon="refresh"
              onClick={() => setMode("clear")}
              disabled={busy || !preview || !!preview.blocked}
            >
              Clear test data
            </Button>
            <Button
              variant="danger"
              icon="flag"
              onClick={() => setMode("golive")}
              disabled={busy || !preview || !!preview.blocked}
            >
              Clear and go live
            </Button>
          </div>
        ) : (
          <div className="mt-3 space-y-3 rounded-row bg-danger-bg p-4 text-danger-fg">
            <p className="text-sm">
              {mode === "golive"
                ? "This deletes the records and accounts above and then switches test data off on this site for good. It cannot be undone."
                : "This deletes the records and accounts above. It cannot be undone; you can add fresh test data afterwards."}{" "}
              Type <strong>{word}</strong> to confirm.
            </p>
            <TextInput
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-label={`Type ${word}`}
              autoComplete="off"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                loading={busy}
                disabled={busy || confirm.trim().toUpperCase() !== word}
                onClick={async () => {
                  const r = await run(
                    () => post("/api/admin/testdata", { action: mode, confirm }),
                    mode === "golive" ? "Cleared. The site is live." : "Test data cleared."
                  );
                  if (r) {
                    setMode(null);
                    setConfirm("");
                  }
                }}
              >
                {mode === "golive" ? "Clear and go live" : "Clear test data"}
              </Button>
              <Button variant="ghost" onClick={() => (setMode(null), setConfirm(""))} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}

const Shell = ({ children }) => (
  <section id="test-data" className="rounded-card bg-card p-5 shadow-sm sm:p-6">
    <h2 className="mb-3 !text-[1rem] !font-semibold">Test data</h2>
    {children}
  </section>
);
