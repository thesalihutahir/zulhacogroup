/** Only pictures uploaded to our own public folder may show on the website. */
export const ourPicture = (u) =>
  typeof u === "string" &&
  u.length < 600 &&
  u.startsWith(
    `https://firebasestorage.googleapis.com/v0/b/${process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET}/o/public%2F`
  );
