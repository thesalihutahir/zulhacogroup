import { imageSrc } from "@/lib/images";

const WIDTHS = [640, 1200]; // made by scripts/image-sizes.mjs before every build
const set = (src) => {
  const base = src.replace(/^\/images\//, "/images/_sized/").replace(/\.webp$/, "");
  return [...WIDTHS.map((w) => `${base}-${w}.webp ${w}w`), `${src} 2400w`].join(", ");
};

/** Responsive, lazy image from the registry. Replace the file in public/images/<world>/ to change it everywhere
 *  (smaller copies are made automatically at build time).
 *  `sizes` tells the browser how wide the image shows, so phones fetch the 640 or 1200px copy.
 *  With `mobile`, phones (under 640px) get the portrait "-mobile" version of the image instead. */
export default function WorldImage({
  name,
  alt = "",
  className = "",
  ratio = "aspect-[4/3]",
  priority = false,
  mobile = false,
  sizes = "100vw",
}) {
  const src = imageSrc(name);
  const img = (
    <img
      src={src}
      srcSet={set(src)}
      sizes={sizes}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      className={`${ratio} w-full object-cover ${className}`}
    />
  );
  if (!mobile) return img;
  const m = src.replace(".webp", "-mobile.webp");
  return (
    <picture>
      <source media="(max-width: 639px)" srcSet={set(m).replace(`${m} 2400w`, `${m} 1080w`)} sizes="100vw" />
      {img}
    </picture>
  );
}
