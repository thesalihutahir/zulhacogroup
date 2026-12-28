// Sending a picture or document into a chat from the browser. The server gives a one-off address (/api/chat/upload),
// the bytes go straight to storage, and the message then carries the receipt.
import { post } from "./api-client";

const SMALL = 1280, // longest side of the light copy a chat shows
  WORTH_IT = 400 * 1024; // smaller pictures are shown as they are

/** Width, height and, for a big picture, a light copy. Pictures this browser cannot read are sent as they are. */
export async function readPicture(file) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return {};
  try {
    const img = await createImageBitmap(file);
    const { width: w, height: h } = img;
    let small = null;
    if (file.size > WORTH_IT && file.type !== "image/gif") {
      const k = Math.min(1, SMALL / Math.max(w, h)),
        c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      const x = c.getContext("2d");
      x.fillStyle = "white"; // clear areas of a PNG
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      small = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.8));
      if (small && small.size > file.size * 0.8) small = null;
    }
    img.close();
    return { w, h, small };
  } catch {
    return {};
  }
}

export const put = (url, blob, type, onProgress) =>
  new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", type);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error("The upload did not finish. Try again.")));
    x.onerror = x.ontimeout = () => reject(new Error("The upload did not finish. Check your connection."));
    x.send(blob);
  });

/** job: { id } or { ref, k }. Returns { receipt, w, h } for the message. onProgress gets 0 to 1. */
export async function uploadToChat(job, file, onProgress) {
  const { w, h, small } = await readPicture(file);
  const s = await post("/api/chat/upload", {
    ...job,
    name: file.name || "picture.png",
    size: file.size,
    contentType: file.type,
    small: small?.size || 0,
  });
  await Promise.all([
    put(s.url, file, s.contentType, onProgress),
    s.smallUrl && small ? put(s.smallUrl, small, "image/jpeg") : null,
  ]);
  return { receipt: s.receipt, w, h };
}
