// What money was spent on: the plain name of each kind, and a first guess from what the person typed.
// The kinds themselves (lib/constants.js) decide the account in the books; these names are only what people read.
const LABEL = {
  "Outsourced printing": "Print shops",
  "Materials and supplies": "Printing materials",
  "Job delivery and dispatch": "Delivering a job",
  "Operator and job labour": "Labour for a job",
  "Transport and delivery": "Transport",
  Utilities: "Power and fuel",
  Marketing: "Adverts and marketing",
  "Professional fees": "Lawyers, tax and CAC",
  "Software and subscriptions": "Website and software",
  Equipment: "Small equipment",
  Other: "Something else",
};
export const spendLabel = (c) => LABEL[c] || c;

const GUESS = [
  ["Bank charges", /\b(bank|sms|transfer|pos) (charge|fee)s?\b|\bstamp duty\b/],
  ["Rent", /\brent\b/],
  ["Repairs and maintenance", /\b(repair|fix(ing)?|servic(e|ing)|maintenance|spare parts?|technician|mechanic)\b/],
  ["Utilities", /\b(diesel|fuel|petrol|generator|gen|nepa|phcn|kaedco|electricity|light bill|power|solar|water)\b/],
  ["Phone and internet", /\b(data|airtime|internet|wifi|recharge|mtn|airtel|glo|9mobile|phone bill)\b/],
  ["Outsourced printing", /\b(print(ed|ing)? (shop|by|at|job)|outsourc\w*|di print\w*|flex print\w*|large format)\b/],
  [
    "Materials and supplies",
    /\b(paper|reams?|ink|toner|vinyl|sticker|sav|flex|banner|laminat\w*|card ?stock|envelopes?|blanks?|t-?shirts?|mugs?|materials?|glue|cartridge)\b/,
  ],
  ["Job delivery and dispatch", /\b(deliver\w*|dispatch|waybill|rider|courier)\b/],
  ["Transport and delivery", /\b(transport|taxi|keke|bolt|uber|bus fare|fare|trip|travel)\b/],
  ["Operator and job labour", /\b(labou?r|workmanship|operator|casual worker|helper|tailor)\b/],
  ["Marketing", /\b(advert\w*|ads?|marketing|promo\w*|facebook|instagram|flyers? for us|signboard)\b/],
  ["Professional fees", /\b(lawyer|legal|cac|tax adviser|accountant|audit\w*|consult\w*|registration)\b/],
  ["Software and subscriptions", /\b(software|subscription|hosting|domain|cloudflare|canva|adobe|website|app)\b/],
  ["Aid and charity given", /\b(charity|sadaqa\w*|zakat|donat\w*|aid)\b/],
  ["Training", /\b(training|course|workshop|class)\b/],
  ["Equipment", /\b(printer|laptop|computer|monitor|chair|table|machine|cutter|equipment|fan|inverter|battery)\b/],
];
/** The likeliest kind for a description, or "" when nothing fits. */
export function guessSpend(text) {
  const t = String(text || "").toLowerCase();
  return GUESS.find(([, r]) => r.test(t))?.[0] || "";
}

// What a job costs belongs to the division doing the job; everything else is a cost of the whole company.
const JOB_COSTS = [
  "Outsourced printing",
  "Materials and supplies",
  "Job delivery and dispatch",
  "Operator and job labour",
];
/** The division a cost is recorded under. `allowed`: the divisions this person may spend for (null: any). */
export function spendDivision(category, allowed = null) {
  const d = JOB_COSTS.includes(category) ? "prints" : category === "Aid and charity given" ? "aid" : "group";
  return !allowed || allowed.includes(d) ? d : allowed[0] || "group";
}
/** Where money for an expense can come from. `method` is what the books are told. */
export const PAID_FROM = [
  { value: "cash", label: "Cash box", icon: "coins" },
  { value: "transfer", label: "Moniepoint", icon: "bank" },
  { value: "jaiz", label: "Jaiz Bank", icon: "bank" },
  { value: "", label: "Not paid yet, ask first", icon: "clock" },
];
export const paidFromLabel = (v) =>
  PAID_FROM.find((p) => p.value === (v === "petty" ? "cash" : v))?.label || "Another way";
