import { permanentRedirect } from "next/navigation";

/** The divisions list now lives on "Our services" (approved 23 Dec 2026). */
export default function Divisions() {
  permanentRedirect("/services");
}
