import { Icon } from "@/components/ui/core";
import { Section } from "@/components/ui/app";

/** Approved customer feedback as cards. Renders nothing until there is some (never invented). */
export default function Testimonials({ items, world, title = "What customers say" }) {
  if (!items?.length) return null;
  return (
    <div data-world={world}>
      <Section title={title} id="testimonials">
        <ul className="grid gap-3 md:grid-cols-3">
          {items.slice(0, 3).map((t) => (
            <li key={t.id}>
              <figure className="h-full rounded-card bg-card p-5 shadow-sm">
                <div className="mb-2 flex gap-0.5 text-primary" role="img" aria-label={`${t.rating} out of 5`}>
                  {Array.from({ length: t.rating }).map((_, n) => (
                    <Icon key={n} name="star" size={16} />
                  ))}
                </div>
                <blockquote>“{t.text}”</blockquote>
                {t.name && <figcaption className="mt-2 text-sm text-muted">{t.name}</figcaption>}
              </figure>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
