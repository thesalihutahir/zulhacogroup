"use client";
import { useEffect, useState } from "react";
import { Tabs } from "@/components/ui/nav";
import { WorkCards } from "./Work";

/** All the work of a page with its filters (lib/core/work.js, workFilters). The choice is kept in the address (?show=),
 *  so going back from a piece of work returns to the same list. */
export default function WorkBrowser({ items, filters, by, start = "", showDivision = false }) {
  const known = (x) => (filters.some((f) => f.id === x) ? x : "");
  const [show, setShow] = useState(known(start));
  useEffect(() => {
    const asked = new URLSearchParams(location.search).get("show");
    if (asked && filters.some((f) => f.id === asked)) setShow(asked);
  }, [filters]);
  const pick = (id) => {
    setShow(id);
    history.replaceState(null, "", id ? `?show=${id}` : location.pathname);
  };
  const shown = show ? items.filter((w) => w[by] === show) : items;
  return (
    <>
      {filters.length > 0 && (
        <Tabs
          tabs={filters}
          value={show}
          onChange={pick}
          className="mb-8 sm:mb-10 [&>button[aria-selected=false]]:ring-1 [&>button[aria-selected=false]]:ring-inset [&>button[aria-selected=false]]:ring-line"
        />
      )}
      <WorkCards items={shown} lead showDivision={showDivision && !show} />
    </>
  );
}
