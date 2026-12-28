import "server-only";
import { keysDiffer, modeOf, paymentsKey, paystackMode, ps, sendingOff, transferKey } from "./paystack";
import { lastHeard } from "./paystack-health";
import { fmtWhen } from "./format";

// "Is everything set?" for Money > Send money > Set up. Every key is tried with harmless reads, so a wrong, missing
// or too narrow key shows here and not in front of a customer. Never shows a key.

const tries = async (key, paths) => {
  if (!key) return "The key is not added on Cloudflare.";
  const all = await Promise.all(
    paths.map(([what, path]) =>
      ps(path, { key, timeout: 8000 }).then(
        () => "",
        (e) => (e.status ? `${what}: ${e.message}` : "Paystack did not answer. Try again in a minute.")
      )
    )
  );
  return [...new Set(all.filter(Boolean))].join(" ");
};
const kind = (mode) => (mode === "live" ? "Real money" : "Test money");

/** [{ id, label, ok, note }], in the order they are set up. */
export async function paystackChecks() {
  const [pay, send, last] = await Promise.all([
    tries(paymentsKey(), [
      ["Payments", "/transaction?perPage=1"],
      ["Refunds", "/refund?perPage=1"],
      ["Payouts", "/settlement?perPage=1"],
      ["Account numbers", "/dedicated_account?perPage=1"],
    ]),
    tries(transferKey(), [
      ["Balance", "/balance"],
      ["Transfers", "/transfer?perPage=1"],
      ["Recipients", "/transferrecipient?perPage=1"],
    ]),
    lastHeard().catch(() => ({})),
  ]);
  const { notice, question } = last,
    // What reached us with test keys proves nothing for real money: each has its own address on Paystack.
    fresh = notice && (!notice.mode || notice.mode === paystackMode()),
    asked = question && question.mode === modeOf(transferKey());
  return [
    { id: "payments", label: "Key for customer payments", ok: !pay, note: pay || kind(paystackMode()) },
    {
      id: "sending",
      label: "Key for sending money",
      ok: !send && !keysDiffer(),
      note: send || (keysDiffer() ? sendingOff() : kind(modeOf(transferKey()))),
    },
    {
      id: "notice",
      label: "Paystack tells us about payments",
      ok: !!fresh,
      note: fresh ? `Last message ${fmtWhen(notice.ms)}` : "No message yet. It comes with the first payment.",
    },
    {
      id: "question",
      label: "Paystack asks us before money leaves",
      ok: !!asked && question.ok,
      note: !asked
        ? "Not asked yet. It asks with the first transfer."
        : question.ok
          ? `Last approved ${fmtWhen(question.ms)}`
          : `The last answer was no, ${fmtWhen(question.ms)}: ${question.why}`,
    },
  ];
}
