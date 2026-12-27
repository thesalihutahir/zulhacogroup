"use client";
import { useState } from "react";
import { Drawer } from "@/components/ui/overlay";
import { Item, Items } from "@/components/ui/rows";

/**
 * The rest of a job, one row each: messages, files, bills, history. A row opens its part from the side (the whole
 * screen on phones). rows: [{ id, icon, title, sub, body }], bodies drawn on the server. `before`: plain rows first.
 */
export default function JobRows({ rows, before = null, start = "" }) {
  const [open, setOpen] = useState(start);
  const cur = rows.find((r) => r.id === open);
  return (
    <>
      <Items label="More about this job">
        {before}
        {rows.map((r) => (
          <Item key={r.id} icon={r.icon} title={r.title} sub={r.sub} onClick={() => setOpen(r.id)} />
        ))}
      </Items>
      <Drawer
        open={!!cur}
        onClose={() => setOpen("")}
        title={cur?.title}
        width="sm:max-w-lg"
        className={cur?.canvas ? "bg-canvas" : "bg-card"}
      >
        {cur?.body}
      </Drawer>
    </>
  );
}
