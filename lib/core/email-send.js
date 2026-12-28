// Handing one email to whichever service is set up. Pure: the caller passes the service in, so it can be tested.

/** The words of an email without its HTML, for mail apps that show plain text (and better spam scores). */
export function plainText(html) {
  return String(html || "")
    .replace(/<head>[\s\S]*?<\/head>/i, "")
    .replace(/<div style="display:none[\s\S]*?<\/div>/i, "") // the inbox preview line
    .replace(/<\/td>\s*<td/gi, "</td> <td")
    .replace(
      /<a\s[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gis,
      (_, href, label) => `${label.replace(/<[^>]+>/g, "").trim()}: ${href}`
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "Name <address>" as the { email, name } Cloudflare wants. */
export function sender(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from || "");
  return m ? { email: m[2], name: m[1].replace(/^"|"$/g, "") || m[2] } : String(from || "").trim();
}

/**
 * Each person gets their own copy, so one refused address never stops the rest and nobody sees the others.
 * `post` sends one message and throws when it is refused. Returns "sent", or what went wrong and for how many.
 */
export async function sendEach(list, post) {
  const done = await Promise.allSettled(list.map((to) => post(to)));
  const bad = done.filter((d) => d.status === "rejected").map((d) => d.reason?.code || d.reason?.message || "error");
  if (!bad.length) return "sent";
  const why = [...new Set(bad)].join(", ");
  return bad.length === list.length ? `failed: ${why}` : `failed for ${bad.length} of ${list.length}: ${why}`;
}
