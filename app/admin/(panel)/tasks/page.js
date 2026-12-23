import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadTasksPage } from "@/lib/tasks-page";
import TasksView from "@/components/admin/TasksView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks" };
export default async function Tasks({ searchParams }) {
  const staff = await requireStaff();
  const d = await loadTasksPage(staff);
  if (d.denied) redirect(d.denied === "role" ? "/admin?denied=1" : "/admin");
  const q = await searchParams;
  const initialRef = q?.ref && q?.type ? { type: q.type, id: String(q.id || ""), ref: String(q.ref) } : null;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Tasks</h1>
        <p className="text-muted">Assign work, track due dates and tick off checklists.</p>
      </div>
      <TasksView
        tasks={d.tasks}
        staff={d.staff}
        divisions={d.divisions}
        me={d.me}
        canAssign={d.canAssign}
        assignDivisions={d.assignDivisions}
        canViewAll={d.canViewAll}
        initialRef={initialRef}
      />
    </div>
  );
}
