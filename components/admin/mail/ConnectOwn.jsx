"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { useRouter } from "@/lib/navigation";
import { Button, Icon } from "@/components/ui/core";
import { useToast } from "@/components/ui/feedback";
import CodeBox from "../money/CodeBox";

/** For a director whose own company address is not on their Email page yet: a code sent to the private email the address
 *  is listed with shows it is theirs. */
export default function ConnectOwn({ claims }) {
  const router = useRouter(),
    toast = useToast(),
    [box, setBox] = useState(null), // the address the code was sent for
    [busy, setBusy] = useState(null),
    [code, setCode] = useState(""),
    [error, setError] = useState("");
  if (!claims?.length) return null;
  const start = async (c) => {
    setBusy(c.id);
    try {
      await post("/api/admin/mail", { action: "claim", box: c.id });
      setCode("");
      setError("");
      setBox(c);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy(null);
  };
  const finish = async () => {
    setBusy("code");
    try {
      await post("/api/admin/mail", { action: "claimed", code });
      setBox(null);
      toast.success("Your own inbox is ready.");
      router.push(`/admin/mail?box=${box.id}`);
      router.refresh();
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  };
  return (
    <section className="rounded-card bg-card p-5 shadow-sm" aria-label="Your own inbox">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <Icon name="mail" size={20} className="text-primary" />
        Connect your own inbox
      </h2>
      <p className="mt-1 text-sm text-muted">
        Choose your address. We send a code to the private email it is listed with, to be sure it is you.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {claims.map((c) => (
          <Button
            key={c.id}
            size="sm"
            variant="soft"
            loading={busy === c.id}
            disabled={!!busy}
            onClick={() => start(c)}
          >
            {c.address.split("@")[0]}@
          </Button>
        ))}
      </div>
      <CodeBox
        open={!!box}
        onClose={() => setBox(null)}
        title="Type the code"
        text={`We sent a code to the private email listed for ${box?.address || ""}. Look in Spam too.`}
        label="Code"
        action="Connect"
        code={code}
        setCode={setCode}
        error={error}
        busy={busy === "code"}
        onDone={finish}
      />
    </section>
  );
}
