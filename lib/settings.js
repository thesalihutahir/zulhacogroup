import "server-only";
import { memo } from "./memo";
import { db, ser, firebaseReady } from "./firebase-admin";
import site from "./site.json";
import { DEFAULT_SCHEDULE } from "./hours";

export const DEFAULT_SETTINGS = {
  phones: site.company.phones,
  email: site.company.email,
  address: site.company.address,
  hoursText: site.company.hours,
  schedule: DEFAULT_SCHEDULE,
  notifyEmails: [site.company.email],
  divisionEmails: {},
  quoteTier1Limit: 50000000,
  // Automatic pricing rules, edited on the Pricing page. Anything not saved there uses DEFAULT_PRICING_RULES
  // (lib/core/pricing.js): the directors' draft rules.
  pricingRules: {},
  // Who approves spending, by amount (directors' draft rules; lib/core/approvals.js). Editable in Settings.
  spendLimits: { eitherDirectorUpTo: 50000, cfoUpTo: 250000, staffUpTo: 0 },
  // The money cards warn when the total is under this many naira. 0: no warning.
  lowMoneyBelow: 0,
  allowSelfApproval: false,
  donationsEnabled: false,
  // Emails to the shared addresses also go to their Gmail (live/mail.js).
  mailCopies: false,
  responseTargetMinutes: 30,
  warnAfterMinutes: 15,
  whatsapp: site.company.phones[0],
  require2fa: "off",
  payments: {
    methods: { transfer: true, ussd: true, card: true, account: false, bank: false, googlePay: false },
    useSubaccounts: false,
    feeBearer: "account",
    subaccounts: {},
  },
  vatRate: 0,
  vatNumber: "",
  bankDetails: [],
  depositPercent: null,
  ledgerLockedThrough: "",
  social: {},
  modules: {
    tasks: true,
    targets: true,
    reports: true,
    marketing: true,
    expenses: true,
    inventory: true,
    people: true,
    recruitment: true,
    finance: true,
    payroll: true,
  },
  leaveTypes: [
    { id: "annual", label: "Annual leave", daysPerYear: null },
    { id: "sick", label: "Sick leave", daysPerYear: null },
    { id: "compassionate", label: "Compassionate leave", daysPerYear: null },
    { id: "parental", label: "Maternity or paternity leave", daysPerYear: null },
    { id: "unpaid", label: "Unpaid leave", daysPerYear: null },
  ],
};
export async function getSettings() {
  if (!firebaseReady()) return DEFAULT_SETTINGS;
  // read on almost every request; a 30-second copy is plenty (a save clears it straight away on the same server)
  return (
    (await memo("settings", 30000, async () => {
      try {
        const d = await db().collection("settings").doc("main").get();
        if (!d.exists) return DEFAULT_SETTINGS;
        const v = ser(d.data()),
          pay = DEFAULT_SETTINGS.payments;
        return {
          ...DEFAULT_SETTINGS,
          ...v,
          modules: { ...DEFAULT_SETTINGS.modules, ...(v.modules || {}) },
          // A switch added after the last save still comes back, as its default.
          payments: { ...pay, ...v.payments, methods: { ...pay.methods, ...v.payments?.methods } },
        };
      } catch {
        return null;
      }
    })) || DEFAULT_SETTINGS
  );
}
