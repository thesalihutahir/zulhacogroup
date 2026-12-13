import { db, snap } from "@/lib/firebase-admin";
import { requireCustomer } from "@/lib/session";
import ProfileForm from "@/components/ProfileForm";
import DataRights from "@/components/DataRights";
import { Block, SectionHeading } from "@/components/site/parts";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile", robots: { index: false } };
export default async function Profile() {
  const me = await requireCustomer();
  const d = await db().collection("customers").doc(me.email.replace(/\//g, "_")).get();
  const c = d.exists ? snap(d) : {};
  return (
    <Block><div className="mb-6"><Button href="/account" variant="ghost" size="sm" icon="left">My account</Button></div>
      <SectionHeading kicker="My account" title="Profile and preferences." lead={me.email} />
      <ProfileForm initial={{ name: c.name, phone: c.phone, organisation: c.organisation, city: c.city, addresses: c.addresses, prefs: c.prefs }} /><div className="mt-6 max-w-2xl"><DataRights /></div></Block>
  );
}
