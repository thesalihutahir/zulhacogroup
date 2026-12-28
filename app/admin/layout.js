import { headers } from "next/headers";
import { AddressProvider } from "@/components/shell/Address";
import { isAdminHost } from "@/lib/core/division-address.js";

/** Tells the admin's links whether they are on admin.zulhacogroup.com, where /admin is left out of the address. */
export default async function AdminLayout({ children }) {
  const h = await headers();
  return (
    <AddressProvider admin={isAdminHost(h.get("x-forwarded-host") || h.get("host") || "")}>{children}</AddressProvider>
  );
}
