// Shared by the Tasks page (website) and /api/app/tasks so both show tasks the same way.

export const TASK_COLUMNS = [
  { id: "todo", label: "To do" },
  { id: "doing", label: "In progress" },
  { id: "done", label: "Done" },
];
export const TASK_PRIORITY = { low: "Low", normal: "Normal", high: "High" };

/** Lagos date (UTC+1) as YYYY-MM-DD. */
export const lagosToday = (now = Date.now()) => new Date(now + 3600000).toISOString().slice(0, 10);

export const taskOverdue = (t, today) => t.status !== "done" && !!t.dueDate && t.dueDate < today;

/** "2/5" when the task has a checklist. */
export const taskProgress = (t) =>
  t.checklist?.length ? `${t.checklist.filter((c) => c.done).length}/${t.checklist.length}` : "";

/** The line under a task's title: who, when it is due, checklist progress. */
export const taskSubtitle = (t) =>
  `${t.assignedName || "Unassigned"}${t.dueDate ? ` · due ${t.dueDate}` : ""}${taskProgress(t) ? ` · ${taskProgress(t)}` : ""}`;

/** Board badge: Overdue beats High priority. */
export const taskBadge = (t, today) =>
  taskOverdue(t, today)
    ? { tone: "danger", text: "Overdue" }
    : t.priority === "high"
      ? { tone: "warning", text: "High priority" }
      : null;

export const taskStatusTone = (s) => (s === "done" ? "success" : s === "doing" ? "primary" : "neutral");

/** A stored task trimmed to what the screens use. */
export function taskShape(t) {
  return {
    id: t.id,
    title: t.title,
    description: t.description || "",
    division: t.division,
    assignedTo: t.assignedTo || null,
    assignedName: t.assignedName || "",
    dueDate: t.dueDate || "",
    priority: t.priority || "normal",
    status: t.status || "todo",
    checklist: t.checklist || [],
    related: t.related || null,
  };
}
