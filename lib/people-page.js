import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { listStaff } from "@/lib/queries";
import { normalizeStaff, roleLabel } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { balance } from "@/lib/core/leave.js";
import { APP_STAGES, JOB_TYPES } from "@/lib/constants";

const divisionList = () => divisions.map((d) => ({ slug: d.slug, name: d.name }));

/** The team directory. Returns { denied } without hr:staff_view, { off } when People is switched off. */
export async function loadPeople(me) {
  if (!can(me, "hr:staff_view")) return { denied: true };
  if (!moduleOn(await getSettings(), "people")) return { off: true };
  const vis = visibleDivisions(me, "hr:staff_view"),
    canEdit = can(me, "hr:staff_edit");
  const [staff, profs] = await Promise.all([listStaff(), db().collection("hr_profiles").limit(500).get()]);
  const prof = Object.fromEntries(profs.docs.map((d) => [d.id, snap(d)]));
  const people = staff
    .map((d) => normalizeStaff(d.uid, d, protectedUid()))
    .filter(
      (u) => !vis || (u.assignments || []).some((a) => (a.divisions || []).some((x) => vis.includes(x) || x === "*"))
    )
    .map((u) => {
      const p = prof[u.uid] || {};
      return {
        uid: u.uid,
        name: u.name || "",
        email: u.email || "",
        title: u.title || "",
        photo: u.photo || u.googlePhoto || null,
        active: u.active,
        protected: !!u.protected,
        roles: [...new Set((u.assignments || []).map((a) => roleLabel(a.roleId, me.map)))],
        divisions: [...new Set((u.assignments || []).flatMap((a) => a.divisions || []))],
        profile: {
          phone: p.phone || "",
          employmentDate: p.employmentDate || "",
          employmentType: p.employmentType || "",
          managerUid: p.managerUid || "",
          ...(canEdit
            ? { emergencyName: p.emergencyName || "", emergencyPhone: p.emergencyPhone || "", notes: p.notes || "" }
            : {}),
        },
      };
    });
  return { people, divisions: divisionList(), canEdit };
}

/** Leave: my requests and balances, my team's requests (approvers), and approved leave for the calendar. */
export async function loadLeave(me) {
  const settings = await getSettings();
  if (!moduleOn(settings, "people")) return { off: true };
  const canApprove = can(me, "hr:leave_approve"),
    vis = visibleDivisions(me, "hr:leave_approve");
  const [own, all] = await Promise.all([
    db().collection("leave").where("uid", "==", me.uid).limit(200).get(),
    canApprove ? db().collection("leave").limit(500).get() : Promise.resolve({ docs: [] }),
  ]);
  const mine = own.docs.map(snap).sort((a, b) => b.start.localeCompare(a.start));
  const team = all.docs
    .map(snap)
    .filter(
      (l) =>
        l.uid !== me.uid &&
        (!vis || (l.divisions || []).some((d) => vis.includes(d)) || (!(l.divisions || []).length && vis === null))
    )
    .sort((a, b) => b.start.localeCompare(a.start));
  const year = new Date().getFullYear();
  const balances = (settings.leaveTypes || []).map((t) => ({
    id: t.id,
    label: t.label,
    total: t.daysPerYear,
    left: balance(t, mine, year),
  }));
  const calendar = [...mine, ...team]
    .filter((l) => l.status === "approved")
    .flatMap((l) => {
      const out = [];
      let d = new Date(`${l.start}T12:00:00Z`);
      const e = new Date(`${l.end}T12:00:00Z`);
      for (let i = 0; d <= e && i < 92; i++, d = new Date(d.getTime() + 86400000))
        out.push({
          id: `${l.id}-${i}`,
          date: d.toISOString().slice(0, 10),
          label: `${l.name}: ${l.typeLabel}`,
          href: "/admin/leave",
          tone: "success",
          badge: "Leave",
          kind: "leave",
        });
      return out;
    });
  const row = (l) => ({
    id: l.id,
    name: l.name,
    typeLabel: l.typeLabel,
    start: l.start,
    end: l.end,
    days: l.days,
    status: l.status,
  });
  return {
    mine: mine.map(row),
    team: team.map(row),
    types: (settings.leaveTypes || []).map((t) => ({ id: t.id, label: t.label })),
    balances,
    canApprove,
    calendar,
  };
}

/** Recruitment: jobs and applications with their CVs. Returns { denied } or { off }. */
export async function loadRecruitment(me) {
  if (!can(me, "hr:recruitment")) return { denied: true };
  if (!moduleOn(await getSettings(), "recruitment")) return { off: true };
  const [js, as, fs] = await Promise.all([
    db().collection("jobs").limit(200).get(),
    db().collection("applications").orderBy("createdAt", "desc").limit(400).get(),
    db().collection("files").where("kind", "==", "application").limit(800).get(),
  ]);
  const files = {};
  fs.docs.map(snap).forEach((f) => {
    (files[f.requestId] ||= []).push({ id: f.id, name: f.name, status: f.status });
  });
  const jobs = js.docs
    .map(snap)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .map((j) => ({
      id: j.id,
      title: j.title,
      division: j.division,
      type: j.type,
      location: j.location || "",
      summary: j.summary || "",
      description: j.description || "",
      requirements: j.requirements || "",
      closingDate: j.closingDate || "",
      published: !!j.published,
    }));
  const apps = as.docs.map(snap).map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    phone: a.phone,
    cover: a.cover || "",
    jobId: a.jobId,
    jobTitle: a.jobTitle,
    stage: a.stage,
    createdMs: a.createdMs,
    notes: a.notes || [],
    files: files[a.id] || [],
  }));
  return { jobs, apps, divisions: divisionList(), stages: APP_STAGES, jobTypes: JOB_TYPES };
}
