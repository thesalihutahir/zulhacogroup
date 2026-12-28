/** Which colour world a public page belongs to. Shared by the head script, the client sync and the navigation. */
export const DIVISION_SLUGS = ["prints", "multimedia", "apparel", "aid"];

/** World from the address alone (no data needed): division pages, donations, and division-scoped quote/portfolio links. */
export function worldFromUrl(pathname = "/", search = "") {
  const m = /^\/divisions\/(prints|multimedia|apparel|aid)(\/|$)/.exec(pathname);
  if (m) return m[1];
  if (/^\/donate(\/|$)/.test(pathname)) return "aid";
  if (/^\/(request-quote|portfolio|contact|track)(\/|$)/.test(pathname)) {
    const q = /[?&]division=(prints|multimedia|apparel|aid)(&|$)/.exec(search || "");
    if (q) return q[1];
  }
  return null;
}

/** The same rule as a string, for the inline script that runs before first paint. Keep in step with worldFromUrl. */
export const WORLD_FROM_URL_JS = `function(p,s){var m=/^\\/divisions\\/(prints|multimedia|apparel|aid)(\\/|$)/.exec(p);if(m)return m[1];if(/^\\/donate(\\/|$)/.test(p))return 'aid';if(/^\\/(request-quote|portfolio|contact|track)(\\/|$)/.test(p)){var q=/[?&]division=(prints|multimedia|apparel|aid)(&|$)/.exec(s||'');if(q)return q[1];}return null;}`;

export const DIVISION_SHORT = { prints: "Prints", multimedia: "Multimedia", apparel: "Apparel", aid: "Aid" };
