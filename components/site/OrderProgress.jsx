import { Icon } from "@/components/ui/core";
import { ORDER_FLOW, ORDER_STATUS } from "@/lib/constants";

/** Shows where an order is along its division's steps. */
export default function OrderProgress({ division, status }) {
  const flow = ORDER_FLOW[division] || ORDER_FLOW.core;
  const held = status === "on_hold" || status === "cancelled";
  const cur = flow.indexOf(status);
  return (
    <ol className="grid gap-0 md:grid-flow-col md:auto-cols-fr" aria-label="Order progress">
      {flow.map((st, i) => {
        const done = !held && cur > i,
          now = !held && cur === i;
        return (
          <li
            key={st}
            className="relative flex gap-3 pb-5 last:pb-0 md:flex-col md:items-start md:gap-2 md:pb-0 md:pr-2"
            aria-current={now ? "step" : undefined}
          >
            <div className="flex flex-col items-center md:w-full md:flex-row">
              <span
                className={`z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs transition ${done ? "bg-primary text-on-primary" : now ? "bg-fg text-page ring-4 ring-primary/25" : "bg-panel text-muted"}`}
              >
                {done ? <Icon name="check" size={16} /> : i + 1}
              </span>
              {i < flow.length - 1 && (
                <span
                  className={`my-1 w-0.5 flex-1 rounded-full md:mx-1 md:my-0 md:h-0.5 md:w-auto ${done ? "bg-primary" : "bg-line"}`}
                />
              )}
            </div>
            <span className={`pt-1 text-sm md:pt-0 ${now ? "" : "text-muted"}`}>{ORDER_STATUS[st]}</span>
          </li>
        );
      })}
    </ol>
  );
}
