import { notFound } from "next/navigation";

/** Any admin address that is not a page: staff get the admin's own "not found" (../not-found.js), with the menu. */
export default function Missing() {
  notFound();
}
