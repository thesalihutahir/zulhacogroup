"use client";
import { useState } from "react";
import { useRouter } from "@/lib/navigation";
import { post } from "@/lib/api-client";
import { play } from "@/lib/sound";
import { Button } from "@/components/ui/core";
import { StickyBar } from "@/components/ui/app";
import { Field, MultiSelect, Switch, TextInput } from "@/components/ui/forms";
import { Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/feedback";
import { Head, Item, Items } from "@/components/ui/rows";
import { Hint } from "@/components/admin/jobs/parts";
import { addressOf, MAIL_DOMAIN, suggestName } from "@/lib/core/mailboxes.js";

/** Position first, then what the person can do. Choosing a position sets every switch; one can be changed after. */
export default function PersonForm({ person, self, roles, assignable, switches, canSetDirector, mailTaken }) {
  const router = useRouter(),
    toast = useToast();
  const byId = Object.fromEntries(roles.map((r) => [r.id, r]));
  const locked = !!person && (!person.canEdit || person.protected);
  const [f, setF] = useState({
      name: person?.name || "",
      email: person?.email || "",
      positions: (person?.assignments || []).map((a) => a.roleId),
      on: person?.on || [],
      active: person?.active ?? true,
      director: !!person?.director,
      // null = not typed yet: a new person gets the suggested one.
      mailName: person ? person.mailName : null,
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [link, setLink] = useState("");
  const set = (patch) => {
    setF((p) => ({ ...p, ...patch }));
    setError("");
  };
  const suggested = suggestName(f.name, mailTaken),
    mailName = f.mailName ?? suggested;
  const place = (positions) => set({ positions, on: [...new Set(positions.flatMap((id) => byId[id]?.on || []))] });
  const options = roles
    .filter((r) => assignable.includes(r.id) || f.positions.includes(r.id))
    .map((r) => ({ value: r.id, label: r.name, hint: r.description }));

  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await post("/api/admin/users", {
        name: f.name,
        email: f.email,
        title: person?.title || "",
        active: f.active,
        ...(person?.mailFixed ? {} : { mailName }),
        ...(canSetDirector ? { director: f.director } : {}),
        assignments: f.positions.map((roleId) => ({
          roleId,
          divisions:
            byId[roleId]?.scope === "division"
              ? person?.assignments.find((a) => a.roleId === roleId)?.divisions || ["*"]
              : [],
        })),
        switches: Object.fromEntries(switches.map((x) => [x.id, f.on.includes(x.id)])),
      });
      play("success", { voice: "admin" });
      if (r.resetLink) return setLink({ href: r.resetLink, emailed: r.emailed });
      toast.success("Saved.");
      router.push("/admin/users");
      router.refresh();
    } catch (e) {
      play("error", { voice: "admin" });
      setError(e.message);
      setBusy(false);
    }
  }
  if (person?.protected)
    return (
      <Hint className="max-w-2xl px-1">
        This account looks after the system itself. It cannot see money, jobs or customers, and nobody can change it.
      </Hint>
    );
  return (
    <div className="max-w-2xl pb-20 sm:pb-0">
      {locked && (
        <Hint icon="lock" className="mb-4 px-1">
          {self ? "You cannot change your own access. Someone else does it for you." : "You cannot change this person."}
        </Hint>
      )}
      <fieldset disabled={locked} className="min-w-0">
        <div className="soft-fields space-y-4 rounded-card bg-card p-[18px] shadow-sm">
          {!person && (
            <>
              <Field label="Full name">
                {(p) => (
                  <TextInput {...p} autoComplete="off" value={f.name} onChange={(e) => set({ name: e.target.value })} />
                )}
              </Field>
              <Field label="Email" hint="They sign in with this">
                {(p) => (
                  <TextInput
                    {...p}
                    type="email"
                    autoComplete="off"
                    value={f.email}
                    onChange={(e) => set({ email: e.target.value })}
                  />
                )}
              </Field>
            </>
          )}
          <Field label="Position" hint="Choosing a position sets everything below">
            {(p) => (
              <MultiSelect
                {...p}
                plain
                value={f.positions}
                onChange={place}
                options={options}
                placeholder="Choose a position"
                ariaLabel="Position"
                disabled={locked}
              />
            )}
          </Field>
        </div>
        {(!locked || mailName || person.mailFixed) && <Head title="Company email" />}
        {person?.mailFixed ? (
          <Items label="Company email">
            <Item title={person.mailFixed} sub="Only this person reads it" />
          </Items>
        ) : locked && !mailName ? null : (
          <div className="soft-fields space-y-3 rounded-card bg-card p-[18px] shadow-sm">
            <Field
              label={`Name before @${MAIL_DOMAIN}`}
              hint={
                mailName
                  ? `${addressOf(mailName)}. Only this person reads it. If they leave, it goes to the CEO.`
                  : "Leave it empty if they do not need one."
              }
            >
              {(p) => (
                <TextInput
                  {...p}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={30}
                  disabled={locked}
                  value={mailName}
                  onChange={(e) => set({ mailName: e.target.value.toLowerCase().trim() })}
                />
              )}
            </Field>
            {!mailName && !locked && suggested && (
              <Button size="sm" variant="soft" onClick={() => set({ mailName: suggested })}>
                Use {addressOf(suggested)}
              </Button>
            )}
          </div>
        )}
        <Head title="Can do" />
        <Items label="Can do">
          {switches.map((x) => {
            const on = f.on.includes(x.id);
            return (
              <Item key={x.id} title={x.label} compact>
                <Switch
                  ariaLabel={x.label}
                  checked={on}
                  disabled={locked || !f.positions.length || !(on ? x.mayOff : x.mayOn)}
                  onChange={(v) => {
                    play("tap", { voice: "admin" });
                    set({ on: v ? [...f.on, x.id] : f.on.filter((i) => i !== x.id) });
                  }}
                />
              </Item>
            );
          })}
        </Items>
        <Hint className="mt-3 px-1">
          Whatever is on: nobody deletes a finished money record, and only the CEO and the CFO can send a transfer or
          refund alone.
        </Hint>
        {person && (
          <>
            <Head title="Sign-in" />
            <Items label="Sign-in">
              <Item title="Can sign in" sub={person.email}>
                <Switch
                  ariaLabel="Can sign in"
                  checked={f.active}
                  disabled={locked}
                  onChange={(v) => set({ active: v })}
                />
              </Item>
              {canSetDirector && (
                <Item title="Company director" sub="Approves price cuts and large spending">
                  <Switch
                    ariaLabel="Company director"
                    checked={f.director}
                    disabled={locked}
                    onChange={(v) => set({ director: v })}
                  />
                </Item>
              )}
            </Items>
          </>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="mt-3 rounded-card bg-danger-bg p-4 text-danger-fg">
          {error}
        </p>
      )}
      {!locked && (
        <StickyBar>
          <Button
            className="flex-1"
            loading={busy}
            disabled={busy || !f.positions.length || f.name.trim().length < 2 || !f.email.includes("@")}
            onClick={save}
          >
            Save
          </Button>
        </StickyBar>
      )}
      <Modal
        open={!!link}
        onClose={() => router.push("/admin/users")}
        title={link?.emailed ? "We emailed them" : "Send them this link"}
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard?.writeText(link.href);
                toast.success("Link copied.");
              }}
            >
              Copy link
            </Button>
            <Button size="sm" onClick={() => router.push("/admin/users")}>
              Done
            </Button>
          </>
        }
      >
        <p className="mb-3 text-muted">
          {link?.emailed
            ? `${f.name} has an email with a link to choose a password. If it does not arrive, send this one to them only.`
            : `They open it once to choose a password. Send it to ${f.name} only, because anyone with the link can use it.`}
        </p>
        <p className="break-all rounded-xl bg-panel p-3 text-sm">{link?.href}</p>
      </Modal>
    </div>
  );
}
