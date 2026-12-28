"use client";
// next/navigation for the admin and what it shares with the other pages. The code says /admin/jobs everywhere; on the
// admin's own address the browser shows /jobs. See lib/core/division-address.js.
import { useMemo } from "react";
import { usePathname as nextPathname, useRouter as nextRouter } from "next/navigation";
import { fullAdminPath, shortAdminPath } from "./core/division-address.js";
import { useAdminAddress } from "@/components/shell/Address";

export function useRouter() {
  const r = nextRouter(),
    short = useAdminAddress();
  return useMemo(
    () =>
      short
        ? {
            ...r,
            push: (to, o) => r.push(shortAdminPath(to), o),
            replace: (to, o) => r.replace(shortAdminPath(to), o),
            prefetch: (to, o) => r.prefetch(shortAdminPath(to), o),
          }
        : r,
    [r, short]
  );
}
/** The open page's path as the code knows it, /admin/... in the admin. For the browser's address use location. */
export function usePathname() {
  const path = nextPathname(),
    short = useAdminAddress();
  return short && path ? fullAdminPath(path) : path;
}
