import { getServices, divisions } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { getStaffSession } from "@/lib/session";
import { loadRequestByRef } from "@/lib/api";
import { accountHolder } from "@/lib/account-data";
import { db, snap } from "@/lib/firebase-admin";
import { openDivisions, requestLink } from "@/lib/core/quote-divisions.js";
import { adminUrl, divisionUrl } from "@/lib/core/division-address.js";
import { asksQuantity, choicesFor, itemKey } from "@/lib/core/request-form.js";
import { waLink } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import RequestForm from "@/components/client/RequestForm";
import { Screen } from "@/components/client/parts";
import { Button, EmptyState } from "@/components/ui/core";

export const metadata = {
  title: "Request a Quote",
  description: "Tell us what you need and receive a written quotation from Zulhaco Group.",
};
const NAME = Object.fromEntries(divisions.map((d) => [d.slug, d.name]));

/** The two-screen request (approved 27 Dec 2026). Only divisions switched on in Settings can be asked. */
export default async function RequestQuote({ searchParams }) {
  const q = await searchParams,
    asked = NAME[q?.division] ? q.division : "";
  const [sess, me, settings] = await Promise.all([getStaffSession(), accountHolder(), getSettings()]);
  const home = me ? "/account" : asked ? divisionUrl(asked) : "/";

  // Staff signed in on the public site: customers who visit or call are recorded in the admin.
  if (sess && !me)
    return (
      <Screen world={asked || "prints"}>
        <PageHead title="Request a quote" back={home} />
        <EmptyState
          icon="users"
          title="You are signed in as staff"
          action={<Button href={adminUrl(`/admin/jobs/new${asked ? `?division=${asked}` : ""}`)}>New job</Button>}
        >
          Record a customer’s job in the admin, so it carries their details and your name.
        </EmptyState>
      </Screen>
    );

  const open = openDivisions(settings);
  if (!open.length || (asked && !open.includes(asked))) {
    const wa = waLink(settings.whatsapp, `Hello Zulhaco, I'd like to ask about ${asked ? NAME[asked] : "a job"}.`);
    return (
      <Screen world={asked || "prints"}>
        <PageHead title="Request a quote" back={home} />
        <EmptyState
          icon="clock"
          title={asked ? `${NAME[asked]} is not taking requests online yet` : "We are not taking requests online today"}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button href={asked ? divisionUrl(asked, "/contact") : requestLink(settings, null).href}>
                Contact us
              </Button>
              {wa && (
                <Button href={wa} variant="outline" icon="whatsapp">
                  WhatsApp
                </Button>
              )}
            </div>
          }
        >
          Talk to us and we will help you directly.
        </EmptyState>
      </Screen>
    );
  }

  const [services, prices] = await Promise.all([
    getServices(),
    Promise.all(open.map((d) => db().collection("priceItems").where("division", "==", d).limit(500).get())),
  ]);
  const items = prices.flatMap((s) => s.docs.map(snap));
  const list = open.map((id) => ({
    id,
    name: NAME[id],
    choices: choicesFor(id, items),
    quantity: asksQuantity(id),
    key: itemKey(id),
  }));

  // What we already know: "Order again", a service page, or a link that names the product.
  const start = { division: asked || (open.length === 1 ? open[0] : ""), item: "", qty: "", notes: "", service: null };
  if (q?.reorder && me) {
    const r = await loadRequestByRef(String(q.reorder).toUpperCase());
    if (r && r.customerEmail === me.email && open.includes(r.division)) {
      const key = itemKey(r.division);
      Object.assign(start, {
        division: r.division,
        item: String(r.answers?.[key] || r.summary || r.serviceTitle || "").slice(0, 120),
        qty: String(r.answers?.quantity || "").replace(/\D/g, ""),
        notes: String(r.answers?.notes || ""),
      });
    }
  } else {
    const svc = services.find((s) => s.slug === q?.service && open.includes(s.division));
    if (svc)
      Object.assign(start, { division: svc.division, item: svc.title, service: { slug: svc.slug, title: svc.title } });
    const named = start.division && q?.[itemKey(start.division)];
    if (typeof named === "string" && named) start.item = named.slice(0, 120);
  }
  return (
    <RequestForm
      divisions={list}
      start={start}
      fresh={!!(q?.reorder || q?.service || start.item)}
      me={me && { email: me.email, name: me.name === me.email ? "" : me.name, phone: me.phone }}
      home={home}
    />
  );
}
