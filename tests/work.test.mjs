import test from "node:test";
import assert from "node:assert/strict";
import {
  homeShots,
  moreWork,
  publicWork,
  publishedWork,
  workFilters,
  workMonth,
  workProblem,
  workSlug,
  workUrl,
} from "../lib/core/work.js";

const S = "https://zulhacogroup.com";
const kinds = { "prints/packaging": "Packaging", "prints/event-materials": "Event materials" };
const piece = (id, x = {}) => ({
  id,
  title: id,
  division: "prints",
  images: ["https://x/1.webp"],
  published: true,
  date: 1,
  ...x,
});

test("work needs a name and a picture before it is published", () => {
  assert.match(workProblem({ title: " ", images: ["a"] }), /name/);
  assert.match(workProblem({ title: "Bags", images: [] }), /picture/);
  assert.equal(workProblem({ title: "Bags", images: ["a"] }), "");
});
test("every piece of work has its own address", () => {
  assert.equal(workSlug("Café menu & boxes!"), "cafe-menu-boxes");
  assert.equal(workSlug("Paper bags", ["paper-bags", "paper-bags-2"]), "paper-bags-3");
  assert.equal(workSlug("***"), "work");
});
test("a page of work is on its division's address, group work on the main one", () => {
  assert.equal(workUrl({ slug: "bags", division: "prints" }, S), "https://prints.zulhacogroup.com/portfolio/bags");
  assert.equal(workUrl({ slug: "open-day", division: "group" }, S), `${S}/portfolio/open-day`);
  assert.equal(workUrl({ id: "Ab1", division: "aid" }, S), "https://aid.zulhacogroup.com/portfolio/Ab1");
});
test("visitors never receive who saved it, and a service that is gone is left out", () => {
  const w = publicWork(piece("a", { createdBy: "uid", updatedBy: "uid", service: "old", client: "Noor" }), kinds);
  assert.ok(!("createdBy" in w) && !("updatedBy" in w) && !("published" in w));
  assert.deepEqual([w.service, w.kind, w.client], ["", "", "Noor"]);
});
test("only published work with a picture shows: home page ones first, then the newest", () => {
  const rows = [
    piece("old", { date: 5 }),
    piece("new", { date: 9 }),
    piece("star", { date: 2, featured: true }),
    piece("draft", { published: false }),
    piece("bare", { images: [] }),
    piece("shirt", { division: "apparel", date: 20 }),
  ];
  assert.deepEqual(
    publishedWork(rows, kinds, "prints").map((w) => w.id),
    ["star", "new", "old"]
  );
  assert.equal(publishedWork(rows, kinds).length, 4);
});
test("more work starts with the same kind", () => {
  const all = [
    publicWork(piece("a", { service: "event-materials" }), kinds),
    publicWork(piece("b", { service: "packaging" }), kinds),
    publicWork(piece("c", { service: "packaging" }), kinds),
    publicWork(piece("d", { division: "aid" }), kinds),
  ];
  assert.deepEqual(
    moreWork(all, all[2]).map((w) => w.id),
    ["b", "a"]
  );
});
test("filters appear only when there is a choice", () => {
  const order = [
    { id: "packaging", label: "Packaging" },
    { id: "event-materials", label: "Event materials" },
  ];
  assert.deepEqual(workFilters([{ service: "packaging" }], "service", order), []);
  assert.equal(workFilters([{ service: "packaging" }, { service: "event-materials" }], "service", order).length, 3);
});
test("the month is the one in Nigeria", () => {
  assert.equal(workMonth(Date.parse("2026-11-30T23:30:00Z")), "December 2026");
  assert.equal(workMonth(null), "");
});
test("a division's home page shows the work marked for it before its own pictures", () => {
  const work = [publicWork(piece("star", { featured: true })), publicWork(piece("plain"))];
  assert.deepEqual(
    homeShots(work, [{ id: "own" }]).map((x) => x.id),
    ["star", "own"]
  );
  assert.deepEqual(
    homeShots(work).map((x) => x.id),
    ["star", "plain"]
  );
});
