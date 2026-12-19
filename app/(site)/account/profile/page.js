import { db, snap } from "@/lib/firebase-admin";
import { requireCustomer } from "@/lib/session";
import ProfileForm from "@/components/ProfileForm";
import DataRights from "@/components/DataRights";
import { SignInMethod, SignOutEverywhere } from "@/components/AccountAuth";
import { Block, SectionHeading } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile", robots: { index: false } };
export default async function Profile() {
  const me = await requireCustomer();
  const d = await db().collection("customers").doc(me.email.replace(/\//g, "_")).get();
  const c = d.exists ? snap(d) : {};
  return (
    <Block>
      <div className="mb-6">
        <Button href="/account" variant="ghost" size="sm" icon="left">
          My account
        </Button>
      </div>
      <SectionHeading as="h1" title="Profile and preferences." lead={me.email} />
      <ProfileForm
        initial={{
          name: c.name,
          phone: c.phone,
          organisation: c.organisation,
          city: c.city,
          addresses: c.addresses,
          prefs: c.prefs,
        }}
      />
      <section className="mt-6 max-w-2xl rounded-card bg-card p-6 ring-1 ring-line">
        <h2 className="mb-3 !text-xl">Sign-in</h2>
        <SignInMethod email={me.email} provider={c.provider || "password"} />
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-3 text-sm text-muted">
            Signed in on a device you no longer use? This signs you out everywhere, including here.
          </p>
          <SignOutEverywhere />
        </div>
      </section>
      <div className="mt-6 max-w-2xl">
        <DataRights />
      </div>
    </Block>
  );
}
