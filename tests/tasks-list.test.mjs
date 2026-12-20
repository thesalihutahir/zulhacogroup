import test from "node:test";
import assert from "node:assert/strict";
import {
  lagosToday,
  taskOverdue,
  taskProgress,
  taskSubtitle,
  taskBadge,
  taskStatusTone,
  taskShape,
} from "../lib/core/tasks-list.js";

test("task display text", () => {
  const t = taskShape({
    id: "a",
    title: "Cut flyers",
    assignedName: "Ada",
    dueDate: "2026-12-01",
    priority: "high",
    status: "doing",
    checklist: [{ done: true }, { done: false }],
  });
  assert.equal(taskProgress(t), "1/2");
  assert.equal(taskSubtitle(t), "Ada · due 2026-12-01 · 1/2");
  assert.equal(taskOverdue(t, "2026-12-20"), true);
  assert.deepEqual(taskBadge(t, "2026-12-20"), { tone: "danger", text: "Overdue" });
  assert.deepEqual(taskBadge(t, "2026-11-20"), { tone: "warning", text: "High priority" });
  assert.equal(taskOverdue({ ...t, status: "done" }, "2026-12-20"), false);
  assert.equal(taskStatusTone("doing"), "primary");
  assert.equal(taskSubtitle(taskShape({ id: "b", title: "x" })), "Unassigned");
});

test("Lagos date rolls over at 23:00 UTC", () => {
  assert.equal(lagosToday(Date.parse("2026-12-20T23:30:00Z")), "2026-12-21");
  assert.equal(lagosToday(Date.parse("2026-12-20T22:30:00Z")), "2026-12-20");
});
