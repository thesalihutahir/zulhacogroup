import { json, bad, staffGuard } from "@/lib/api";
import { loadGovernance } from "@/lib/governance-page";
import { REGISTERS } from "@/lib/core/registers.js";
import { daysUntil, filingState } from "@/lib/core/reminders.js";

export const dynamic = "force-dynamic";

const FLABEL = { filed: "Filed", overdue: "Overdue", soon: "Due soon", upcoming: "Upcoming" };

/** Governance for the app: the website page's data, the definitions of the registers this person keeps
 *  (fields, columns, intro; the same ones that drive the website form), and the states the website works out
 *  in the browser (deadline status and "in N day(s)", document expiry, register entries ending soon). */
export async function GET() {
  const g = await staffGuard();
  if (g.error) return g.error;
  const v = await loadGovernance(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  const today = v.today;
  const dayLabel = (d) => {
    const n = daysUntil(d, today);
    return n < 0 ? `${-n} day(s) overdue` : n === 0 ? "today" : `in ${n} day(s)`;
  };
  const docState = (d) =>
    !d.expiresOn
      ? null
      : daysUntil(d.expiresOn, today) < 0
        ? { tone: "danger", label: "Expired" }
        : daysUntil(d.expiresOn, today) <= 60
          ? { tone: "warning", label: `Expires ${dayLabel(d.expiresOn)}` }
          : { tone: "success", label: `Valid to ${d.expiresOn}` };
  const defs = Object.fromEntries(Object.keys(v.registers).map((k) => [k, REGISTERS[k]]));
  const registers = Object.fromEntries(
    Object.entries(v.registers).map(([k, list]) => {
      const reg = REGISTERS[k];
      return [
        k,
        list.map((e) => {
          const n = reg.expires && e[reg.expires] ? daysUntil(e[reg.expires], today) : null;
          return {
            ...e,
            ended: ["ceasedOn", "releasedOn"].some((x) => reg.fields.some((f) => f.key === x) && e[x]),
            expiry:
              n === null
                ? null
                : n < 0
                  ? { tone: "danger", label: "Ended" }
                  : n <= 60
                    ? { tone: "warning", label: `Ends in ${n} day(s)` }
                    : null,
            history: (e.history || []).map((h) => ({ ...h, when: new Date(h.at).toLocaleDateString("en-NG") })),
          };
        }),
      ];
    })
  );
  return json({
    ...v,
    registers,
    defs,
    filings: v.filings.map((f) => {
      const st = filingState(f, today);
      return { ...f, state: st, stateLabel: FLABEL[st], dayLabel: dayLabel(f.dueDate) };
    }),
    docs: v.docs.map((d) => ({ ...d, docState: docState(d) })),
  });
}
