import Link from "next/link";

export const Section = ({ children, className = "", division, id }) => (
  <section id={id} data-world={division} className={`section ${className}`}><div className="wrap">{children}</div></section>
);
export const Kicker = ({ children }) => <p className="kicker">{children}</p>;
export const LinkButton = ({ href, children, cta = false, small = false, className = "" }) => (
  <Link href={href} className={`btn ${cta ? "btn-cta" : ""} ${small ? "btn-sm" : ""} ${className}`}>{children}</Link>
);
export const Badge = ({ children, tone = "" }) => <span className={`badge ${tone ? "badge-" + tone : ""}`}>{children}</span>;
export const Empty = ({ children }) => <p className="rounded-xl2 border border-dashed border-ink/30 p-6 text-slate">{children}</p>;
export const Price = ({ n }) => <>₦{Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}</>;
export const waLink = (phone, text = "") => {
  const d = String(phone || "").replace(/\D/g, "");
  const intl = d.startsWith("0") ? "234" + d.slice(1) : d;
  return `https://wa.me/${intl}${text ? "?text=" + encodeURIComponent(text) : ""}`;
};

export { Icon } from "@/components/ui/core";
import { Icon } from "@/components/ui/core";
export const QuickLink = ({ href, icon, label, division }) => (
  <a href={href} data-world={division} className="flex flex-col items-center gap-2 text-center text-sm no-underline"><span className="icon-circle"><Icon name={icon} size={28} /></span>{label}</a>
);
export const Feature = ({ icon, title, children, division }) => (
  <div data-world={division} className="feature"><span className="icon-circle !h-14 !w-14 shrink-0"><Icon name={icon} /></span><div><h3 className="mb-1">{title}</h3><p className="text-slate">{children}</p></div></div>
);
export const ArrowBtn = ({ href, children, cta = true, light = false }) => (
  <Link href={href} className={`btn btn-block ${cta ? "btn-cta" : ""} ${light ? "btn-light" : ""}`}>{children}{cta && <Icon name="arrow" size={20} />}</Link>
);
