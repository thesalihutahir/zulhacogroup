"use client";
import Link from "@/components/ui/Link";
import { post } from "@/lib/api-client";
import { Button, Icon } from "@/components/ui/core";
import { Switch } from "@/components/ui/forms";
import { useAct } from "../useAct";

/** One piece of finished work in the list: tap it to change it, or use the switch to put it on the website. A slim row
 *  on a phone, a picture card from tablet up. */
export default function WorkTile({ r, href }) {
  const { busy, run } = useAct();
  const count = r.pictures === 1 ? "1 picture" : r.pictures ? `${r.pictures} pictures` : "No picture yet";
  return (
    <li className="flex flex-col rounded-card bg-card p-2.5 shadow-sm">
      <Link
        href={href}
        className="press group flex items-center gap-3 text-fg no-underline sm:flex-col sm:items-stretch sm:gap-0"
      >
        <span
          data-world={r.world}
          className="relative grid h-[92px] w-[92px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-tint text-primary sm:aspect-[4/3] sm:h-auto sm:w-full"
        >
          {r.cover ? (
            <img src={r.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <Icon name="image" size={32} />
          )}
        </span>
        <span className="block min-w-0 sm:px-2 sm:pt-3">
          <span data-world={r.world} className="block text-[13px] font-medium text-link">
            {r.division}
          </span>
          <span className="mt-0.5 block text-[16px] font-semibold leading-snug tracking-[-0.01em] group-hover:underline sm:text-[17px]">
            {r.title}
          </span>
          {r.kind && <span className="mt-0.5 block truncate text-sm text-muted">{r.kind}</span>}
          <span className="block text-sm text-muted">
            {r.when} · {count}
          </span>
          {r.featured && (
            <span className="mt-0.5 block text-sm font-medium">
              {r.world === "group" ? "Shows first" : "On the home page"}
            </span>
          )}
        </span>
      </Link>
      <div className="mt-auto flex min-h-[44px] flex-wrap items-center justify-between gap-2 px-1 pt-2.5 sm:px-2 sm:pb-1 sm:pt-3">
        <Switch
          checked={r.published}
          disabled={busy || !r.canPublish}
          ariaLabel={`${r.title}: on the website`}
          label={<span className="text-[15px]">On the website</span>}
          onChange={(published) =>
            run(
              () => post("/api/admin/content/portfolio", { action: "publish", id: r.id, published }),
              published ? "The website shows it now." : "Taken off the website."
            )
          }
        />
        {r.url && (
          <Button href={r.url} target="_blank" size="sm" variant="ghost" aria-label={`See ${r.title} on the website`}>
            See it
          </Button>
        )}
      </div>
    </li>
  );
}
