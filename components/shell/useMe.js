"use client";
import { useEffect, useState } from "react";
import { rememberSignedIn, seemsSignedIn } from "@/lib/signed-in";

// Asked once for each page load, and only on a device where a customer signed in before.
let asked = null;
const ask = () =>
  (asked ||= fetch("/api/account/me")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no answer"))))
    .then(({ me }) => {
      if (!me) rememberSignedIn(false); // the sign-in has ended
      return me;
    })
    .catch(() => {
      asked = null; // no connection: ask again on the next page
      return {};
    }));

/** The signed-in customer on the public pages: null while signed out, { first, email, photo } once known. */
export function useMe(path) {
  const [me, setMe] = useState(null);
  useEffect(() => {
    if (!seemsSignedIn()) return setMe(null);
    let live = true;
    setMe((m) => m || {});
    ask().then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, [path]);
  return me;
}
