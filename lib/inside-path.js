/** A page of the customer's side to go on to, or their account when what was asked for is anything else. */
export const insidePath = (p) =>
  typeof p === "string" && /^\/(?![/\\])/.test(p) && !p.startsWith("/admin") ? p : "/account";
