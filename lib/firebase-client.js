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
export const fbApp = () => (getApps().length ? getApps()[0] : initializeApp(cfg));
export const fbAuth = () => getAuth(fbApp());
export const fbStorage = () => getStorage(fbApp());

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
      const user = anonymous ? await ensureUser() : fbAuth().currentUser;
      if (!user) return reject(new Error("Not signed in"));
      const path =
        folder.replace("{uid}", user.uid) +
        `/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName(file.name)}`;
      const task = uploadBytesResumable(ref(fbStorage(), path), file, {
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
