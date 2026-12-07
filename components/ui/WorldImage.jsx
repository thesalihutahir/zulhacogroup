import { imageSrc } from "@/lib/images";

/** Responsive, lazy image from the registry. Replace the file in public/images/<world>/ to change it everywhere.
 *  With `mobile`, phones (under 640px) get the portrait "-mobile" version of the image instead. */
export default function WorldImage({ name, alt = "", className = "", ratio = "aspect-[4/3]", priority = false, mobile = false }) {
  const src = imageSrc(name);
  const img = <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"} className={`${ratio} w-full object-cover ${className}`} />;
  if (!mobile) return img;
  return <picture><source media="(max-width: 639px)" srcSet={src.replace(".webp", "-mobile.webp")} />{img}</picture>;
}
