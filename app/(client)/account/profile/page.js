import { db, snap } from "@/lib/firebase-admin";
import { requireCustomer } from "@/lib/session";
import { customerId } from "@/lib/customers";
import { accountWorld } from "@/lib/account-data";
import { getSettings } from "@/lib/settings";
import AlertSettings from "@/components/AlertSettings";
import AvatarPicker from "@/components/AvatarPicker";
import DataRights from "@/components/DataRights";
import ProfileForm from "@/components/ProfileForm";
import { SignInMethod, SignOutEverywhere } from "@/components/AccountAuth";
import PageHead from "@/components/shell/PageHead";
import { Screen } from "@/components/client/parts";

export const metadata = { title: "My details", robots: { index: false } };

/** The customer's own details, this device's choices, and signing in. Signing out is in the side menu. */
export default async function Profile() {
  const me = await requireCustomer();
  const [d, settings] = await Promise.all([
    db().collection("customers").doc(customerId(me.email)).get(),
    getSettings(),
  ]);
  const c = d.exists ? snap(d) : {};
  return (
    <Screen world={accountWorld(settings)}>
      <PageHead title="My details" sub={me.email} back={null} />
      <div className="soft-fields space-y-3">
        <section className="rounded-card bg-card p-[18px] shadow-sm">
          <AvatarPicker name={c.name || me.email} src={c.photo || c.googlePhoto || null} uploaded={!!c.photo} />
        </section>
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
        <AlertSettings />
        <section className="rounded-card bg-card p-[18px] shadow-sm">
          <h2 className="mb-3 !text-[19px] !font-bold !tracking-[-0.025em]">Signing in</h2>
          <SignInMethod email={me.email} provider={c.provider || "password"} />
          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-3 text-sm text-muted">
              Signed in on a device you no longer use? This signs you out everywhere, including here.
            </p>
            <SignOutEverywhere />
          </div>
        </section>
        <DataRights />
      </div>
    </Screen>
  );
}
