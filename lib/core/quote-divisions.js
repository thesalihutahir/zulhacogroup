// Which divisions customers can send a request to (Settings > Request form). Pure, so the form, the public pages,
// the API and the app agree. Prints is the only one trading today, so it is the only one on until someone changes it.
export const DIVISION_IDS = ["prints", "multimedia", "apparel", "aid"];
export const DEFAULT_QUOTE_DIVISIONS = Object.freeze({ prints: true, multimedia: false, apparel: false, aid: false });

/** { prints: true, … } with every division named. Unknown or missing values keep the default. */
export function quoteDivisions(settings) {
  const saved = settings?.quoteDivisions || {};
  return Object.fromEntries(
    DIVISION_IDS.map((d) => [d, typeof saved[d] === "boolean" ? saved[d] : DEFAULT_QUOTE_DIVISIONS[d]])
  );
}
export const openDivisions = (settings) => {
  const on = quoteDivisions(settings);
  return DIVISION_IDS.filter((d) => on[d]);
};
/** General messages ("group", from the contact page) are always welcome. */
export const takesRequests = (settings, division) =>
  division === "group" || quoteDivisions(settings)[division] === true;

/** Where a "Request a quote" button leads: the form, or the contact page while the division is switched off. */
export function requestLink(settings, division, extra = {}) {
  const open = division ? takesRequests(settings, division) : openDivisions(settings).length > 0;
  if (!open) return { open, href: division ? `/contact?division=${division}` : "/contact", label: "Contact us" };
  const q = new URLSearchParams({ ...(division ? { division } : {}), ...extra }).toString();
  return { open, href: `/request-quote${q ? `?${q}` : ""}`, label: "Request a quote" };
}
