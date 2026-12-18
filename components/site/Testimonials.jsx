import { Icon } from "@/components/ui/core";
import { Block, SectionHeading } from "@/components/site/parts";

/** Shows approved customer feedback. Renders nothing until there is some. */
export default function Testimonials({ items, world }) {
  if (!items?.length) return null;
  return (
    <Block world={world}>
      <SectionHeading kicker="Kind words" title="What customers say." />
      <div className="grid gap-4 md:grid-cols-3">
        {items.slice(0, 3).map((t, i) => (
          <figure key={t.id} className={`reveal reveal-d${i + 1} border-t-2 border-primary pt-5`}>
            <div className="mb-3 flex gap-0.5 text-primary" aria-label={`${t.rating} out of 5`}>
              {Array.from({ length: t.rating }).map((_, n) => (
                <Icon key={n} name="star" size={18} className="fill-current" />
              ))}
            </div>
            <blockquote className="mb-3 text-lg">“{t.text}”</blockquote>
            {t.name && <figcaption className="text-sm text-muted">{t.name}</figcaption>}
          </figure>
        ))}
      </div>
    </Block>
  );
}
