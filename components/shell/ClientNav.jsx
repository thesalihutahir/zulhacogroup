"use client";
import { useEffect } from "react";
import SlideFrame from "@/components/shell/SlideFrame";
import { useLeaveAccount } from "@/components/shell/leave";
import { mainUrl } from "@/lib/core/division-address.js";
import { CLIENT_NAV, clientSection } from "@/lib/client-nav";
import { rememberSignedIn } from "@/lib/signed-in";

const AWAY = CLIENT_NAV.map((s) => (s.id === "new" ? s : { ...s, href: mainUrl(s.href) }));

/** The customer's frame: the same side menu as the admin, with their own five screens. `away`: this is the request form
 *  on a division's own address, and the rest of the account is on the main one. */
export default function ClientNav({ me, away = false, children }) {
  const leave = useLeaveAccount();
  useEffect(() => rememberSignedIn(true), []);
  return (
    <SlideFrame
      sections={away ? AWAY : CLIENT_NAV}
      me={{ ...me, sub: "Client account", href: away ? mainUrl("/account/profile") : "/account/profile" }}
      current={clientSection}
      onSignOut={leave}
    >
      {children}
    </SlideFrame>
  );
}
