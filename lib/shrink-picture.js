/** Makes a photo ready for the website: at most 1400 px on its longer side and light, so pages open fast on a phone.
 *  Turned the right way up, as the camera meant it. Throws when the browser cannot read the file. */
export async function shrinkPicture(file, side = 1400) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }),
    k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white"; // a see-through logo keeps a clean background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  const as = (type) => new Promise((done) => canvas.toBlob(done, type, 0.82));
  let blob = await as("image/webp");
  if (blob?.type !== "image/webp") blob = await as("image/jpeg"); // Safari cannot write WebP
  if (!blob) throw new Error("The picture could not be read");
  const name = file.name.replace(/\.[^.]*$/, "") || "picture";
  return new File([blob], `${name}.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type });
}
