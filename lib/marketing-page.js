import { listRequests, listOrders } from "@/lib/queries";
import { loadCampaigns, loadTestimonials, loadPosts, loadBroadcasts, seoIssues, recipients } from "@/lib/marketing";
import { attributionStats, DAY } from "@/lib/core/metrics.js";
import { campaignLinks, calendarItems } from "@/lib/core/marketing-view.js";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { siteUrl } from "@/lib/api";
import { divisionUrl } from "@/lib/core/division-address.js";
import { DIVISION_SLUGS } from "@/lib/world";
import { dayMonth } from "@/lib/core/client-view.js";
import { naira } from "@/lib/format";

/** Tabs a person may use inside the Marketing hub. null when the module is off. */
export async function marketingTabs(staff) {
  if (!moduleOn(await getSettings(), "marketing")) return null;
  return [
    { id: "overview", label: "Overview", href: "/admin/marketing", ok: can(staff, "marketing:view") },
    { id: "campaigns", label: "Campaigns", href: "/admin/marketing/campaigns", ok: can(staff, "marketing:campaigns") },
    {
      id: "testimonials",
      label: "Feedback",
      href: "/admin/customers/feedback",
      ok: can(staff, "marketing:testimonials"),
    },
    { id: "calendar", label: "Content calendar", href: "/admin/marketing/calendar", ok: can(staff, "marketing:view") },
    { id: "seo", label: "SEO health", href: "/admin/marketing/seo", ok: can(staff, "marketing:seo") },
    {
      id: "broadcasts",
      label: "Broadcasts",
      href: "/admin/marketing/broadcasts",
      ok: can(staff, "marketing:broadcast"),
    },
  ]
    .filter((t) => t.ok)
    .map(({ ok: _ok, ...t }) => t);
}

const byKey = (rows) => Object.fromEntries(rows.map((x) => [x.key, x]));

/** Marketing overview: four figures, lead sources and campaign results. */
export async function loadMarketingOverview(staff) {
  const now = Date.now();
  const [requests, orders, campaigns, testimonials, posts, issues] = await Promise.all([
    listRequests(staff, 400),
    listOrders(staff, 400).catch(() => []),
    loadCampaigns(),
    loadTestimonials(),
    loadPosts(),
    can(staff, "marketing:seo") ? seoIssues() : Promise.resolve([]),
  ]);
  const recent = requests.filter((r) => (r.createdMs || 0) > now - 30 * DAY);
  const bySource = attributionStats(recent, orders, (r) => r.attribution?.source || "unknown");
  const byCode = byKey(attributionStats(requests, orders, (r) => r.attribution?.code));
  const tracked = recent.filter((r) => r.attribution?.source && r.attribution.source !== "direct").length;
  const monthStart = new Date(now + 3600000).toISOString().slice(0, 8) + "01";
  const published = posts.filter(
    (p) => p.published && new Date(p.date || 0).toISOString().slice(0, 10) >= monthStart
  ).length;
  const waiting = testimonials.filter((t) => t.status === "pending").length;
  return {
    stats: [
      { key: "requests", label: "Requests, last 30 days", value: recent.length, icon: "list" },
      { key: "tracked", label: "From a tracked source", value: tracked, icon: "megaphone", hint: "Not “direct”" },
      { key: "feedback", label: "Feedback waiting", value: waiting, icon: "star", tone: waiting ? "warning" : "" },
      {
        key: "seo",
        label: "SEO issues",
        value: issues.length,
        icon: "search",
        tone: issues.length ? "warning" : "",
        hint: `${published} posts published this month`,
      },
    ],
    sources: bySource.map((x) => ({ ...x, id: x.key, valueText: naira(x.value) })),
    campaigns: campaigns.map((c) => {
      const s = byCode[c.code] || {};
      const value = s.value || 0;
      return {
        id: c.code,
        name: c.name,
        channel: c.channel,
        requests: s.requests || 0,
        won: s.won || 0,
        value,
        valueText: naira(value),
      };
    }),
  };
}

/** Campaigns the person can see, with results and trackable links. */
export async function loadCampaignsView(staff) {
  const [requests, orders, all] = await Promise.all([
    listRequests(staff, 400),
    listOrders(staff, 400).catch(() => []),
    loadCampaigns(),
  ]);
  const vis = visibleDivisions(staff, "marketing:campaigns");
  const stats = byKey(attributionStats(requests, orders, (r) => r.attribution?.code));
  const home = (d) => new URL(DIVISION_SLUGS.includes(d) ? divisionUrl(d) : "/", siteUrl()).href;
  const campaigns = all
    .filter((c) => !vis || vis.includes(c.division) || c.division === "group")
    .map((c) => {
      const code = c.code || c.id,
        s = stats[code] || {};
      return {
        code,
        name: c.name,
        division: c.division,
        channel: c.channel,
        startsAt: c.startsAt || "",
        endsAt: c.endsAt || "",
        notes: c.notes || "",
        active: c.active !== false,
        requests: s.requests || 0,
        won: s.won || 0,
        value: s.value || 0,
        valueText: naira(s.value || 0),
        ...campaignLinks(home(c.division), { code, channel: c.channel }),
      };
    });
  return {
    campaigns,
    divisions: divisions.filter((d) => !vis || vis.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name })),
    canEdit: can(staff, "marketing:campaigns"),
  };
}

const FEEDBACK = {
  pending: ["Waiting", "warning"],
  approved: ["On the website", "success"],
  rejected: ["Private", "neutral"],
};
/** Feedback on the divisions whose customers this person may see. */
async function feedbackFor(staff) {
  const vis = visibleDivisions(staff, "customers:view");
  return (await loadTestimonials()).filter((t) => !vis || vis.includes(t.division));
}
/** How many are still to look at, for the Customers screen. */
export const feedbackWaiting = async (staff) => (await feedbackFor(staff)).filter((t) => t.status === "pending").length;

/** What customers said after their job, newest first. Everyone who sees customers reads it; only who may approve
 *  testimonials puts it on the website. */
export async function loadFeedback(staff) {
  const canEdit = can(staff, "marketing:testimonials"),
    names = Object.fromEntries(divisions.map((d) => [d.slug, d.name]));
  const items = (await feedbackFor(staff))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((t) => ({
      id: t.id,
      ref: t.ref,
      job: can(staff, "requests:view", t.division) ? t.requestId || t.id : null,
      division: t.division,
      rating: t.rating,
      text: t.text,
      name: t.name || "",
      status: t.status,
      statusLabel: FEEDBACK[t.status]?.[0] || t.status,
      tone: FEEDBACK[t.status]?.[1] || "neutral",
      about: [t.name || "Asked us not to show their name", names[t.division], t.createdAt && dayMonth(t.createdAt)]
        .filter(Boolean)
        .join(", "),
    }));
  return {
    items,
    canEdit,
    sub: canEdit ? "The website shows only what you choose" : "The CEO or CMO chooses what the website shows",
  };
}

/** Posts and campaigns by date. */
export async function loadCalendar() {
  const [posts, campaigns] = await Promise.all([loadPosts(), loadCampaigns()]);
  return { items: calendarItems(posts, campaigns) };
}

/** Published items that would look weak in search results. */
const SEO_LABEL = { services: "Service", posts: "Insight", portfolio: "Portfolio" };
export const loadSeo = async () => ({
  issues: (await seoIssues()).map((i) => ({
    ...i,
    label: SEO_LABEL[i.type],
    href: `/admin/content/${i.type}/${i.id}`,
  })),
});

/** Broadcast drafts and sends, and how many customers agreed to receive them. */
export async function loadBroadcastsView() {
  const [list, audience] = await Promise.all([loadBroadcasts(), recipients()]);
  return {
    audience: audience.length,
    items: list
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((b) => ({
        id: b.id,
        subject: b.subject,
        body: b.body,
        status: b.status,
        sent: b.sent || 0,
        total: b.total || 0,
        sentAt: b.sentAt || null,
      })),
  };
}
