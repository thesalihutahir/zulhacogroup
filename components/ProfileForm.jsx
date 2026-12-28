"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/api-client";
import AvatarPicker from "@/components/AvatarPicker";
import { Facts } from "@/components/Facts";
import { Avatar, Button } from "@/components/ui/core";
import { Field, TextInput, Switch } from "@/components/ui/forms";
import { useToast } from "@/components/ui/feedback";

const CARD = "rounded-card bg-card p-[18px] shadow-sm";
const H = ({ children }) => <h2 className="!text-[19px] !font-bold !tracking-[-0.025em]">{children}</h2>;

/** A customer's own details, to read. "Edit my info" turns the photo, the details and the addresses into a form. The
 *  two email choices are switches, saved as they are pressed. */
export default function ProfileForm({ email, photo, uploaded, initial }) {
  const toast = useToast(),
    router = useRouter();
  const [saved, setSaved] = useState({
    name: initial.name || "",
    phone: initial.phone || "",
    organisation: initial.organisation || "",
    city: initial.city || "",
    addresses: initial.addresses || [],
    prefs: { emailUpdates: initial.prefs?.emailUpdates !== false, marketing: initial.prefs?.marketing === true },
  });
  const [f, setF] = useState(null), // the form while editing, otherwise null
    [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setAddr = (i, patch) =>
    set(
      "addresses",
      f.addresses.map((a, n) => (n === i ? { ...a, ...patch } : a))
    );
  async function store(next, said) {
    setBusy(true);
    try {
      await post("/api/account/profile", next);
      setSaved(next);
      toast.success(said);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const save = async (e) => {
    e.preventDefault();
    const next = { ...f, prefs: saved.prefs, addresses: f.addresses.filter((a) => a.address.trim()) };
    if (await store(next, "Profile saved.")) setF(null);
  };
  const pref = (k) => (v) => store({ ...saved, prefs: { ...saved.prefs, [k]: v } }, "Choice saved.");
  const input = (k, label, props) => (
    <Field label={label}>
      {(x) => <TextInput {...x} {...props} value={f[k]} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );
  return (
    <>
      <section className={CARD}>
        {f ? (
          <AvatarPicker name={saved.name || email} src={photo} uploaded={uploaded} />
        ) : (
          <>
            <div className="flex items-center gap-4">
              <Avatar name={saved.name || email} src={photo} size={72} />
              <div className="min-w-0">
                <p className="text-xl font-semibold leading-tight tracking-[-0.02em]">
                  {saved.name || "Add your name"}
                </p>
                <p className="mt-0.5 break-words text-sm text-muted">{email}</p>
              </div>
            </div>
            <Button size="sm" variant="soft" icon="edit" className="mt-4" onClick={() => setF(saved)}>
              Edit my info
            </Button>
          </>
        )}
      </section>
      {f ? (
        <form onSubmit={save} className={`space-y-5 ${CARD}`}>
          <div className="grid gap-5 sm:grid-cols-2">
            {input("name", "Full name", { autoComplete: "name" })}
            {input("phone", "Phone / WhatsApp", { type: "tel", autoComplete: "tel" })}
            {input("organisation", "Organisation")}
            {input("city", "City")}
          </div>
          <H>Saved addresses</H>
          {f.addresses.map((a, i) => (
            <div key={i} className="grid gap-3 rounded-2xl bg-panel/50 p-3 sm:grid-cols-[140px_1fr_auto]">
              <TextInput
                aria-label="Label"
                placeholder="Label (e.g. Office)"
                value={a.label}
                onChange={(e) => setAddr(i, { label: e.target.value })}
              />
              <TextInput
                aria-label="Address"
                placeholder="Address"
                value={a.address}
                onChange={(e) => setAddr(i, { address: e.target.value })}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  set(
                    "addresses",
                    f.addresses.filter((_, n) => n !== i)
                  )
                }
              >
                Remove
              </Button>
            </div>
          ))}
          {f.addresses.length < 5 && (
            <Button
              variant="soft"
              size="sm"
              icon="plus"
              onClick={() => set("addresses", [...f.addresses, { label: "", address: "" }])}
            >
              Add an address
            </Button>
          )}
          <div className="flex flex-wrap gap-2.5 border-t border-line pt-5">
            <Button type="submit" loading={busy}>
              Save
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setF(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <section className={CARD}>
          <Facts
            rows={[
              ["Phone / WhatsApp", saved.phone],
              ["Organisation", saved.organisation],
              ["City", saved.city],
              ...(saved.addresses.length
                ? saved.addresses.map((a) => [a.label || "Address", a.address])
                : [["Address", ""]]),
            ]}
          />
        </section>
      )}
      <section className={`space-y-5 ${CARD}`}>
        <H>Emails</H>
        <Switch
          checked={saved.prefs.emailUpdates}
          disabled={busy}
          onChange={pref("emailUpdates")}
          label="Email me about progress on my requests"
        />
        <Switch
          checked={saved.prefs.marketing}
          disabled={busy}
          onChange={pref("marketing")}
          label="Send me news and offers from Zulhaco"
        />
        <p className="text-sm text-muted">
          Quotes, security links and replies to your messages are always sent. Reminders come as notifications instead.
        </p>
      </section>
    </>
  );
}
