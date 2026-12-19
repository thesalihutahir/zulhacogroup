"use client";
import { useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { Icon } from "@/components/ui/core";
import { Field, TextInput, FileDropzone } from "@/components/ui/forms";
import { useAct } from "../useAct";

export const kn = (k) =>
  (Number(k) < 0 ? "-₦" : "₦") +
  (Math.abs(Number(k || 0)) / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const nn = (n) =>
  (Number(n) < 0 ? "-₦" : "₦") +
  Math.abs(Number(n || 0)).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** A date that never breaks across lines in a table. */
export const Day = ({ v }) => <span className="whitespace-nowrap">{v}</span>;
export const METHODS = [
  { value: "transfer", label: "Bank" },
  { value: "cash", label: "Cash on hand" },
  { value: "petty", label: "Petty cash" },
  { value: "paystack", label: "Paystack balance" },
];
export const CATEGORIES = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }));
export const ASSET_TYPES = [
  "Printing machine",
  "Computer",
  "Power and solar",
  "Furniture",
  "Vehicle",
  "Tools",
  "Other",
].map((v) => ({ value: v, label: v }));
/** Typical useful lives, used as the starting value on the form. Your accountant can change them per asset. */
export const LIFE = {
  "Printing machine": 5,
  Computer: 3,
  "Power and solar": 5,
  Furniture: 5,
  Vehicle: 4,
  Tools: 3,
  Other: 3,
};

/** Posts to the records API with a busy flag, a toast and a refresh. */
export function useRecords() {
  const { busy, run } = useAct();
  const call = (action, body, msg = "Saved.") => run(() => post("/api/admin/records", { action, ...body }), msg);
  return { busy, call };
}
/** A number field that keeps what is typed and hands back a number (or "" while empty). */
export function Amount({ label, value, onChange, required, hint }) {
  return (
    <Field label={label} required={required} hint={hint}>
      {(p) => (
        <TextInput
          {...p}
          inputMode="decimal"
          value={value ?? ""}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d.]/g, "");
            onChange(v === "" ? "" : v);
          }}
        />
      )}
    </Field>
  );
}
export const num = (v) => (v === "" || v == null ? 0 : Number(v));

/** Files kept with a record (receipts, invoices, agreements). */
export function Attach({ scope, id, files = [] }) {
  const { busy, call } = useRecords(),
    [up, setUp] = useState(0),
    [list, setList] = useState(files);
  return (
    <div className="space-y-2">
      <p className="field-label !mb-0">Documents</p>
      {list.map((f) => (
        <a key={f.id} className="flex items-center gap-2 text-sm text-link underline" href={`/api/files/${f.id}`}>
          <Icon name="download" size={16} />
          {f.name}
        </a>
      ))}
      <FileDropzone
        disabled={busy}
        label="Drop a receipt, invoice or agreement"
        hint="PDF or photo"
        onFiles={async (fs) => {
          for (const file of fs) {
            try {
              const r = await uploadTo("staff/{uid}", file, setUp);
              const ok = await call("attach", { scope, id, path: r.path, name: file.name }, "File attached.");
              if (ok) setList((l) => [...l, { id: ok.id, name: file.name }]);
            } catch {}
            setUp(0);
          }
        }}
      />
      {up > 0 && <p className="text-sm text-muted">Uploading {up}%</p>}
    </div>
  );
}
