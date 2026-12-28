/** What a document sheet shows, worked out once for the website's DocSheet and the app's native one.
 *  Pure: the company details come in as an argument. */
export const DOC_DIVISIONS = ["prints", "multimedia", "apparel", "aid"];
export const worldOf = (d) => (DOC_DIVISIONS.includes(d) ? d : "group");
export const DOC_NAMES = {
  group: "Zulhaco Group",
  prints: "Zulhaco Prints",
  multimedia: "Zulhaco Multimedia",
  apparel: "Zulhaco Apparel",
  aid: "Zulhaco Aid",
};
/** Each kind of document is told apart by its big title and the fill of its side panel; receipts and credit notes
 *  carry a stamp. */
export const DOC_TYPES = {
  quotation: { stamp: null },
  invoice: { stamp: null },
  receipt: { stamp: "PAID" },
  credit: { stamp: "CREDIT" },
  payslip: { stamp: null },
  statement: { stamp: null },
  books: { stamp: null },
  report: { stamp: null },
};
export const typeOf = (t = "") => {
  const x = String(t).toLowerCase();
  if (x.includes("quot")) return "quotation";
  if (x.includes("receipt")) return "receipt";
  if (x.includes("credit")) return "credit";
  if (x.includes("invoice")) return "invoice";
  if (x.includes("payslip")) return "payslip";
  if (x.includes("books")) return "books";
  if (x.includes("report")) return "report";
  return "statement";
};
/** The reference in a file name: the document's own number, else its "… no." box, else the period in the subtitle. */
export const refFor = (number, boxes, title, subtitle) => {
  if (number) return number;
  const first = String(title).toLowerCase().split(" ")[0];
  const refs = boxes.filter(([k]) => /\bno\.|number/i.test(k));
  const box = refs.find(([k]) => String(k).toLowerCase().startsWith(first)) || refs[0];
  return box ? box[1] : String(subtitle || "").split("·")[0];
};
/** A clear file name for Download, such as "Zulhaco-Prints_Invoice_INV-2026-0001.pdf". */
export const docFileName = (given, parts) =>
  `${(given ? [given] : parts)
    .filter(Boolean)
    .map((p) =>
      String(p)
        .trim()
        .replace(/[^A-Za-z0-9.-]+/g, "-")
        .replace(/^-+|-+$/g, "")
    )
    .filter(Boolean)
    .join("_")}.pdf`;

/** DocSheet's props as plain data: world, type, stamp, title size, file name, contact and the footer line. */
export function sheetData(p, company) {
  const world = worldOf(p.division),
    type = p.type || typeOf(p.title),
    len = String(p.title).length,
    boxes = p.boxes || [];
  const contact = p.contact || {
    email: company.email,
    phones: company.phones,
    address: "Nc2 Jama’a Road, by Lagos Street, Kaduna North",
  };
  return {
    world,
    type,
    name: DOC_NAMES[world],
    stamp: DOC_TYPES[type]?.stamp || null,
    title: p.title,
    titleSize: len <= 7 ? "" : len <= 9 ? "mid" : "long",
    number: p.number || null,
    subtitle: p.subtitle || null,
    panel: p.panel || [],
    to: p.to?.lines?.length ? { label: p.to.label || "To", lines: p.to.lines.filter(Boolean) } : null,
    boxes,
    side: p.side?.lines?.length ? p.side : null,
    qr: p.qr || null,
    thanks: p.thanks || null,
    terms: p.terms || null,
    contact,
    company: `${company.legal} · ${company.rc}`,
    footLine: `${world === "group" ? company.legal : `${DOC_NAMES[world]} is a division of ${company.legal}`} · ${company.rc}`,
    fileName: docFileName(p.file, [DOC_NAMES[world], p.title, refFor(p.number, boxes, p.title, p.subtitle)]),
  };
}

/** A whole business document (DocumentLayout's props) as plain data for the app: the sheet, the item table,
 *  the totals as text and the note. */
export function documentData(p, company, money) {
  const { columns = ["Description", "Qty", "Unit price", "Amount"], rows = [], totals = [], notes = null } = p;
  return {
    sheet: sheetData(p, company),
    columns,
    rows: rows.map((r) => r.map((c) => (c == null ? "" : String(c)))),
    totals: totals.map(([k, v, strong]) => [
      String(k),
      typeof v === "number" ? (v < 0 ? `−${money(-v)}` : money(v)) : String(v ?? ""),
      !!strong,
    ]),
    notes: notes || null,
  };
}
