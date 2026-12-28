import { initializeApp, getApps } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { safeName } from "./format";

const cfg = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
/** Staff and customers sign in to separate Firebase apps, so one browser can hold both without mixing them up. */
export const fbApp = (side = "customer") => {
  const name = side === "staff" ? "staff" : "[DEFAULT]";
  return getApps().find((a) => a.name === name) || initializeApp(cfg, name);
};
export const fbAuth = (side) => getAuth(fbApp(side));
export const fbStorage = (side) => getStorage(fbApp(side));
/** The signed-in uploader for a folder. Staff who signed in before the split are still in the customer app. */
async function uploader(folder) {
  if (!/^(staff|public)\//.test(folder)) {
    await fbAuth().authStateReady();
    return { user: fbAuth().currentUser };
  }
  await fbAuth("staff").authStateReady();
  if (fbAuth("staff").currentUser) return { user: fbAuth("staff").currentUser, side: "staff" };
  await fbAuth().authStateReady();
  return { user: fbAuth().currentUser };
}

async function ensureUser() {
  const a = fbAuth();
  if (!a.currentUser) await signInAnonymously(a);
  return a.currentUser;
}
export async function currentToken() {
  const u = fbAuth().currentUser;
  return u ? u.getIdToken() : null;
}

/** Upload straight from the browser to Cloud Storage. Returns { path, name, url }. */
export function uploadTo(folder, file, onProgress, { anonymous = false } = {}) {
  return new Promise(async (resolve, reject) => {
    try {
      const { user, side } = anonymous ? { user: await ensureUser() } : await uploader(folder);
      if (!user) return reject(new Error("Please sign in again to attach files."));
      const path =
        folder.replace("{uid}", user.uid) +
        `/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName(file.name)}`;
      const task = uploadBytesResumable(ref(fbStorage(side), path), file, {
        contentType: file.type || "application/octet-stream",
      });
      task.on(
        "state_changed",
        (s) => onProgress && onProgress(Math.round((s.bytesTransferred / s.totalBytes) * 100)),
        reject,
        async () =>
          resolve({
            path,
            name: file.name,
            url: folder.startsWith("public") ? await getDownloadURL(task.snapshot.ref) : null,
          })
      );
    } catch (e) {
      reject(e);
    }
  });
}
