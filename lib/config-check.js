import "server-only";
import { emailService } from "./email";

/** Which integrations are configured. Reports only set / not set and the key's mode, never a value. */
export function configStatus() {
  // NEXT_PUBLIC_ values are written into the code when it is built and are not on the server, so they must be named in
  // full below: has("NEXT_PUBLIC_...") finds nothing and shows "Missing" on a site that works.
  const has = (k) => !!(process.env[k] && String(process.env[k]).trim());
  const strong = (k) => String(process.env[k] || "").trim().length >= 32;
  const ps = process.env.PAYSTACK_SECRET_KEY || "";
  const mode =
    ps.startsWith("sk_live_") || ps.startsWith("rk_live_")
      ? "live"
      : ps.startsWith("sk_test_") || ps.startsWith("rk_test_")
        ? "test"
        : ps
          ? "unknown"
          : null;
  return [
    {
      id: "firebase",
      label: "Database and sign-in (Firebase)",
      ok: has("FIREBASE_SERVICE_ACCOUNT_JSON") && !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      need: true,
    },
    { id: "session", label: "Session signing key", ok: strong("SESSION_SECRET"), need: true },
    { id: "link", label: "Tracking and unsubscribe link key", ok: strong("LINK_SECRET"), need: true },
    {
      id: "mfa",
      label: "Two-factor encryption key (separate from the session key)",
      ok: strong("MFA_ENCRYPTION_KEY"),
      need: true,
    },
    {
      id: "site",
      label: "Public site address",
      ok: !!process.env.NEXT_PUBLIC_SITE_URL,
      need: true,
      note: process.env.NEXT_PUBLIC_SITE_URL || "",
    },
    { id: "cron", label: "Background jobs secret", ok: strong("CRON_SECRET"), need: true },
    { id: "paystack", label: "Paystack payments", ok: !!ps, need: false, note: mode ? `${mode} mode` : "" },
    {
      id: "paystack_webhook",
      label: "Paystack webhook signing secret (new style)",
      ok: has("PAYSTACK_WEBHOOK_SECRET"),
      need: false,
    },
    {
      id: "paystack_transfer",
      label: "Paystack key for sending money (transfers stay off without it)",
      ok: has("PAYSTACK_TRANSFER_KEY"),
      need: false,
    },
    {
      id: "moniepoint",
      label: "Moniepoint alerts secret (a test, only writes alerts down)",
      ok: has("MONIEPOINT_WEBHOOK_SECRET"),
      need: false,
    },
    { id: "email", label: "Email sending", ok: !!emailService(), need: false, note: emailService() || "" },
    { id: "scan", label: "Upload virus scanning", ok: has("SCAN_PROVIDER"), need: false },
  ];
}
