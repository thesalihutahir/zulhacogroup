"use client";
import { useState } from "react";
import { Tabs } from "@/components/ui/nav";
import { EmptyState } from "@/components/ui/core";
import Lightbox from "./Lightbox";

export default function PortfolioGrid({ items, divisions, hideTabs = false, initial = "all" }) {
  const [tab, setTab] = useState(initial),
    [lb, setLb] = useState(null);
  const tabs = [
    { id: "all", label: "All" },
    ...divisions
      .filter((d) => items.some((i) => i.division === d.slug))
      .map((d) => ({ id: d.slug, label: d.name.replace("Zulhaco ", "") })),
  ];
  const shown = items.filter((i) => tab === "all" || i.division === tab);
  const gallery = shown.filter((w) => w.images?.[0]).map((w) => ({ src: w.images[0], alt: w.title, caption: w.title }));
  if (!items.length)
    return (
      <EmptyState icon="image" title="Our portfolio is being prepared">
        Real projects will appear here soon.
      </EmptyState>
    );
  return (
    <div>
      {!hideTabs && tabs.length > 2 && <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-8" />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((w) => {
          const gi = gallery.findIndex((g) => g.src === w.images?.[0]);
          return (
            <article
              key={w.id}
              data-world={w.division}
              className="group r-card overflow-hidden bg-card shadow-sm ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-md"
            >
              {w.images?.[0] && (
                <button
                  type="button"
                  onClick={() => setLb(gi)}
                  className="block w-full overflow-hidden"
                  aria-label={`View ${w.title}`}
                >
                  <img
                    src={w.images[0]}
                    alt={w.title}
                    className="img-zoom aspect-[4/3] w-full object-cover"
                    loading="lazy"
                  />
                </button>
              )}
              <div className="p-5">
                <p className="kicker !mb-1">{divisions.find((d) => d.slug === w.division)?.name}</p>
                <h3 className="text-lg">{w.title}</h3>
                {w.description && <p className="mt-1.5 text-sm text-muted">{w.description}</p>}
              </div>
            </article>
          );
        })}
      </div>
      <Lightbox items={gallery} index={lb} onClose={() => setLb(null)} onIndex={setLb} />
    </div>
  );
}
