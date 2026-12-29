// Every staff member's phone, so a test can see who an email was announced to: that goes to phones, not to the bell.
const token = (uid) => `phone:${Buffer.from(uid).toString("hex")}`.padEnd(24, "_");

/** Call after installFakeGoogle and any other fetch the test puts in place. `more`: people with no staff record. */
export function watchPhones(more = []) {
  const seen = [],
    before = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    if (!String(url).startsWith("https://fcm.googleapis.com/")) return before(url, opts);
    const { message: m } = JSON.parse(opts.body);
    seen.push({
      uid: Buffer.from(m.token.slice(6).replace(/_+$/, ""), "hex").toString(),
      title: m.notification.title,
      body: m.notification.body,
      href: m.data.href,
    });
    return new Response("{}");
  };
  return {
    /** What reached a phone so far. */
    seen,
    /** Gives a phone to everyone who works here now. */
    async give(db) {
      const staff = (await db().collection("staff").get()).docs.map((d) => d.id);
      for (const uid of [...staff, ...more])
        await db()
          .collection("appTokens")
          .doc(Buffer.from(uid).toString("hex"))
          .set({ token: token(uid), uid });
    },
  };
}
