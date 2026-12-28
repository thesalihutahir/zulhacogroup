import QuoteWizard from "@/components/QuoteWizard";
import { getServices, divisions } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { getSettings } from "@/lib/settings";
import { getCustomer, getStaffSession } from "@/lib/session";
import { loadRequestByRef } from "@/lib/api";
import { db } from "@/lib/firebase-admin";
import { customerId } from "@/lib/customers";
import { Block, SectionHeading } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

export const metadata = {
  title: "Request a Quote",
  description: "Tell us what you need and receive a written quotation from Zulhaco Group.",
};
export const dynamic = "force-dynamic";

export default async function RequestQuote({ searchParams }) {
  const q = await searchParams,
    sess = (await getCustomer()) || (await getStaffSession());
  let division = divisions.some((d) => d.slug === q?.division) ? q.division : "";

  // Staff signed in on the public site: customers who visit or call are recorded in the admin.
  if (sess?.staff === true)
    return (
      <Block>
        <SectionHeading
          title="Recording a customer's request?"
          lead="Walk-in, phone and WhatsApp requests are recorded in the admin, so they are tracked with the customer's details and your name on them."
        />
        <Button href={`/admin/jobs/new${division ? `?division=${division}` : ""}`}>New walk-in job</Button>
      </Block>
    );

  // Visitors fill the request first and sign in (or create their account) at the last step (approved redesign).
  // The account is still required to send it: /api/requests refuses requests without a customer session.
  const email = sess?.email ? String(sess.email).toLowerCase() : "";
  const [allServices, settings, prof] = await Promise.all([
    getServices(),
    getSettings(),
    email ? db().collection("customers").doc(customerId(email)).get() : null,
  ]);
  const services = allServices.map((x) => ({ slug: x.slug, title: x.title, division: x.division }));
  const p = prof?.exists ? prof.data() : {};
  let service = q?.service || "",
    answers = {};
  let contact = {
    name: p.name || "",
    organisation: p.organisation || "",
    phone: p.phone || "",
    email,
    city: p.city || "",
  };
  // "Order again": prefill from one of the customer's earlier requests
  if (q?.reorder && email) {
    const r = await loadRequestByRef(String(q.reorder).toUpperCase());
    if (r && r.customerEmail === email) {
      division = r.division;
      service = r.serviceSlug || "";
      answers = { ...r.answers };
      contact = {
        ...contact,
        name: r.contact.name || contact.name,
        organisation: r.contact.organisation || contact.organisation,
        phone: r.contact.phone || contact.phone,
        city: r.city || contact.city,
      };
    }
  }
  (FORM_FIELDS[division] || []).forEach((f) => {
    const v = q?.[f.key];
    if (typeof v === "string" && v.length < 200 && (f.type !== "select" || f.options?.includes(v))) answers[f.key] = v;
  });
  return (
    <Block>
      <SectionHeading
        as="h1"
        title="Request a quote"
        lead="Tell us what you need. You receive a written quotation before any work starts."
      />
      <QuoteWizard
        account={email}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        services={services}
        initial={{ division, service, answers, contact, resume: !!q?.resume }}
        responseMinutes={settings.responseTargetMinutes}
      />
    </Block>
  );
}
