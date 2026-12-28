"use client";
import { useEffect } from "react";
import { signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import SlideFrame from "@/components/shell/SlideFrame";
import { mainUrl } from "@/lib/core/division-address.js";
import { CLIENT_NAV, clientSection } from "@/lib/client-nav";
import { rememberSignedIn } from "@/lib/signed-in";

async function leave() {
  await fetch("/api/session", { method: "DELETE" });
  rememberSignedIn(false);
  try {
    await signOut(fbAuth());
  } catch {}
  window.location.assign(mainUrl("/"));
}

const AWAY = CLIENT_NAV.map((s) => (s.id === "new" ? s : { ...s, href: mainUrl(s.href) }));

/** The customer's frame: the same side menu as the admin, with their own five screens. `away`: this is the request form
 *  on a division's own address, and the rest of the account is on the main one. */
export default function ClientNav({ me, away = false, children }) {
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
