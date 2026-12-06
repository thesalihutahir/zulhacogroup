import QuoteWizard from "@/components/QuoteWizard";
import { getServices, divisions } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { getSettings } from "@/lib/settings";
import { getSession } from "@/lib/session";
import { loadRequestByRef } from "@/lib/api";
import { Block, SectionHeading } from "@/components/site/parts";

export const metadata = { title: "Request a Quote", description: "Tell us what you need and receive a written quotation from Zulhaco Group." };
export const dynamic = "force-dynamic";
export default async function RequestQuote({ searchParams }) {
  const q = await searchParams;
  const [allServices, settings] = await Promise.all([getServices(), getSettings()]);
  const services = allServices.map((x) => ({ slug: x.slug, title: x.title, division: x.division }));
  let division = divisions.some((d) => d.slug === q?.division) ? q.division : "";
  let service = q?.service || "", answers = {}, contact;
  // "Order again": prefill from one of the signed-in customer's earlier requests
  if (q?.reorder) {
    const sess = await getSession();
    const r = sess && sess.staff !== true ? await loadRequestByRef(String(q.reorder).toUpperCase()) : null;
    if (r && r.customerEmail === String(sess.email).toLowerCase()) { division = r.division; service = r.serviceSlug || ""; answers = { ...r.answers }; contact = { name: r.contact.name, organisation: r.contact.organisation || "", phone: r.contact.phone, email: r.contact.email, city: r.city || "" }; }
  }
  (FORM_FIELDS[division] || []).forEach((f) => { const v = q?.[f.key]; if (typeof v === "string" && v.length < 200 && (f.type !== "select" || f.options?.includes(v))) answers[f.key] = v; });
  return (
    <Block><SectionHeading kicker="Request a Quote" title="Tell us what you need." lead="No account needed. You will get a reference number and a link to track your request." />
      <QuoteWizard divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} services={services} initial={{ division, service, answers, contact }} responseMinutes={settings.responseTargetMinutes} />
    </Block>
  );
}
