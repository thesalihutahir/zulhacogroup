// Makes smaller copies of every image in public/images so phones don't download 2400px files.
// Runs before every build and dev start. Output goes to public/images/_sized/ (not committed), so
// replacing a photo with one of the SAME file name is all an editor needs to do.
// Uses sharp, which Next.js already installs for image work. If sharp can't load, the originals are
// copied under the smaller names so pages still work (just without the saving).
import { readdir, mkdir, copyFile, stat } from "node:fs/promises";
import { join, dirname, relative } from "node:path";

const ROOT = "public/images";
const OUT = join(ROOT, "_sized");
export const WIDTHS = [640, 1200];

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (p !== OUT) yield* walk(p);
    } else if (e.name.endsWith(".webp")) yield p;
  }
}

let sharp = null;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.warn("image-sizes: sharp not available, copying originals instead");
}

let made = 0;
for await (const src of walk(ROOT)) {
  const rel = relative(ROOT, src).replace(/\.webp$/, "");
  const srcTime = (await stat(src)).mtimeMs;
  for (const w of WIDTHS) {
    const out = join(OUT, `${rel}-${w}.webp`);
    try {
      if ((await stat(out)).mtimeMs >= srcTime) continue;
    } catch {}
    await mkdir(dirname(out), { recursive: true });
    if (sharp) await sharp(src).resize({ width: w, withoutEnlargement: true }).webp({ quality: 74 }).toFile(out);
    else await copyFile(src, out);
    made++;
  }
}
console.log(`image-sizes: ${made} file(s) written`);
