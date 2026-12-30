import { Button } from "@/components/ui/core";

/** The products of one service (staff add them, with pictures, on the Prices page), each with its own order button.
 *  Those without a picture yet stand in a plain list below. `order(p)`: { href, label }. */
export default function Products({ items, order }) {
  const shown = items.filter((p) => p.images.length),
    rest = items.filter((p) => !p.images.length);
  return (
    <>
      {shown.length > 0 && (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-4">
          {shown.map((p) => (
            <li key={p.id} className="flex flex-col">
              <Pictures p={p} />
              <h3 className="mt-3.5 !text-[16px] !font-semibold !leading-snug !tracking-[-0.01em] sm:!text-[18px]">
                {p.name}
              </h3>
              {p.least && <p className="mt-1 text-sm text-muted">{p.least}</p>}
              <div className="mt-auto pt-3.5">
                <OrderButton p={p} order={order} className="max-sm:w-full" />
              </div>
            </li>
          ))}
        </ul>
      )}
      {rest.length > 0 && (
        <ul className={`grid lg:grid-cols-2 lg:gap-x-16 ${shown.length ? "mt-12" : "mt-6"}`}>
          {rest.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 border-b border-line py-4">
              <span className="min-w-0">
                <h3 className="!text-[17px] !font-semibold !leading-snug !tracking-[-0.01em]">{p.name}</h3>
                {p.least && <p className="mt-0.5 text-sm text-muted">{p.least}</p>}
              </span>
              <OrderButton p={p} order={order} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function OrderButton({ p, order, className = "" }) {
  const { href, label } = order(p);
  return (
    <Button href={href} variant="outline" aria-label={`${label}: ${p.name}`} className={`shrink-0 ${className}`}>
      {label}
    </Button>
  );
}

/** One picture, or several to swipe through. */
function Pictures({ p }) {
  return (
    <div
      className="no-scrollbar flex aspect-square snap-x snap-mandatory overflow-x-auto rounded-[20px] bg-panel"
      {...(p.images.length > 1 ? { tabIndex: 0, role: "group", "aria-label": `Pictures of ${p.name}` } : {})}
    >
      {p.images.map((u, i) => (
        <img
          key={u}
          src={u}
          alt={i ? `${p.name}, picture ${i + 1}` : p.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full shrink-0 snap-center object-cover"
        />
      ))}
    </div>
  );
}
