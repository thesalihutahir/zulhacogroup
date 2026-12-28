import { naira } from "@/lib/format";
import { dayMonth } from "@/lib/core/client-view.js";
import { Item } from "@/components/ui/rows";

const INVOICE = { deposit: "Invoice for the first payment", balance: "Invoice for the balance", full: "Invoice" };

/** Every paper of one job, in the order they came: the quote, each invoice and its receipt, and files we shared. */
export function papersOf({ r, quote, invoices, files }) {
  return [
    quote &&
      quote.status !== "rejected" && {
        key: "q",
        href: `/quote/${encodeURIComponent(r.ref)}`,
        icon: "quote",
        title: "Quote",
        sub: naira(quote.total),
      },
    ...invoices.flatMap((i) => {
      const href = `/invoice/${encodeURIComponent(i.number)}`;
      return [
        { key: i.id, href, icon: "file", title: INVOICE[i.kind] || "Invoice", sub: `${i.number}, ${naira(i.total)}` },
        i.paid > 0 && {
          key: `${i.id}-r`,
          href: `${href}?view=receipt`,
          icon: "receipt",
          title: "Receipt",
          sub: `${i.number}, ${naira(i.paid)} paid`,
        },
      ];
    }),
    ...files.map((f) => ({
      key: f.id,
      file: `/api/files/${f.id}`,
      icon: "file",
      title: f.name,
      sub: `File, ${dayMonth(f.createdAt)}`,
    })),
  ].filter(Boolean);
}
export const paperCount = (d) => papersOf(d).length;
export const PaperRows = ({ job }) => papersOf(job).map(({ key, ...p }) => <Item key={key} {...p} />);
