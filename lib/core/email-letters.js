// The words of every email we send. Pure: each one takes plain facts and returns { subject, letter } for letterHtml()
// in email-design.js. Money is in naira, dates are already written out ("4 Jan 2027"), links are complete.
import { naira } from "../format.js";
import { say, strong } from "./email-design.js";

const first = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)[0];
const hello = (name) => (first(name) ? `Hello ${say(first(name))},` : "Hello,");
/** At most four lines of what was ordered, then how many more there are. */
export function itemLines(items = [], max = 4) {
  const show = items.length > max ? items.slice(0, max - 1) : items;
  const rows = show.map((i) => [
    `${i.qty > 1 ? `${i.qty} × ` : ""}${i.description}`.replace(/ × /g, "\u00a0×\u00a0"),
    naira(i.qty * i.unitPrice),
  ]);
  const rest = items.slice(show.length);
  if (rest.length) rows.push([`${rest.length} more items`, naira(rest.reduce((s, i) => s + i.qty * i.unitPrice, 0))]);
  return rows;
}

/* ---- To customers, about a job ---- */
export const requestReceived = ({ division, name, ref, summary, reply, href, byStaff }) => ({
  subject: byStaff ? `We recorded your request ${ref}` : `We received your request ${ref}`,
  letter: {
    division,
    kind: "request",
    preview: "Next: we send you a written price.",
    title: byStaff ? "Your request is recorded" : "We have your request",
    text: [
      hello(name),
      `Thank you. We are looking at it now and will send you a written price. ${say(reply || "")}`.trim(),
    ],
    rows: [["Reference", ref], ...(summary ? [["You asked for", summary]] : [])],
    button: { href, label: "See your request" },
    why: "You got this email because a request was made with this address.",
  },
});
export const quoteReady = ({ division, name, ref, items, total, validUntil, note, href }) => ({
  subject: `Your price for ${ref}: ${naira(total)}`,
  letter: {
    division,
    kind: "quote",
    preview: `Total ${naira(total)}. Accept it online and we start.`,
    title: "Your price is ready",
    text: [
      hello(name),
      "Here is what we will make for you and what it costs. If you are happy with it, accept it and pay to start.",
    ],
    figure: { label: "Total", value: naira(total) },
    items: itemLines(items),
    rows: [["Job", ref], ...(validUntil ? [["Price holds until", validUntil]] : [])],
    button: { href, label: "See and accept" },
    note: note
      ? `${strong("Note from us:")} ${say(note)}`
      : "Want something changed? Open the price and send us a message there.",
    why: "You got this email because you asked us for a price.",
  },
});
export const invoiceSent = ({ division, name, ref, number, kind, amount, total, due, href, placed }) => {
  const deposit = kind === "deposit";
  return {
    subject: `Invoice ${number} for ${ref}: ${naira(amount)}`,
    letter: {
      division,
      kind: "invoice",
      preview: `${deposit ? "Deposit" : "Amount"} due: ${naira(amount)}.`,
      title: placed ? "Thank you, your order is placed" : "Your invoice",
      text: [
        hello(name),
        placed
          ? `We start work as soon as the ${deposit ? "deposit" : "payment"} is in.`
          : "This invoice is ready to pay.",
      ],
      figure: { label: deposit ? "Deposit due" : "Amount due", value: naira(amount) },
      rows: [
        ["Invoice", number],
        ["Job", ref],
        ...(deposit && total ? [["Full price", naira(total)]] : []),
        ...(due ? [["Pay by", due]] : []),
      ],
      button: { href, label: deposit ? "Pay the deposit" : "Pay now" },
      note: `${deposit ? "You can also choose to pay the full price. " : ""}Pay by card, bank transfer or USSD. Your receipt is ready as soon as you have paid.`,
      why: "You got this email because you have an order with us.",
    },
  };
};
export const jobReady = ({ division, name, ref, summary, balance, payHref, href }) => ({
  subject: balance > 0 ? `${ref} is ready. Balance: ${naira(balance)}` : `${ref} is ready`,
  letter: {
    division,
    kind: "ready",
    preview:
      balance > 0 ? `Pay the balance of ${naira(balance)}, then collect.` : "Show your collection code when you come.",
    title: "Your job is ready",
    text: [hello(name), "Good news: your job is finished and waiting for you."],
    ...(balance > 0 ? { figure: { label: "Balance to pay", value: naira(balance) } } : {}),
    rows: [["Job", ref], ...(summary ? [["What we made", summary]] : [])],
    steps: [
      ...(balance > 0 ? ["Pay the balance online, or when you collect."] : []),
      "Open your job to see your collection code.",
      "Show the code when you collect. If we deliver to you, confirm there that you have received it.",
    ],
    button:
      balance > 0 && payHref
        ? { href: payHref, label: "Pay the balance" }
        : { href, label: "See your collection code" },
    ...(balance > 0 && payHref ? { second: { href, label: "See your collection code" } } : {}),
    why: "You got this email because you have an order with us.",
  },
});
export const proofReady = ({ division, name, ref, note, href }) => ({
  subject: `Please check your design for ${ref}`,
  letter: {
    division,
    kind: "proof",
    preview: "Approve it, or tell us what to change.",
    title: "Your design is ready to check",
    text: [
      hello(name),
      "Look at it carefully: spelling, names, phone numbers, colours and sizes. We make it exactly as you approve it.",
      ...(note ? [`${strong("Note from us:")} ${say(note)}`] : []),
    ],
    rows: [["Job", ref]],
    button: { href, label: "Check your design" },
    note: "We do not start making it until you approve it.",
    why: "You got this email because you have an order with us.",
  },
});
export const newMessage = ({ division, name, ref, said, href }) => ({
  subject: `New message about ${ref}`,
  letter: {
    division,
    kind: "message",
    preview: String(said || "").slice(0, 90),
    title: "You have a new message",
    text: [hello(name), `We wrote to you about ${strong(ref)}:`],
    quote: say(said),
    button: { href, label: "Read and reply" },
    why: "You got this email because you have a job with us.",
  },
});

/* ---- Sign-in and security, always from Zulhaco Group ---- */
const notYou = "If you did not ask for this, ignore this email. Nothing changes. Never share this link with anyone.";
export const signInLink = ({ href }) => ({
  subject: "Your Zulhaco sign-in link",
  letter: {
    division: "group",
    kind: "signin",
    preview: "One tap and you are in. No password needed.",
    title: "Sign in to Zulhaco",
    text: ["Tap the button to sign in. You do not need a password."],
    button: { href, label: "Sign in" },
    note: `The link works once. ${notYou}`,
  },
});
export const confirmEmail = ({ name, href }) => ({
  subject: "Confirm your email address",
  letter: {
    division: "group",
    kind: "confirm",
    preview: "One tap and your account is ready.",
    title: "Confirm your email",
    text: [
      hello(name),
      "Thank you for opening a Zulhaco account. Confirm that this address is yours and your account is ready.",
    ],
    button: { href, label: "Confirm my email" },
    note: "If you did not open an account with us, ignore this email.",
  },
});
export const resetPassword = ({ email, href }) => ({
  subject: "Set a new Zulhaco password",
  letter: {
    division: "group",
    kind: "password",
    preview: "Use this link to choose a new password.",
    title: "Set a new password",
    text: [`You asked for a new password for ${strong(email)}.`],
    button: { href, label: "Choose a new password" },
    note: `The link works once. ${notYou}`,
  },
});
/** To the private email a director's company address is listed with (lib/mail.js, startClaim). */
export const mailboxCode = ({ address, name, code, minutes }) => ({
  subject: `${code} is your Zulhaco code`,
  letter: {
    division: "group",
    kind: "signin",
    preview: `Use it to connect ${address}.`,
    title: "Connect your company email",
    text: [
      `${strong(name)} asked to connect ${strong(address)} to their admin account. Type this code on the Email page:`,
      strong(code),
    ],
    note: `The code works for ${minutes} minutes. If this was not you, ignore this email and tell the other director. Never share the code with anyone.`,
  },
});
export const erasureReceived = ({ name }) => ({
  subject: "We received your request to erase your data",
  letter: {
    division: "group",
    kind: "privacy",
    preview: "We will write again when it is done.",
    title: "We have your request",
    text: [
      hello(name),
      "You asked us to erase your personal data. A person on our team will check it, and we will write to you once it is done.",
      "Some records, such as invoices, must be kept because the law asks for it.",
    ],
  },
});

/* ---- News and offers, only to people who agreed ---- */
export const news = ({ division, subject, body, stop }) => ({
  subject,
  letter: {
    division: division || "group",
    kind: "news",
    preview: String(body || "")
      .replace(/\s+/g, " ")
      .slice(0, 90),
    title: subject,
    text: String(body || "")
      .split(/\n\n+/)
      .map(say),
    why: `You got this email because you agreed to news and offers. <a class="z-link" href="${say(stop)}" style="font-weight:600;text-decoration:underline;color:inherit">Stop these emails</a>`,
  },
});

/* ---- To our own people ---- */
export const companyDeadlines = ({ list, href }) => ({
  subject: list.length === 1 ? `${list[0][0]}: ${list[0][1]}` : `${list.length} company deadlines need you`,
  letter: {
    division: "group",
    kind: "deadline",
    preview: list
      .map(([t]) => t)
      .join(", ")
      .slice(0, 90),
    title: list.length === 1 ? "A company deadline needs you" : `${list.length} company deadlines need you`,
    text: ["These dates are close or have passed. Missing one can mean a penalty."],
    rows: list.map(([t, when]) => [t, when]),
    button: { href, label: "Open company papers" },
    why: "You got this email because you look after company papers.",
  },
});

/* ---- Suggested, not sent today ---- */
export const welcomeStaff = ({ name, position, href }) => ({
  subject: "Welcome to Zulhaco: set your password",
  letter: {
    division: "group",
    kind: "welcome",
    preview: "Set your password to start.",
    title: "Welcome to the team",
    text: [hello(name), "Your staff account is ready. Set your own password, then sign in."],
    rows: [["Your position", position]],
    steps: ["Set your password with the button below.", "Sign in on the Zulhaco app or at admin.zulhacogroup.com."],
    button: { href, label: "Set my password" },
    note: "The link is only for you, so do not share it. If it has stopped working, open the sign-in page and choose Forgot password.",
  },
});
export const donationThanks = ({ name, amount, date, number, href }) => ({
  subject: `Thank you for your gift of ${naira(amount)}`,
  letter: {
    division: "aid",
    kind: "thanks",
    preview: "Your receipt is inside.",
    title: "Thank you for giving",
    text: [hello(name), "We have received your gift. May Allah reward your generosity."],
    figure: { label: "Your gift", value: naira(amount) },
    rows: [
      ["Receipt", number],
      ["Date", date],
    ],
    button: { href, label: "Download your receipt" },
    why: "You got this email because you gave to Zulhaco Aid.",
  },
});
