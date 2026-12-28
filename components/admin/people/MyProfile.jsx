"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Avatar, Badge, Button } from "@/components/ui/core";
import AvatarPicker from "@/components/AvatarPicker";
import { Facts } from "@/components/Facts";
import { Field, TextInput } from "@/components/ui/forms";
import { useAct } from "../useAct";

const CARD = "rounded-card bg-card p-[18px] shadow-sm sm:p-6";

/** The top of My Profile: who you are, to read. "Edit my info" turns the photo and the contact details into a form. */
export default function MyProfile({ me, profile, managerName }) {
  const { busy, run } = useAct();
  const [f, setF] = useState(null); // the form while editing, otherwise null
  const edit = () =>
    setF({ phone: profile.phone, emergencyName: profile.emergencyName, emergencyPhone: profile.emergencyPhone });
  const save = async (e) => {
    e.preventDefault();
    if (await run(() => post("/api/admin/me", f), "Details saved.")) setF(null);
  };
  const input = (k, label, props) => (
    <Field label={label}>
      {(p) => <TextInput {...p} {...props} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
    </Field>
  );
  return (
    <div className="space-y-3">
      <section className={CARD}>
        {f ? (
          <AvatarPicker name={me.name} src={me.photo} uploaded={me.uploaded} />
        ) : (
          <div className="flex items-center gap-4">
            <Avatar name={me.name} src={me.photo} size={72} />
            <div className="min-w-0">
              <p className="text-xl font-semibold leading-tight tracking-[-0.02em]">{me.name}</p>
              {me.title && <p className="mt-0.5 text-muted">{me.title}</p>}
              <p className="break-words text-sm text-muted">{me.companyEmail || me.email}</p>
              {me.companyEmail && <p className="break-words text-sm text-muted">Signs in with {me.email}</p>}
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {me.roles.map((r) => (
            <Badge key={r}>{r}</Badge>
          ))}
        </div>
        {!f && (
          <Button size="sm" variant="soft" icon="edit" className="mt-4" onClick={edit}>
            Edit my info
          </Button>
        )}
      </section>
      {f ? (
        <form onSubmit={save} className={`soft-fields space-y-4 ${CARD}`}>
          {input("phone", "Phone", { type: "tel", autoComplete: "tel" })}
          <div className="grid gap-4 sm:grid-cols-2">
            {input("emergencyName", "Emergency contact name")}
            {input("emergencyPhone", "Emergency contact phone", { type: "tel" })}
          </div>
          <div className="flex flex-wrap gap-2.5">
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
              ["Phone", profile.phone],
              ["Emergency contact", [profile.emergencyName, profile.emergencyPhone].filter(Boolean).join(", ")],
              ["Employed since", profile.employmentDateLabel],
              ["Employment type", profile.employmentType],
              ["Reports to", managerName],
            ]}
          />
        </section>
      )}
    </div>
  );
}
