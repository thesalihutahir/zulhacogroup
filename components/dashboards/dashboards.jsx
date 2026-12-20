import Link from "next/link";
import site from "@/lib/site.json";
import { Badge, Icon } from "@/components/ui/core";
import { Panel, Stat, Bars, BarList, Grid, Row } from "./widgets";
import { naira } from "@/lib/format";
import ActivityList from "@/components/admin/ActivityList";
import { homeBlocks } from "@/lib/core/home-blocks.js";

const DIV = Object.fromEntries([
  ...site.divisions.map((d) => [d.slug, d.name.replace("Zulhaco ", "")]),
  ["group", "General"],
]);
const TONE_TEXT = { danger: "text-danger-fg", warning: "text-warning-fg", muted: "text-muted" };

/** The one hero card on Today: what is late or waiting on a decision, each linking to the list. */
function NeedsAttention({ items }) {
  const live = items.filter((i) => i.n > 0);
  return (
    <section className="rounded-hero bg-band p-5 text-on-band shadow-md sm:p-6">
      <p className="flex items-center gap-2 text-sm text-on-band/75">
        <Icon name="bell" size={16} />
        Needs attention
      </p>
      {live.length ? (
        <ul className="mt-3 divide-y divide-on-band/15">
          {live.map((i) => (
            <li key={i.label}>
              <Link
                href={i.href}
                className="flex min-h-[48px] items-center justify-between gap-3 py-2 text-on-band no-underline"
              >
                <span>{i.label}</span>
                <span className="flex items-center gap-2 text-lg font-semibold tabular-nums">
                  {i.n}
                  <Icon name="right" size={16} className="opacity-70" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xl font-semibold">Nothing is late. Good work.</p>
      )}
    </section>
  );
}

function BlockRow({ r }) {
  const right = r.right || {};
  return (
    <Row>
      <span className={r.label && !r.text ? "truncate" : undefined}>
        {r.href ? (
          <Link href={r.href} className="underline">
            {r.ref}
          </Link>
        ) : (
          r.ref || r.label
        )}
        {r.text ? <span className="ml-2 text-muted">{r.text}</span> : null}
      </span>
      {right.badge ? (
        <Badge tone={right.badge.tone}>{right.badge.label}</Badge>
      ) : right.value !== undefined ? (
        <span className="text-right">
          {right.value}
          {right.sub && <span className="block text-xs text-muted">{right.sub}</span>}
        </span>
      ) : (
        <span className={TONE_TEXT[right.tone] || ""}>{right.text}</span>
      )}
    </Row>
  );
}

function PanelBody({ body }) {
  if (body.kind === "bars") return <Bars total={body.total} recent={body.recent} before={body.before} />;
  if (body.kind === "list")
    return <BarList rows={body.rows} format={body.format === "naira" ? naira : undefined} empty={body.empty} />;
  if (body.kind === "activity") return <ActivityList rows={body.rows} />;
  if (!body.rows.length) return <p className="text-sm text-muted">{body.empty}</p>;
  return (
    <>
      {body.big && <p className="mb-3 text-2xl">{body.big}</p>}
      {body.rows.map((r, i) => (
        <BlockRow key={`${r.ref || r.label}-${i}`} r={r} />
      ))}
    </>
  );
}

const SPAN = { 2: "lg:col-span-2", 3: "lg:col-span-3" };

/** One dashboard from its blocks (lib/core/home-blocks.js, also served to the Android app). */
function Dash({ blocks, menu, figures, cols, wide = false }) {
  return (
    <div className="space-y-4">
      {blocks.attention && <NeedsAttention items={blocks.attention} />}
      <Grid arrange={figures} cols={cols}>
        {blocks.figures.map((f) => (
          <Stat key={f.label} {...f} tone={f.tone || ""} format={f.format || "number"} />
        ))}
      </Grid>
      {menu}
      <div className={wide ? "grid gap-5 lg:grid-cols-2" : "grid gap-4 lg:grid-cols-3"}>
        {blocks.panels.map((p) => (
          <Panel
            key={p.title}
            title={p.title}
            className={SPAN[p.span] || ""}
            action={
              p.badge ? (
                <Badge tone={p.badge.tone}>{p.badge.label}</Badge>
              ) : p.action ? (
                <Link href={p.action.href} className="text-sm underline">
                  {p.action.label}
                </Link>
              ) : undefined
            }
          >
            <PanelBody body={p.body} />
            {p.note && <p className="mt-3 text-sm text-muted">{p.note}</p>}
          </Panel>
        ))}
      </div>
    </div>
  );
}

export const GroupDash = ({ data, menu, figures }) => (
  <Dash blocks={homeBlocks("group", data, DIV)} menu={menu} figures={figures} cols="grid-cols-2 xl:grid-cols-4" />
);
export const FinanceDash = ({ data, menu, figures }) => (
  <Dash blocks={homeBlocks("finance", data, DIV)} menu={menu} figures={figures} />
);
export const DivisionDash = ({ data, menu, figures, slug }) => (
  <div data-world={slug}>
    <Dash blocks={homeBlocks(`division:${slug}`, data, DIV)} menu={menu} figures={figures} />
  </div>
);
export const QueueDash = ({ data, menu, figures, staff }) => (
  <Dash
    blocks={homeBlocks("queue", data, DIV, staff.uid)}
    menu={menu}
    figures={figures}
    cols="grid-cols-2 sm:grid-cols-3"
    wide
  />
);
export const MyWorkDash = ({ data, menu, figures, staff }) => (
  <Dash
    blocks={homeBlocks("mywork", data, DIV, staff.uid)}
    menu={menu}
    figures={figures}
    cols="grid-cols-2 sm:grid-cols-3"
    wide
  />
);
export const SystemDash = ({ data, menu, figures }) => (
  <Dash blocks={homeBlocks("system", data, DIV)} menu={menu} figures={figures} wide />
);

/** Tells people when a dashboard figure may be incomplete, instead of quietly showing zeros. */
export function DashNotes({ notes = [] }) {
  if (!notes.length) return null;
  const errs = notes.filter((n) => n.kind === "error"),
    lim = notes.filter((n) => n.kind === "limit");
  return (
    <div role="status" className="mb-4 rounded-card bg-warning-bg p-4 text-sm text-warning-fg">
      {errs.length > 0 && (
        <p>
          Some figures could not be loaded ({errs.map((n) => n.label).join(", ")}). Refresh the page; if it continues,
          check System health.
        </p>
      )}
      {lim.length > 0 && (
        <p>
          Counts use the most recent {lim[0].limit} records of: {lim.map((n) => n.label).join(", ")}. Older records are
          not included.
        </p>
      )}
    </div>
  );
}
