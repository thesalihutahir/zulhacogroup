import Link from "next/link";

export const Section = ({ children, className = "", division, id }) => (
  <section id={id} data-division={division} className={`section ${className}`}><div className="wrap">{children}</div></section>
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
