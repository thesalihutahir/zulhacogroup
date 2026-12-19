import { redirect } from "next/navigation";

/** Older emails linked here; the job now lives in the client's account. */
export default async function OldTrackLink({ params }) {
  redirect(`/account/jobs/${encodeURIComponent((await params).ref)}`);
}
