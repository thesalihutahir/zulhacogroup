/** Which colour world a public page belongs to. Shared by the head script, the client sync and the navigation. */
export const DIVISION_SLUGS = ["prints", "multimedia", "apparel", "aid"];

/** World from the address alone (no data needed): division pages, donations, and division-scoped quote/portfolio links. */
export function worldFromUrl(pathname = "/", search = "") {
  const m = /^\/divisions\/(prints|multimedia|apparel|aid)(\/|$)/.exec(pathname);
  if (m) return m[1];
  if (/^\/donate(\/|$)/.test(pathname)) return "aid";
  if (/^\/(request-quote|portfolio|contact|track|careers)(\/|$)/.test(pathname)) {
    const q = /[?&]division=(prints|multimedia|apparel|aid)(&|$)/.exec(search || "");
    if (q) return q[1];
  }
  return null;
}

/** The same rule as a string, for the inline script that runs before first paint. Keep in step with worldFromUrl. */
export const WORLD_FROM_URL_JS = `function(p,s){var m=/^\\/divisions\\/(prints|multimedia|apparel|aid)(\\/|$)/.exec(p);if(m)return m[1];if(/^\\/donate(\\/|$)/.test(p))return 'aid';if(/^\\/(request-quote|portfolio|contact|track|careers)(\\/|$)/.test(p)){var q=/[?&]division=(prints|multimedia|apparel|aid)(&|$)/.exec(s||'');if(q)return q[1];}return null;}`;

/** Bottom bar inside each division. The middle item is the division's main action. */
export const DIVISION_TABS = {
  prints: [
    ["home", "Home", ""],
    ["list", "Services", "#services"],
    ["quote", "Quote", "/request-quote?division=prints", true],
    ["image", "Work", "/portfolio?division=prints"],
    ["search", "Track", "/track?division=prints"],
  ],
  multimedia: [
    ["home", "Home", ""],
    ["list", "Services", "#services"],
    ["quote", "Book", "/request-quote?division=multimedia", true],
    ["image", "Work", "/portfolio?division=multimedia"],
    ["search", "Track", "/track?division=multimedia"],
  ],
  apparel: [
    ["home", "Home", ""],
    ["list", "Collection", "#collection"],
    ["quote", "Order", "/request-quote?division=apparel", true],
    ["image", "Work", "/portfolio?division=apparel"],
    ["search", "Track", "/track?division=apparel"],
  ],
  aid: [
    ["home", "Home", ""],
    ["target", "Focus", "#focus"],
    ["handheart", "Donate", "/donate", true],
    ["users", "Get involved", "#help"],
    ["mail", "Contact", "/contact?division=aid"],
  ],
};

export const DIVISION_SHORT = { prints: "Prints", multimedia: "Multimedia", apparel: "Apparel", aid: "Aid" };
