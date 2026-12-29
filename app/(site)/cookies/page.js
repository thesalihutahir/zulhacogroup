import Link from "next/link";
import Legal, { Part, Points, legalLink } from "@/components/site/Legal";
import { getSettings } from "@/lib/settings";
import { groupMeta } from "@/lib/seo";
import site from "@/lib/site.json";

// Contact details come from Settings; cached for a minute, and staff edits refresh it at once (lib/site-cache.js).
export const revalidate = 60;
export const metadata = groupMeta("/cookies", {
  title: "Cookie Notice | Zulhaco Group",
  description: "The cookies the Zulhaco Group website uses and what each one is for.",
});

/** Every cookie and saved note must be listed here (lib/shared-note.js writes most of them). Add a line when you add one. */
export default async function Cookies() {
  const s = await getSettings(),
    c = site.company;
  return (
    <Legal
      title="Cookie Notice"
      lead="Cookies are small notes a website saves on your phone or computer. We use a few of our own to make this website work, and none for advertising."
    >
      <Part id="needed" title="Cookies the website needs">
        <Points
          items={[
            [
              "Signed in:",
              "keeps you signed in to your account. It ends 30 days after your last visit, or when you sign out.",
            ],
            [
              "Sign-in helpers:",
              "remember the page you were going to, your email while a sign-in link is on its way, and that you have an account here. They last from one day to about six months.",
            ],
            ["Light or dark:", "remembers the look you chose, for up to a year."],
          ]}
        />
      </Part>
      <Part id="source" title="How you found us">
        <p>
          One more cookie remembers the link or website that first brought you here, for 30 days. If you then send us a
          request, we save it with the request, so that we know which of our posts and links are useful. We do not use
          it to follow you on other websites, and we do not give it to anyone. You can delete it at any time and
          everything will still work.
        </p>
      </Part>
      <Part id="device" title="Other things kept on your device">
        <p>
          A request you have not finished is kept on your device for a day so that you do not lose it. Your sound choice
          and your sign-in are also kept there.
        </p>
      </Part>
      <Part id="others" title="Google and Paystack">
        <p>
          If you choose to continue with Google, or pay online with Paystack, those companies may use their own cookies
          in their own windows, for security and to complete what you asked for. Their own privacy policies apply.
        </p>
      </Part>
      <Part id="control" title="How to remove them">
        <p>
          You can delete or block cookies in your browser settings, usually under Privacy. If you block the ones the
          website needs, you will not be able to stay signed in.
        </p>
      </Part>
      <Part id="who" title="Who is responsible">
        <p>
          {c.legal} ({c.rc}) is responsible for these cookies. Ask us anything at{" "}
          <a className={legalLink} href={`mailto:${s.email}`}>
            {s.email}
          </a>
          , or read our{" "}
          <Link className={legalLink} href="/privacy">
            Privacy Policy
          </Link>
          .
        </p>
      </Part>
      <Part id="changes" title="Changes">
        <p>
          If we add other cookies, we will update this notice first and ask for your agreement where the law requires
          it.
        </p>
      </Part>
    </Legal>
  );
}
