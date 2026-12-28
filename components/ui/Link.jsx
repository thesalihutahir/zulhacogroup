"use client";
import NextLink from "next/link";
import { shortAdminPath } from "@/lib/core/division-address.js";
import { useAdminAddress } from "@/components/shell/Address";

/** next/link for everything the admin shows. Links are written as /admin/jobs; on the admin's own address they become
 *  /jobs. A plain next/link still works there, with one redirect more. */
export default function Link({ href, ...rest }) {
  const short = useAdminAddress();
  return <NextLink href={short && typeof href === "string" ? shortAdminPath(href) : href} {...rest} />;
}
