"use client";
import { createContext, useContext, useState } from "react";
import { post } from "@/lib/api-client";
import { uploadTo } from "@/lib/firebase-client";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { Icon } from "@/components/ui/core";
import { Field, TextInput, FileDropzone } from "@/components/ui/forms";
import MoneyInput from "@/components/ui/MoneyInput";
import { naira2 } from "@/lib/format";
import { useAct } from "../useAct";

/** Money in kobo, and in naira, with both kobo digits. */
export const kn = (k) => naira2((Number(k) || 0) / 100);
export const nn = naira2;
/** A date that never breaks across lines in a table. */
export const Day = ({ v }) => <span className="whitespace-nowrap">{v}</span>;
export const METHODS = [
  { value: "transfer", label: "Moniepoint" },
  { value: "jaiz", label: "Jaiz" },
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

/** False on a tab this person may only read (the CEO): nothing to add, change or attach. The API refuses it too. */
export const MayEdit = createContext(true);
export const useMayEdit = () => useContext(MayEdit);

/** Posts to the records API with a busy flag, a toast and a refresh. */
export function useRecords() {
  const { busy, run } = useAct();
  const call = (action, body, msg = "Saved.") => run(() => post("/api/admin/records", { action, ...body }), msg);
  return { busy, call };
}
/** A labelled money box. Hands back plain text ("" while empty). */
export const Amount = ({ label, value, onChange, required, hint }) => (
  <Field label={label} required={required} hint={hint}>
    {(p) => <MoneyInput {...p} value={value} onChange={onChange} />}
  </Field>
);
export const num = (v) => (v === "" || v == null ? 0 : Number(v));

/** Files kept with a record (receipts, invoices, agreements). */
export function Attach({ scope, id, files = [] }) {
  const { busy, call } = useRecords(),
    may = useMayEdit(),
    [up, setUp] = useState(0),
    [list, setList] = useState(files);
  if (!may && !list.length) return null;
  return (
    <div className="space-y-2">
      <p className="field-label !mb-0">Documents</p>
      {list.map((f) => (
        <a key={f.id} className="flex items-center gap-2 text-sm text-link underline" href={`/api/files/${f.id}`}>
          <Icon name="download" size={16} />
          {f.name}
        </a>
      ))}
      {may && (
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
      )}
      {up > 0 && <p className="text-sm text-muted">Uploading {up}%</p>}
    </div>
  );
}
