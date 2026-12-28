import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignLinks, calendarItems, broadcastTone } from "../lib/core/marketing-view.js";

test("campaign links carry the code and a channel source", () => {
  const l = campaignLinks("https://x.ng/", { code: "eid-24", channel: "Flyer or print" });
  assert.equal(l.link, "https://x.ng/?c=eid-24&utm_source=flyer-or-print&utm_campaign=eid-24");
  assert.equal(l.flyer, "https://x.ng/?c=eid-24&utm_source=flyer&utm_medium=print&utm_campaign=eid-24");
});

test("calendar lists dated posts and campaign start and end", () => {
  const items = calendarItems(
    [
      { id: "a", title: "Post A", date: "2026-12-03T10:00:00Z", published: true },
      { id: "b", title: "No date" },
    ],
    [{ id: "c1", name: "Eid", startsAt: "2026-12-01", endsAt: "" }]
  );
  assert.equal(items.length, 2);
  assert.deepEqual(
    items.map((i) => [i.date, i.label, i.badge, i.kind]),
    [
      ["2026-12-03", "Post A", "Published", "post"],
      ["2026-12-01", "Eid starts", "Campaign", "campaign"],
    ]
  );
});

test("broadcast tones", () => {
  assert.equal(broadcastTone("sent"), "success");
  assert.equal(broadcastTone("sending"), "warning");
  assert.equal(broadcastTone("draft"), "neutral");
});
