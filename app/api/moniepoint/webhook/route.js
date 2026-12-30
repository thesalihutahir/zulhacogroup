import { keepAlert } from "@/lib/moniepoint";
import { verifyMoniepoint } from "@/lib/core/moniepoint-sig.js";
import { shapeOf } from "@/lib/core/transfer-approval.js";

// Moniepoint calls this about activity on the company account. For now it only writes the alert down
// (lib/moniepoint.js). Any answer other than 2xx makes Moniepoint send the alert again later.
// The log gets field names and types only, never a name, an account number or an amount.
const MAX = 100000;

export async function POST(req) {
  const raw = await req.text();
  if (raw.length > MAX) return new Response("too large", { status: 413 });
  const secret = (process.env.MONIEPOINT_WEBHOOK_SECRET || "").trim();
  if (!secret) {
    console.error("moniepoint alert came before the secret was set");
    return new Response("not set up yet", { status: 503 });
  }
  const id = req.headers.get("moniepoint-webhook-id"),
    timestamp = req.headers.get("moniepoint-webhook-timestamp");
  const v = verifyMoniepoint({
    raw,
    id,
    timestamp,
    signature: req.headers.get("moniepoint-webhook-signature"),
    secret,
  });
  if (!v.ok) {
    console.error("moniepoint alert refused:", v.reason);
    return new Response(v.reason, { status: 401 });
  }
  let body = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // Kept anyway: it is signed, and the point is to see what they send.
  }
  try {
    const fresh = await keepAlert({ id, timestamp, raw, body });
    const d = body?.data || {};
    console.log(
      "moniepoint alert",
      fresh ? "new" : "repeat",
      body?.eventType || "no type",
      d.transactionType || "",
      d.transactionStatus || "",
      shapeOf(body)
    );
  } catch (e) {
    console.error("moniepoint alert not kept", e.message);
    return new Response("retry", { status: 500 });
  }
  return new Response("ok");
}

/** So that a person can open the address and see that it exists. */
export const GET = () => new Response("Moniepoint alerts arrive here.");
