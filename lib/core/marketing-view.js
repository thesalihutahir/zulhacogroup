// Pure helpers shared by the Marketing pages on the website and in the app.
import { slugify } from "../format.js";

/** The trackable links of a campaign, to the page it leads to (the homepage, or the division's own): the everyday link and the one printed on flyers as a QR code. */
export const campaignLinks = (page, c) => ({
  link: `${page}?c=${c.code}&utm_source=${slugify(c.channel)}&utm_campaign=${c.code}`,
  flyer: `${page}?c=${c.code}&utm_source=flyer&utm_medium=print&utm_campaign=${c.code}`,
});

/** Calendar entries: dated posts plus each campaign's start and end. */
export function calendarItems(posts, campaigns) {
  return [
    ...posts
      .filter((p) => p.date)
      .map((p) => ({
        id: `p${p.id}`,
        kind: "post",
        date: new Date(p.date).toISOString().slice(0, 10),
        label: p.title,
        href: `/admin/content/posts/${p.id}`,
        tone: p.published ? "success" : "warning",
        badge: p.published ? "Published" : "Draft",
      })),
    ...campaigns.flatMap((c) =>
      [
        [c.startsAt, "starts"],
        [c.endsAt, "ends"],
      ]
        .filter(([d]) => d)
        .map(([d, w]) => ({
          id: `c${c.id}${w}`,
          kind: "campaign",
          date: d,
          label: `${c.name} ${w}`,
          href: "/admin/marketing/campaigns",
          tone: "info",
          badge: "Campaign",
        }))
    ),
  ];
}

/** The badge tone of a broadcast's status. */
export const broadcastTone = (s) => (s === "sent" ? "success" : s === "sending" ? "warning" : "neutral");
