import { cronAuthorized } from "@/lib/cron";
import { freshStart } from "@/lib/clearing";
import { json, bad } from "@/lib/api";
import { notifyCapability } from "@/lib/notify";
import { prepareMonth, preparedBooks, lagosToday, isMonthEnd } from "@/lib/books";
export const maxDuration = 60;

const prev = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
};

// Runs every night at 23:30 Lagos time. On the last day of a month it prepares that month's books.
// If a month end was missed (the job did not run), it catches up the month before on the next run.
export async function GET(req) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  const today = lagosToday(),
    month = today.slice(0, 7),
    done = [];
  const lagosHour = new Date(Date.now() + 3600000).getUTCHours();
  if (isMonthEnd(today)) {
    // Only late in the evening, and once: schedulers may call this every few minutes.
    const have = await preparedBooks(month, "group");
    if (lagosHour >= 23 && !(have && lagosToday(have.preparedMs) === today))
      done.push({ month, scopes: await prepareMonth(month) });
  } else if (
    prev(month) >= lagosToday((await freshStart()) || 0).slice(0, 7) &&
    !(await preparedBooks(prev(month), "group"))
  )
    done.push({ month: prev(month), scopes: await prepareMonth(prev(month), "Automatic, caught up") });
  for (const d of done)
    await notifyCapability("finance:reports_view", null, {
      title: `Monthly books ready: ${d.month}`,
      body: d.scopes.every((s) => s.balanced) ? "All books balance." : "Check: a trial balance does not balance.",
      href: `/admin/finance/books/month?month=${d.month}`,
      type: "finance",
    });
  return json({ ok: true, done });
}
