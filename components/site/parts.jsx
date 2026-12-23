export const HERO_IMAGE = { prints: "prints-design", multimedia: "mm-hero", apparel: "ap-hero", aid: "aid-hero" };

export const Container = ({ children, className = "" }) => <div className={`wrap ${className}`}>{children}</div>;
/** A page's content area (23 Dec 2026 website look: generous space, no surrounding card). */
export const Block = ({ children, className = "", id, world }) => (
  <section id={id} data-world={world} className={`pb-16 pt-10 sm:pb-24 sm:pt-14 ${className}`}>
    <div className="wrap">{children}</div>
  </section>
);
/** Screen or section title and optional lead. `kicker` is accepted for older callers but never shown (DESIGN.md). */
// eslint-disable-next-line no-unused-vars
export const SectionHeading = ({ kicker, title, lead, className = "", as: H = "h2" }) => (
  <div className={`${H === "h1" ? "mb-8" : "mb-3 mt-6"} max-w-2xl ${className}`}>
    <H
      className={
        H === "h1"
          ? "!text-[clamp(2.25rem,6vw,3.5rem)] !font-bold !leading-[1.03] !tracking-[-0.04em]"
          : "!text-[1.1875rem] !font-bold !tracking-[-0.025em]"
      }
    >
      {title}
    </H>
    {lead && <p className="mt-3 text-[17px] leading-relaxed text-muted">{lead}</p>}
  </div>
);
