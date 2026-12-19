import { db, snap } from "@/lib/firebase-admin";
import AlertSettings from "@/components/AlertSettings";
import { requireCustomer } from "@/lib/session";
import ProfileForm from "@/components/ProfileForm";
import DataRights from "@/components/DataRights";
import { SignInMethod, SignOutEverywhere, SignOutButton } from "@/components/AccountAuth";
import { PageHeader } from "@/components/ui/app";
import AvatarPicker from "@/components/AvatarPicker";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile", robots: { index: false } };
export default async function Profile() {
  const me = await requireCustomer();
  const d = await db().collection("customers").doc(me.email.replace(/\//g, "_")).get();
  const c = d.exists ? snap(d) : {};
  return (
    <div className="wrap max-w-3xl pb-10 pt-4">
      <PageHeader title="Profile" sub={me.email} back="/account" backLabel="My account" />
      <section className="mb-4 rounded-card bg-card p-5 shadow-sm sm:p-6">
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
      <div className="mt-4">
        <AlertSettings />
      </div>
      <section className="mt-4 rounded-card bg-card p-5 shadow-sm sm:p-6">
        <h2 className="mb-3 !text-lg !font-semibold">Sign-in</h2>
        <SignInMethod email={me.email} provider={c.provider || "password"} />
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-3 text-sm text-muted">
            Signed in on a device you no longer use? This signs you out everywhere, including here.
          </p>
          <SignOutEverywhere />
        </div>
      </section>
      <div className="mt-4">
        <DataRights />
      </div>
      <div className="mt-6 flex justify-center">
        <SignOutButton />
      </div>
    </div>
  );
}
