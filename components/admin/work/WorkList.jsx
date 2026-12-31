import PageHead from "@/components/shell/PageHead";
import { Button, EmptyState } from "@/components/ui/core";
import { FilterChips } from "@/components/ui/app";
import { DIVISION_IDS } from "@/lib/core/quote-divisions.js";
import WorkTile from "./WorkTile";

const PATH = "/admin/content/portfolio";
const SHOW = [
  ["", "All", () => true],
  ["live", "On the website", (r) => r.published],
  ["drafts", "Drafts", (r) => !r.published],
];

/** Settings > Website > Our work: every finished piece of work as a picture card, each with its website switch. */
export default function WorkList({ rows, query = {} }) {
  const show = SHOW.some(([id]) => id === query.show) ? query.show : "",
    worlds = [...DIVISION_IDS, "group"].filter((d) => rows.some((r) => r.world === d)),
    world = worlds.includes(query.division) ? query.division : "";
  const link = (s, d) => {
    const q = new URLSearchParams({ ...(s ? { show: s } : {}), ...(d ? { division: d } : {}) }).toString();
    return q ? `${PATH}?${q}` : PATH;
  };
  const here = rows.filter((r) => !world || r.world === world),
    shown = here.filter(SHOW.find(([id]) => id === show)[2]);
  return (
    <div className="space-y-5">
      <PageHead
        title="Our work"
        sub="Finished work customers see on the website."
        action={
          <Button href={`${PATH}/new`} icon="plus">
            Add work
          </Button>
        }
      />
      {rows.length > 0 && (
        <div className="space-y-2.5">
          <FilterChips
            label="Show"
            items={SHOW.map(([id, label, is]) => ({
              href: link(id, world),
              label,
              active: id === show,
              count: here.filter(is).length,
            }))}
          />
          {worlds.length > 1 && (
            <FilterChips
              label="Division"
              items={[
                { href: link(show, ""), label: "Every division", active: !world },
                ...worlds.map((d) => ({
                  href: link(show, d),
                  label: rows.find((r) => r.world === d).division.replace("Zulhaco ", ""),
                  active: d === world,
                })),
              ]}
            />
          )}
        </div>
      )}
      {shown.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => (
            <WorkTile key={r.id} r={r} href={`${PATH}/${r.id}`} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon="image"
          title={rows.length ? "Nothing here" : "No finished work yet"}
          action={
            rows.length ? null : (
              <Button href={`${PATH}/new`} icon="plus">
                Add work
              </Button>
            )
          }
        >
          {rows.length
            ? "No work matches what you chose above."
            : "Add pictures of a job you finished. It shows on the website when you publish it."}
        </EmptyState>
      )}
    </div>
  );
}
