"use client";
import { useEffect, useState } from "react";
import { Button, IconButton } from "@/components/ui/core";
import { Modal } from "@/components/ui/overlay";
import { Item, Items } from "@/components/ui/rows";
import { useToast } from "@/components/ui/feedback";
import { canSharePapers, printPaper, savePaper, sharePaper } from "./papers";

function usePaper() {
  const [busy, setBusy] = useState(""),
    [share, setShare] = useState(false),
    toast = useToast();
  useEffect(() => setShare(canSharePapers()), []);
  const run = (kind, fn, href) => async () => {
    setBusy(kind);
    try {
      await fn(href);
    } catch (e) {
      toast.error(e.message);
    }
    setBusy("");
  };
  return { busy, share, run };
}

/** Download, Print and Share for one paper. `href` is its address under /api/papers. `slip`: the same payment on the
 *  counter's roll printer. */
export default function PaperButtons({ href, slip, printLabel = "Print" }) {
  const { busy, share, run } = usePaper();
  const btn = (kind, icon, label, fn, to = href, look = {}) => (
    <Button size="sm" variant="outline" icon={icon} onClick={run(kind, fn, to)} loading={busy === kind} {...look}>
      {label}
    </Button>
  );
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      {btn("save", "download", "Download", savePaper, href, { variant: "primary" })}
      {btn("print", "printer", printLabel, printPaper)}
      {slip && btn("slip", "receipt", "Print slip", printPaper, slip)}
      {share && btn("share", "send", "Share", sharePaper)}
    </div>
  );
}

/** One button that opens the choices, for lists and page headers. `papers`: [{ title, sub, href }] when there is more
 *  than one to choose from; `csv`: the same rows for a spreadsheet. */
export function PaperMenu({
  href,
  papers,
  csv,
  label = "Save or print",
  title = label,
  icon = "download",
  iconOnly,
  children,
  ...look
}) {
  const [open, setOpen] = useState(false),
    { busy, share, run } = usePaper(),
    row = (kind, icon, t, sub, fn, to) => (
      <Item key={kind} icon={icon} title={busy === kind ? "Preparing…" : t} sub={sub} onClick={run(kind, fn, to)} />
    );
  return (
    <>
      {iconOnly ? (
        <IconButton icon={icon} label={label} size={44} onClick={() => setOpen(true)} />
      ) : (
        <Button size="sm" variant="outline" icon={icon} {...look} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        {children}
        {papers ? (
          <Items label={title}>{papers.map((p, i) => row(`p${i}`, p.icon, p.title, p.sub, printPaper, p.href))}</Items>
        ) : (
          <Items label={title}>
            {row("save", "download", "Download", "Saves a PDF on this device", savePaper, href)}
            {row("print", "printer", "Print", "Opens the print screen", printPaper, href)}
            {share && row("share", "send", "Share", "WhatsApp, email and others", sharePaper, href)}
            {csv && <Item file={csv} icon="file" title="Spreadsheet" sub="The same rows, for Excel" />}
          </Items>
        )}
      </Modal>
    </>
  );
}
