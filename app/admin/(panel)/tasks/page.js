import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { listStaff } from "@/lib/queries";
import { normalizeStaff, visibleDivisions as divsFor } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { divisions } from "@/lib/content";
import TasksView from "@/components/admin/TasksView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks" };
export default async function Tasks({ searchParams }) {
  const staff = await requireStaff();
  if (!["tasks:view_own", "tasks:view_all", "tasks:assign"].some((c) => can(staff, c))) redirect("/admin?denied=1");
  if (!moduleOn(await getSettings(), "tasks")) redirect("/admin");
  const q = await searchParams;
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
    .map((t) => ({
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
    }));
  const av = visibleDivisions(staff, "tasks:assign");
  const initialRef = q?.ref && q?.type ? { type: q.type, id: String(q.id || ""), ref: String(q.ref) } : null;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Tasks</h1>
        <p className="text-muted">Assign work, track due dates and tick off checklists.</p>
      </div>
      <TasksView
        tasks={tasks}
        staff={team
          .filter((u) => u.active !== false)
          .map((u) => ({
            uid: u.uid,
            name: u.name || u.email,
            divs: divsFor(normalizeStaff(u.uid, u, protectedUid()), "tasks:view_own", staff.map),
          }))
          .filter((u) => u.divs === null || u.divs.length)}
        divisions={[
          ...divisions.map((d) => ({ slug: d.slug, name: d.name })),
          { slug: "group", name: "Group (general)" },
        ]}
        me={staff.uid}
        canAssign={can(staff, "tasks:assign")}
        assignDivisions={av}
        canViewAll={canViewAll}
        initialRef={initialRef}
      />
    </div>
  );
}
