import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { listStaff } from "@/lib/queries";
import { normalizeStaff, visibleDivisions as divsFor } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { divisions } from "@/lib/content";
import { taskShape } from "@/lib/core/tasks-list.js";

/** Tasks page data (website page and /api/app/tasks). Returns { denied } when the person has no task access. */
export async function loadTasksPage(staff) {
  if (!["tasks:view_own", "tasks:view_all", "tasks:assign"].some((c) => can(staff, c))) return { denied: "role" };
  if (!moduleOn(await getSettings(), "tasks")) return { denied: "module" };
  const canViewAll = can(staff, "tasks:view_all"),
    vis = visibleDivisions(staff, "tasks:view_all");
  const [own, all, team] = await Promise.all([
    db().collection("tasks").where("assignedTo", "==", staff.uid).limit(300).get(),
    canViewAll ? db().collection("tasks").limit(500).get() : Promise.resolve({ docs: [] }),
    can(staff, "tasks:assign") ? listStaff() : Promise.resolve([]),
  ]);
  const map = new Map();
  [...own.docs, ...all.docs].map(snap).forEach((t) => {
    if (t.assignedTo === staff.uid || !vis || vis.includes(t.division) || t.division === "group") map.set(t.id, t);
  });
  const tasks = [...map.values()]
    .sort((a, b) => String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999")))
    .map(taskShape);
  return {
    tasks,
    staff: team
      .filter((u) => u.active !== false)
      .map((u) => ({
        uid: u.uid,
        name: u.name || u.email,
        divs: divsFor(normalizeStaff(u.uid, u, protectedUid()), "tasks:view_own", staff.map),
      }))
      .filter((u) => u.divs === null || u.divs.length),
    divisions: [...divisions.map((d) => ({ slug: d.slug, name: d.name })), { slug: "group", name: "Group (general)" }],
    me: staff.uid,
    canAssign: can(staff, "tasks:assign"),
    assignDivisions: visibleDivisions(staff, "tasks:assign"),
    canViewAll,
  };
}
