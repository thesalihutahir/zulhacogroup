import { json } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Public start-up settings for the Android admin app. The Firebase web key is already public (every page of the
 * site ships it), so the app reads it here instead of having it built in: a changed key needs no new APK.
 * `minAppBuild` lets the site ask staff to update an old APK (set APP_MIN_BUILD on the server).
 */
export function GET() {
  return json(
    {
      firebaseApiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || null,
      minAppBuild: Number(process.env.APP_MIN_BUILD) || 0,
    },
    200
  );
}
