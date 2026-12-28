// What Paystack asks us before a transfer leaves (pure, testable). Its guide only says that the question carries
// "the payload used to initiate the transfer": it does not show whether that is the transfer itself, a list, or
// wrapped in "data" like its other messages, so each of those is read. Every transfer found must then be approved.
const WRAP = ["data", "transfers", "transfer", "payload"];

/** The transfers a question is about: [{ reference, amount, account }]. Empty when none can be read. */
export function askedTransfers(body, depth = 0) {
  if (Array.isArray(body)) return body.flatMap((x) => askedTransfers(x, depth + 1));
  if (!body || typeof body !== "object" || depth > 4) return [];
  const inside = WRAP.filter((k) => body[k] && typeof body[k] === "object");
  if (!body.reference) return inside.flatMap((k) => askedTransfers(body[k], depth + 1));
  const r = body.recipient,
    account = String(r?.details?.account_number || r?.account_number || "");
  return [
    {
      reference: String(body.reference),
      amount: Number(body.amount),
      // Hidden digits (0123***789) say nothing, so only a whole account number is compared.
      account: /^\d{10}$/.test(account) ? account : "",
    },
    ...inside.flatMap((k) => askedTransfers(body[k], depth + 1)),
  ];
}

/** The field names of a message without any value, so a refusal can be understood from the log. */
export function shapeOf(x, depth = 0) {
  if (Array.isArray(x)) return `[${x.length ? shapeOf(x[0], depth + 1) : ""}]`;
  if (!x || typeof x !== "object") return typeof x;
  if (depth > 2) return "{…}";
  return `{${Object.keys(x)
    .slice(0, 40)
    .map((k) => (x[k] && typeof x[k] === "object" ? `${k}:${shapeOf(x[k], depth + 1)}` : k))
    .join(",")}}`;
}
