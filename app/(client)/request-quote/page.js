import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getServices, divisions } from "@/lib/content";
import { getSettings } from "@/lib/settings";
import { getStaffSession } from "@/lib/session";
import { loadRequestByRef } from "@/lib/api";
import { accountHolder } from "@/lib/account-data";
import { db, snap } from "@/lib/firebase-admin";
import { openDivisions, requestLink } from "@/lib/core/quote-divisions.js";
import {
  adminUrl,
  divisionOfHost,
  divisionUrl,
  hasDivisionAddresses,
  isOurHost,
  mainUrl,
  quoteUrl,
} from "@/lib/core/division-address.js";
import { asksQuantity, choicesFor, itemKey } from "@/lib/core/request-form.js";
import { waLink } from "@/lib/format";
import { divisionMeta, groupMeta } from "@/lib/seo";
import PageHead from "@/components/shell/PageHead";
import RequestForm from "@/components/client/RequestForm";
import { Screen } from "@/components/client/parts";
import { Button, EmptyState } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";
import { DIVISION_ICON } from "@/components/site/web";

export async function generateMetadata() {
  const h = await headers(),
    slug = divisionOfHost(h.get("x-forwarded-host") || h.get("host") || ""),
    d = divisions.find((x) => x.slug === slug);
  const m = {
    title: `Request a Quote | ${d?.name || "Zulhaco Group"}`,
    description: `Tell us what you need and get a written quote from ${d?.name || "Zulhaco Group"} in Kaduna, Nigeria.`,
  };
  // Not taking requests yet: nothing there for someone searching.
  return d
    ? divisionMeta(d, "/request-quote", { ...m, index: openDivisions(await getSettings()).includes(slug) })
    : groupMeta("/request-quote", m);
}
const NAME = Object.fromEntries(divisions.map((d) => [d.slug, d.name]));

/** The two-screen request (approved 27 Dec 2026). Each division has its own, on its own address (founders, 28 Dec
 *  2026): prints.zulhacogroup.com/request-quote. On the main address this page leads to the right one, or lets the
 *  customer choose. Only divisions switched on in Settings can be asked. */
export default async function RequestQuote({ searchParams }) {
  const q = await searchParams,
    h = await headers(),
    host = h.get("x-forwarded-host") || h.get("host") || "",
    here = divisionOfHost(host);
  const [sess, me, settings] = await Promise.all([getStaffSession(), accountHolder(), getSettings()]);
  const open = openDivisions(settings);
  const again = q?.reorder && me ? await loadRequestByRef(String(q.reorder).toUpperCase()) : null,
    before = again && again.customerEmail === me.email && NAME[again.division] ? again : null;
  const services = q?.service ? await getServices() : [],
    asked =
      here ||
      (NAME[q?.division] && q.division) ||
      before?.division ||
      services.find((s) => s.slug === q?.service)?.division ||
      (open.length === 1 ? open[0] : "");
  if (asked && !here && isOurHost(host) && hasDivisionAddresses())
    redirect(quoteUrl(asked, new URLSearchParams(Object.entries(q || {}).filter(([, v]) => typeof v === "string"))));
  const home = me ? mainUrl("/account") : asked ? divisionUrl(asked) : "/";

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

  if (!asked)
    return (
      <Screen world="group">
        <PageHead title="Request a quote" sub="What kind of work do you need?" back={home} />
        <Items label="Divisions">
          {open.map((d) => (
            <Item
              key={d}
              href={isOurHost(host) ? quoteUrl(d) : `/request-quote?division=${d}`}
              icon={DIVISION_ICON[d]}
              title={NAME[d]}
            />
          ))}
        </Items>
      </Screen>
    );

  const prices = await db().collection("priceItems").where("division", "==", asked).limit(500).get();
  const division = {
    id: asked,
    name: NAME[asked],
    choices: choicesFor(asked, prices.docs.map(snap)),
    quantity: asksQuantity(asked),
    key: itemKey(asked),
  };

  // What we already know: "Order again", a service page, or a link that names the product.
  const start = { item: "", qty: "", notes: "", service: null },
    key = itemKey(asked);
  if (before?.division === asked)
    Object.assign(start, {
      item: String(before.answers?.[key] || before.summary || before.serviceTitle || "").slice(0, 120),
      qty: String(before.answers?.quantity || "").replace(/\D/g, ""),
      notes: String(before.answers?.notes || ""),
    });
  else {
    const svc = services.find((s) => s.slug === q?.service && s.division === asked);
    if (svc) Object.assign(start, { item: svc.title, service: { slug: svc.slug, title: svc.title } });
    if (typeof q?.[key] === "string" && q[key]) start.item = q[key].slice(0, 120);
  }
  return (
    <RequestForm
      division={division}
      start={start}
      fresh={!!(q?.reorder || q?.service || start.item)}
      me={me && { email: me.email, name: me.name === me.email ? "" : me.name, phone: me.phone }}
      home={home}
    />
  );
}
