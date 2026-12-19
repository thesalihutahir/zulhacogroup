"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { Badge, Button } from "@/components/ui/core";
import AvatarPicker from "@/components/AvatarPicker";
import { Field, TextInput } from "@/components/ui/forms";
import { useAct } from "../useAct";

export default function MyProfile({ me, profile, managerName }) {
  const { busy, run } = useAct();
  const [f, setF] = useState({
    phone: profile.phone || "",
    emergencyName: profile.emergencyName || "",
    emergencyPhone: profile.emergencyPhone || "",
  });
  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex flex-col gap-4 rounded-card bg-card p-5 shadow-sm sm:flex-row sm:items-center">
        <AvatarPicker name={me.name} src={me.photo} uploaded={me.uploaded} />
        <div>
          <p className="text-xl">{me.name}</p>
          <p className="text-muted">{me.title || "No title set"}</p>
          <p className="text-sm text-muted">{me.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {me.roles.map((r) => (
              <Badge key={r}>{r}</Badge>
            ))}
          </div>
        </div>
      </div>
      <dl className="divide-y divide-line rounded-card bg-card px-5 text-sm shadow-sm">
        {[
          ["Employed since", profile.employmentDateLabel],
          ["Employment type", profile.employmentType],
          ["Reports to", managerName],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-3.5">
            <dt className="text-muted">{k}</dt>
            <dd>{v || "Not set"}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-4 rounded-card bg-card p-5 shadow-sm sm:p-7">
        <h2 className="!text-[1.0625rem] !font-semibold">Your contact details</h2>
        <Field label="Phone">
          {(p) => <TextInput {...p} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Emergency contact name">
            {(p) => (
              <TextInput
                {...p}
                value={f.emergencyName}
                onChange={(e) => setF({ ...f, emergencyName: e.target.value })}
              />
            )}
          </Field>
          <Field label="Emergency contact phone">
            {(p) => (
              <TextInput
                {...p}
                value={f.emergencyPhone}
                onChange={(e) => setF({ ...f, emergencyPhone: e.target.value })}
              />
            )}
          </Field>
        </div>
        <Button loading={busy} onClick={() => run(() => post("/api/admin/me", f), "Details saved.")}>
          Save details
        </Button>
      </div>
    </div>
  );
}
