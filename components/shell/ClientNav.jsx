"use client";
import { useEffect } from "react";
import { signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import SlideFrame from "@/components/shell/SlideFrame";
import { CLIENT_NAV, clientSection } from "@/lib/client-nav";
import { rememberSignedIn } from "@/lib/signed-in";

async function leave() {
  await fetch("/api/session", { method: "DELETE" });
  rememberSignedIn(false);
  try {
    await signOut(fbAuth());
  } catch {}
  window.location.assign("/");
}

/** The customer's frame: the same side menu as the admin, with their own five screens. */
export default function ClientNav({ me, children }) {
  useEffect(() => rememberSignedIn(true), []);
  return (
    <SlideFrame
      sections={CLIENT_NAV}
      me={{ ...me, sub: "Client account", href: "/account/profile" }}
      current={clientSection}
      onSignOut={leave}
    >
      {children}
    </SlideFrame>
  );
}
