// Company registers kept for CAMA 2020 and the bank: what each one holds and who may see it.
// One definition drives the form, the table, the server check and the downloads.

const f = (key, label, type = "text", extra = {}) => ({ key, label, type, ...extra });
const opts = (...xs) => xs.map((v) => (typeof v === "string" ? { value: v, label: v } : v));

/** "directors" = only staff marked as company directors (not any role). */
export const REGISTERS = {
  members: {
    label: "Members (shareholders)",
    who: "directors",
    statutory: true,
    intro:
      "Who owns the company's shares, how many, since when, and every transfer. Keep it the same as the CAC records.",
    title: "name",
    columns: ["name", "shares", "acquiredOn", "ceasedOn"],
    fields: [
      f("name", "Full name", "text", { required: true }),
      f("address", "Address", "textarea"),
      f("shares", "Number of shares", "number", { required: true }),
      f("shareClass", "Class of shares", "text", { placeholder: "Ordinary" }),
      f("amountPaid", "Amount paid for the shares (₦)", "number"),
      f("acquiredOn", "Became a member on", "date", { required: true }),
      f("how", "How the shares were got", "select", {
        options: opts("Subscriber at incorporation", "Allotment of new shares", "Transfer from another member"),
      }),
      f("certificateNo", "Share certificate number"),
      f("ceasedOn", "Stopped being a member on", "date"),
      f("notes", "Transfers and other notes", "textarea"),
    ],
  },
  directors: {
    label: "Directors and secretary",
    who: "directors",
    statutory: true,
    intro: "Every director and the company secretary, with the dates they started and left. It must match CAC.",
    title: "name",
    columns: ["name", "position", "appointedOn", "ceasedOn"],
    fields: [
      f("name", "Full name", "text", { required: true }),
      f("position", "Position", "select", {
        required: true,
        options: opts("Director", "Secretary", "Director and secretary"),
      }),
      f("address", "Residential address", "textarea"),
      f("nationality", "Nationality"),
      f("occupation", "Occupation"),
      f("idNumber", "ID type and number"),
      f("appointedOn", "Appointed on", "date", { required: true }),
      f("ceasedOn", "Left on", "date"),
      f("otherDirectorships", "Other companies they direct", "textarea"),
      f("notes", "Notes", "textarea"),
    ],
  },
  psc: {
    label: "Significant control",
    who: "directors",
    statutory: true,
    intro: "Anyone who owns or controls 5% or more of the shares or votes, or can appoint directors.",
    title: "name",
    columns: ["name", "percent", "becameOn", "ceasedOn"],
    fields: [
      f("name", "Full name", "text", { required: true }),
      f("address", "Address", "textarea"),
      f("nationality", "Nationality"),
      f("percent", "Shares or votes held (%)", "number", { required: true }),
      f("nature", "Nature of control", "select", {
        options: opts(
          "Holds shares",
          "Holds voting rights",
          "Can appoint or remove directors",
          "Other significant influence"
        ),
      }),
      f("becameOn", "Since", "date", { required: true }),
      f("ceasedOn", "Until", "date"),
      f("notes", "Notes", "textarea"),
    ],
  },
  charges: {
    label: "Charges",
    who: "governance:filings",
    statutory: true,
    intro:
      "Anything the company has pledged to a lender. A Murabaha adds one here by itself; record the CAC registration when done.",
    title: "lender",
    columns: ["lender", "amount", "createdOn", "registeredOn"],
    fields: [
      f("lender", "Lender", "text", { required: true }),
      f("assets", "What is pledged", "textarea", { required: true }),
      f("amount", "Amount secured (₦)", "number", { required: true }),
      f("createdOn", "Created on", "date", { required: true }),
      f("registeredOn", "Registered at CAC on", "date"),
      f("cacRef", "CAC reference"),
      f("releasedOn", "Released on", "date"),
      f("notes", "Notes", "textarea"),
    ],
  },
  minutes: {
    label: "Minutes",
    who: "governance:resolutions",
    statutory: true,
    intro:
      "Notes of directors' and members' meetings. Decisions also go in Resolutions; the minutes record the meeting itself.",
    title: "title",
    columns: ["title", "meeting", "date", "signedOn"],
    fields: [
      f("title", "Meeting", "text", { required: true, placeholder: "Directors' meeting, January 2027" }),
      f("meeting", "Type", "select", {
        required: true,
        options: opts("Directors' meeting", "Members' meeting", "Annual general meeting"),
      }),
      f("date", "Held on", "date", { required: true }),
      f("place", "Where"),
      f("present", "Present", "textarea", { required: true }),
      f("chair", "Chaired by"),
      f("agenda", "Agenda", "textarea"),
      f("minutes", "What was discussed and agreed", "textarea", { required: true, rows: 10 }),
      f("signedBy", "Signed by (chair)"),
      f("signedOn", "Signed on", "date"),
    ],
  },
  contracts: {
    label: "Contracts and insurance",
    who: "governance:filings",
    intro: "Leases, agreements with suppliers and customers, and insurance policies. Renewals show as they come near.",
    title: "title",
    columns: ["title", "type", "party", "endsOn"],
    expires: "endsOn",
    fields: [
      f("title", "What is it?", "text", { required: true }),
      // Not "kind": every entry's `kind` says which register it belongs to.
      f("type", "Type", "select", {
        required: true,
        options: opts(
          "Shop or office lease",
          "Supplier agreement",
          "Customer contract",
          "Financing agreement",
          "Insurance policy",
          "Employment or service",
          "Other"
        ),
      }),
      f("party", "With whom", "text", { required: true }),
      f("startsOn", "Starts", "date"),
      f("endsOn", "Ends or renews", "date"),
      f("value", "Value or premium (₦)", "number"),
      f("covers", "What it covers (for insurance: the items insured)", "textarea"),
      f("number", "Policy or contract number"),
      f("notes", "Notes", "textarea"),
    ],
  },
  tax: {
    label: "Tax",
    who: "governance:filings",
    intro: "Each tax return and payment, with proof. Banks often ask for the tax clearance certificate.",
    title: "tax",
    columns: ["tax", "period", "amount", "filedOn"],
    fields: [
      f("tax", "Tax", "select", {
        required: true,
        options: opts(
          "Company income tax",
          "VAT",
          "Withholding tax deducted from suppliers",
          "Withholding tax deducted by customers",
          "PAYE",
          "Pension",
          "Development levy",
          "Tax clearance certificate",
          "Other"
        ),
      }),
      f("period", "Period", "text", { required: true, placeholder: "2027, or January 2027" }),
      f("dueOn", "Due on", "date"),
      f("amount", "Amount (₦)", "number"),
      f("filedOn", "Filed on", "date"),
      f("paidOn", "Paid on", "date"),
      f("reference", "Receipt or reference number"),
      f("notes", "Notes", "textarea"),
    ],
  },
};
export const REGISTER_KINDS = Object.keys(REGISTERS);

/** Field keys an entry may not use: they are the stored entry's own bookkeeping. */
export const RESERVED_KEYS = ["kind", "id", "files", "history", "createdBy", "createdMs", "updatedBy"];

/** Contract entries saved before 21 Dec 2026 stored their type in `kind`, which hid them from the register.
 *  Given such a stored entry, returns the update that puts it back ({ kind: "contracts", type }), else null. */
export function contractRepair(entry) {
  const types = REGISTERS.contracts.fields.find((x) => x.key === "type").options.map((o) => o.value);
  return entry && types.includes(entry.kind) && !entry.type ? { kind: "contracts", type: entry.kind } : null;
}

/** Whether this person may see and keep a register. `can` is the capability check for this person. */
export function mayUseRegister(staff, kind, can) {
  const r = REGISTERS[kind];
  if (!r || !staff) return false;
  if (r.who === "directors") return staff.director === true && staff.active !== false;
  return can(staff, r.who);
}

/** Check and tidy one entry. Returns { ok, data } or { ok: false, reason }. */
export function cleanEntry(kind, input) {
  const r = REGISTERS[kind];
  if (!r) return { ok: false, reason: "Unknown register." };
  const out = {};
  for (const fd of r.fields) {
    let v = input?.[fd.key];
    if (v === undefined || v === null || v === "") {
      if (fd.required) return { ok: false, reason: `${fd.label} is needed.` };
      out[fd.key] = fd.type === "number" ? null : "";
      continue;
    }
    if (fd.type === "number") {
      v = Number(v);
      if (!Number.isFinite(v) || v < 0 || v > 1e13) return { ok: false, reason: `${fd.label} must be a number.` };
    } else if (fd.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return { ok: false, reason: `${fd.label} must be a date.` };
    } else if (fd.type === "select") {
      if (!fd.options.some((o) => o.value === v)) return { ok: false, reason: `Choose a value for ${fd.label}.` };
    } else v = String(v).slice(0, fd.type === "textarea" ? 20000 : 300);
    out[fd.key] = v;
  }
  return { ok: true, data: out };
}
