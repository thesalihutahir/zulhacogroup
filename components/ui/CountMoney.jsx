"use client";
import { Money } from "./rows";
import { useCount } from "@/lib/motion";
import { naira } from "@/lib/format";

/** The one big amount of a page, counting up to its figure. Screen readers get the figure itself. */
export default function CountMoney({ value, className }) {
  const n = Number(value) || 0,
    now = useCount(n);
  return (
    <>
      <span className="sr-only">{naira(n)}</span>
      <span aria-hidden="true">
        <Money value={now} className={className} />
      </span>
    </>
  );
}
