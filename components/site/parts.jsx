export const HERO_IMAGE = { prints: "prints-design", multimedia: "mm-hero", apparel: "ap-hero", aid: "aid-hero" };

export const Container = ({ children, className = "" }) => <div className={`wrap ${className}`}>{children}</div>;
/** A screen's content area on the canvas (app layout: no full-width bands). */
export const Block = ({ children, className = "", id, world }) => (
  <section id={id} data-world={world} className={`pb-8 pt-2 lg:pt-4 ${className}`}>
    <div className="wrap">{children}</div>
  </section>
);
/** Screen or section title and optional lead. `kicker` is accepted for older callers but never shown (DESIGN.md). */
// eslint-disable-next-line no-unused-vars
export const SectionHeading = ({ kicker, title, lead, className = "", as: H = "h2" }) => (
  <div className={`${H === "h1" ? "mb-5" : "mb-3 mt-6"} max-w-2xl ${className}`}>
    <H
      className={
        H === "h1"
          ? "!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]"
          : "!text-[1.1875rem] !font-bold !tracking-[-0.025em]"
      }
    >
      {title}
    </H>
    {lead && <p className="mt-1 text-base text-muted">{lead}</p>}
  </div>
);
