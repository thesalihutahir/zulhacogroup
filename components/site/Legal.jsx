import { Block } from "@/components/site/parts";

/** The day the current wording of the Privacy Policy, Terms and Cookie Notice took effect. Change it with the wording. */
export const LEGAL_DATE = "29 December 2026";

/** A legal page: title, the date it applies from, a short summary, then plain sections. */
export default function Legal({ title, lead, children }) {
  return (
    <Block>
      <article className="max-w-2xl space-y-8 text-[16px] leading-relaxed">
        <header>
          <h1 className="mb-4 !text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]">
            {title}
          </h1>
          <p className="text-sm text-muted">Last updated {LEGAL_DATE}</p>
          <p className="mt-4 text-[17px]">{lead}</p>
        </header>
        {children}
      </article>
    </Block>
  );
}

/** One section. `id` lets other pages link straight to it. */
export function Part({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-2 !text-[19px] !font-bold !tracking-[-0.02em]">{title}</h2>
      <div className="space-y-3 text-muted">{children}</div>
    </section>
  );
}

/** A bulleted list; each item is text, or [bold start, rest]. */
export function Points({ items }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((x) =>
        Array.isArray(x) ? (
          <li key={x[0]}>
            <strong className="font-semibold text-fg">{x[0]}</strong> {x[1]}
          </li>
        ) : (
          <li key={x}>{x}</li>
        )
      )}
    </ul>
  );
}

export const legalLink = "break-words text-link underline";
