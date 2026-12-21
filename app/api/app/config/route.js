import { json } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Public start-up settings for the Android admin app. The Firebase web key is already public (every page of the
 * site ships it), so the app reads it here instead of having it built in: a changed key needs no new APK.
 * `minAppBuild` lets the site ask staff to update an old APK (set APP_MIN_BUILD on the server).
 * `push` turns on phone notifications: the Android app's Firebase ids (not secrets; they are in every copy of the
 * app's google-services.json). Set FIREBASE_ANDROID_APP_ID and FIREBASE_SENDER_ID once the Android app is added
 * in the Firebase console; until then the app simply has no phone notifications.
 */
export function GET() {
  return json(
    {
      firebaseApiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || null,
      minAppBuild: Number(process.env.APP_MIN_BUILD) || 0,
      push:
        process.env.FIREBASE_ANDROID_APP_ID &&
        process.env.FIREBASE_SENDER_ID &&
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
          ? {
              appId: process.env.FIREBASE_ANDROID_APP_ID,
              senderId: process.env.FIREBASE_SENDER_ID,
              projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
            }
          : null,
    },
    200
  );
}
