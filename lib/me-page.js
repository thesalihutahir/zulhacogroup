import { db, snap } from "@/lib/firebase-admin";
import { roleLabel } from "@/lib/core/roles.js";
import { fmtISO, fmtDate } from "@/lib/format";
import { photoOf } from "@/lib/core/avatar.js";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { getSecurity } from "@/lib/mfa";
import { ownedBy } from "@/lib/mail";
import { addressOf } from "@/lib/core/mailboxes.js";
import { requiresMfa } from "@/lib/core/totp.js";

// The person's own pages (My profile, My pay, Security): the website pages and /api/app/me/* use these.

export async function loadMyProfile(me) {
  const pd = await db().collection("hr_profiles").doc(me.uid).get(),
    p = pd.exists ? snap(pd) : {};
  let managerName = "";
  if (p.managerUid) {
    const m = await db().collection("staff").doc(p.managerUid).get();
    managerName = m.exists ? m.data().name || m.data().email : "";
  }
  const roles = me.protected
    ? ["Super Admin (protected)"]
    : [...new Set((me.assignments || []).map((a) => roleLabel(a.roleId, me.map)))];
  return {
    me: {
      name: me.name || me.email,
      email: me.email || "",
      title: me.title || "",
      companyEmail: ownedBy(me.email) || (me.mailName ? addressOf(me.mailName) : ""),
      roles,
      photo: photoOf(me),
      uploaded: !!me.photo,
    },
    profile: {
      phone: p.phone || "",
      emergencyName: p.emergencyName || "",
      emergencyPhone: p.emergencyPhone || "",
      employmentType: p.employmentType || "",
      employmentDateLabel: p.employmentDate ? fmtISO(p.employmentDate) : "",
    },
    managerName,
  };
}

/** Payslips newest first; amounts in kobo as stored. Returns null when payroll is switched off. */
export async function loadMyPay(me) {
  if (!moduleOn(await getSettings(), "payroll")) return null;
  return (await db().collection("payslips").where("uid", "==", me.uid).limit(200).get()).docs
    .map(snap)
    .sort((a, b) => b.month.localeCompare(a.month) || String(b.label).localeCompare(String(a.label)))
    .map((s) => ({
      id: s.id,
      label: s.label,
      month: s.month,
      status: s.status,
      gross: s.calc.gross,
      deductions: s.calc.totalDeductions,
      net: s.calc.net,
      paidOn: s.paidAt ? fmtDate(s.paidAt).split(",")[0] : "",
    }));
}

export async function loadSecurity(staff) {
  const [sec, settings] = await Promise.all([getSecurity(staff.uid), getSettings()]);
  return {
    enabled: !!sec?.enabled,
    recoveryLeft: (sec?.recovery || []).length,
    enrolledOn: sec?.enrolledAt ? new Date(sec.enrolledAt).toLocaleDateString("en-GB") : "",
    policy: requiresMfa(settings.require2fa, staff),
    forced: !!staff.mustEnroll,
  };
}
