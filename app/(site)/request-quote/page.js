import QuoteWizard from "@/components/QuoteWizard";
import { AccountLogin } from "@/components/AccountAuth";
import { getServices, divisions } from "@/lib/content";
import { FORM_FIELDS } from "@/lib/forms";
import { getSettings } from "@/lib/settings";
import { getSession } from "@/lib/session";
import { loadRequestByRef } from "@/lib/api";
import { db } from "@/lib/firebase-admin";
import { customerId } from "@/lib/customers";
import { Block, SectionHeading } from "@/components/site/parts";
import { Button, Icon } from "@/components/ui/core";

export const metadata = {
  title: "Request a Quote",
  description: "Tell us what you need and receive a written quotation from Zulhaco Group.",
};
export const dynamic = "force-dynamic";

export default async function RequestQuote({ searchParams }) {
  const q = await searchParams,
    sess = await getSession();
  let division = divisions.some((d) => d.slug === q?.division) ? q.division : "";

  // Staff signed in on the public site: customers who visit or call are recorded in the admin.
  if (sess?.staff === true)
    return (
      <Block>
        <SectionHeading
          title="Recording a customer's request?"
          lead="Walk-in, phone and WhatsApp requests are recorded in the admin, so they are tracked with the customer's details and your name on them."
        />
        <Button href={`/admin/requests/new${division ? `?division=${division}` : ""}`} icon="arrow">
          Record a walk-in request
        </Button>
      </Block>
    );

  // Everyone else needs an account first. The sign-in link brings them straight back here with their choices.
  if (!sess?.email) {
    const back = `/request-quote${Object.keys(q || {}).length ? `?${new URLSearchParams(Object.entries(q).filter(([, v]) => typeof v === "string")).toString()}` : ""}`;
    return (
      <Block>
        <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <div>
            <h1 className="mb-4 !text-[clamp(2rem,5vw,3rem)]">Create an account to request a quote.</h1>
            <p className="mb-6 max-w-md text-lg text-muted">
              Your account keeps every request, quote, order, invoice and receipt in one place, so nothing is lost and
              you can follow progress any time.
            </p>
            <ul className="space-y-3 text-sm">
              {[
                ["user", "Create an account with your email and a password, or continue with Google."],
                ["list", "See and track all your requests and orders."],
                ["shield", "Only you can accept quotes and approve proofs for your orders."],
              ].map(([i, t]) => (
                <li key={t} className="flex gap-3">
                  <Icon name={i} size={20} className="mt-0.5 text-link" />
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-6 max-w-md text-sm text-muted">
              Visiting us in person or calling? Our staff can record your request for you, no account needed.
            </p>
          </div>
          <div>
            <AccountLogin
              next={back}
              startWith="signup"
              intro="Create your account or sign in. You come straight back to your quote request."
            />
          </div>
        </div>
      </Block>
    );
  }

  const email = String(sess.email).toLowerCase();
  const [allServices, settings, prof] = await Promise.all([
    getServices(),
    getSettings(),
    db().collection("customers").doc(customerId(email)).get(),
  ]);
  const services = allServices.map((x) => ({ slug: x.slug, title: x.title, division: x.division }));
  const p = prof.exists ? prof.data() : {};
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
  if (q?.reorder) {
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
        title="Tell us what you need."
        lead="You will get a reference number, and the request appears in your account straight away."
      />
      <QuoteWizard
        account={email}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        services={services}
        initial={{ division, service, answers, contact }}
        responseMinutes={settings.responseTargetMinutes}
      />
    </Block>
  );
}
