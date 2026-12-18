// Server secrets (pure, testable). Each purpose has its own secret; one never stands in for another.
// In production a missing or short secret stops the action with a clear error instead of silently using a
// value that is visible in the public source code. Local development and tests still get a fixed dev value.

const DEV = {
  SESSION_SECRET: "dev-only-session-secret",
  LINK_SECRET: "dev-only-secret",
  MFA_ENCRYPTION_KEY: "dev-only-session-secret",
  CRON_SECRET: "",
};
export const MIN_SECRET_LENGTH = 32;
const building = (env) => env.NEXT_PHASE === "phase-production-build";

/** Returns the secret, or throws in production when it is missing or shorter than 32 characters. */
export function requireSecret(name, env = process.env) {
  const v = String(env[name] || "").trim();
  if (v.length >= MIN_SECRET_LENGTH) return v;
  if (env.NODE_ENV === "production" && !building(env)) {
    throw new Error(
      `${name} is missing or shorter than ${MIN_SECRET_LENGTH} characters. Set it in the host's environment variables and redeploy.`
    );
  }
  return v || DEV[name] || "";
}
