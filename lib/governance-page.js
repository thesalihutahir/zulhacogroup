import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { todayISO } from "@/lib/core/metrics.js";
import { REGISTER_KINDS, REGISTERS, mayUseRegister, contractRepair } from "@/lib/core/registers.js";

/** Governance: deadlines, resolutions, company documents and the registers this person may keep.
 *  Returns { denied } when they hold none of governance:filings, governance:resolutions or a register. */
export async function loadGovernance(staff) {
  const canFilings = can(staff, "governance:filings"),
    canRes = can(staff, "governance:resolutions");
  const kinds = REGISTER_KINDS.filter((k) => mayUseRegister(staff, k, can));
  if (!canFilings && !canRes && !kinds.length) return { denied: true };
  if (kinds.includes("contracts")) await repairContracts();
  const [rg, rf] = await Promise.all([
    Promise.all(kinds.map((k) => db().collection("registers").where("kind", "==", k).limit(500).get())),
    kinds.length ? db().collection("files").where("kind", "==", "record").limit(1000).get() : { docs: [] },
  ]);
  const regFiles = {};
  rf.docs
    .map(snap)
    .filter((f) => kinds.includes(f.scope))
    .forEach((f) => (regFiles[f.requestId] ||= []).push({ id: f.id, name: f.name }));
  const registers = Object.fromEntries(
    kinds.map((k, i) => [
      k,
      rg[i].docs
        .map(snap)
        .sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0))
        .map(({ createdAt, updatedAt, ...e }) => ({ ...e, files: regFiles[e.id] || [] })),
    ])
  );
  const [fs, rs, ds, fl] = await Promise.all([
    canFilings ? db().collection("filings").limit(300).get() : { docs: [] },
    canRes ? db().collection("resolutions").limit(300).get() : { docs: [] },
    canFilings ? db().collection("companyDocs").limit(200).get() : { docs: [] },
    canFilings ? db().collection("files").where("kind", "==", "document").limit(500).get() : { docs: [] },
  ]);
  const files = {};
  fl.docs.map(snap).forEach((f) => {
    (files[f.requestId] ||= []).push({ id: f.id, name: f.name });
  });
  const filings = fs.docs
    .map(snap)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    .map((f) => ({
      id: f.id,
      title: f.title,
      kind: f.kind,
      dueDate: f.dueDate,
      recurring: f.recurring || "none",
      notes: f.notes || "",
      status: f.status,
      reference: f.reference || "",
    }));
  const resolutions = rs.docs
    .map(snap)
    .sort((a, b) => String(b.number).localeCompare(String(a.number)))
    .map((r) => ({
      id: r.id,
      number: r.number,
      title: r.title,
      type: r.type,
      date: r.date,
      text: r.text,
      status: r.status,
      signatories: r.signatories || "",
      notes: r.notes || "",
    }));
  const docs = ds.docs
    .map(snap)
    .sort((a, b) => String(a.expiresOn || "9999").localeCompare(String(b.expiresOn || "9999")))
    .map((d) => ({
      id: d.id,
      title: d.title,
      kind: d.kind,
      number: d.number || "",
      issuer: d.issuer || "",
      issuedOn: d.issuedOn || "",
      expiresOn: d.expiresOn || "",
      notes: d.notes || "",
      files: files[d.id] || [],
    }));
  return { filings, resolutions, docs, canFilings, canRes, registers, today: todayISO() };
}

/** Puts back contract entries that were saved with their type in `kind` (see contractRepair).
 *  Runs once per server instance; one == query per contract type (the data client has no "in"). */
let repaired = false;
async function repairContracts() {
  if (repaired) return;
  repaired = true;
  const types = REGISTERS.contracts.fields.find((x) => x.key === "type").options.map((o) => o.value);
  const found = await Promise.all(
    types.map((t) => db().collection("registers").where("kind", "==", t).limit(200).get())
  );
  await Promise.all(
    found
      .flatMap((r) => r.docs)
      .map((d) => {
        const fix = contractRepair(d.data());
        return fix ? d.ref.update(fix) : null;
      })
  );
}
