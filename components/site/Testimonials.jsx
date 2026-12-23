import { Icon } from "@/components/ui/core";
import { Band, Heading } from "@/components/site/web";

/** Approved customer feedback as open quotes. Renders nothing until there is some (never invented). */
export default function Testimonials({ items, world, title = "What customers say" }) {
  if (!items?.length) return null;
  return (
    <Band tone="alt" world={world} id="testimonials">
      <Heading title={title} />
      <ul className="mt-8 grid md:grid-cols-3 md:gap-x-12">
        {items.slice(0, 3).map((t) => (
          <li key={t.id} className="border-t border-line py-6">
            <figure>
              <div className="mb-3 flex gap-0.5 text-primary" role="img" aria-label={`${t.rating} out of 5`}>
                {Array.from({ length: t.rating }).map((_, n) => (
                  <Icon key={n} name="star" size={16} />
                ))}
              </div>
              <blockquote className="text-[17px] leading-relaxed">“{t.text}”</blockquote>
              {t.name && <figcaption className="mt-3 text-sm font-medium text-muted">{t.name}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
    </Band>
  );
}
