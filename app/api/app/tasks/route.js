import { json, bad, staffGuard } from "@/lib/api";
import { loadTasksPage } from "@/lib/tasks-page";
import {
  TASK_COLUMNS,
  TASK_PRIORITY,
  lagosToday,
  taskOverdue,
  taskProgress,
  taskSubtitle,
  taskBadge,
  taskStatusTone,
} from "@/lib/core/tasks-list.js";

export const dynamic = "force-dynamic";

/** The Tasks page for the app: same tasks, people and rights as the website, with display text ready. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const d = await loadTasksPage(g.staff);
  if (d.denied) return bad("Tasks are not available to you", 403);
  const today = lagosToday();
  const label = Object.fromEntries(TASK_COLUMNS.map((c) => [c.id, c.label]));
  return json({
    ...d,
    items: d.tasks.map((t) => ({
      ...t,
      mine: t.assignedTo === d.me,
      overdue: taskOverdue(t, today),
      progress: taskProgress(t),
      subtitle: taskSubtitle(t),
      badge: taskBadge(t, today),
      statusLabel: label[t.status] || t.status,
      statusTone: taskStatusTone(t.status),
      priorityLabel: TASK_PRIORITY[t.priority] || t.priority,
      canEdit: d.canAssign && (d.assignDivisions === null || d.assignDivisions.includes(t.division)),
    })),
    tasks: undefined,
    columns: TASK_COLUMNS,
    priorities: Object.entries(TASK_PRIORITY).map(([value, label]) => ({ value, label })),
  });
}
