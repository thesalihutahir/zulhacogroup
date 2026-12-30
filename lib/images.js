// Image registry. Every image has a placeholder .webp until the real photo is dropped in with the SAME file name.
const list = (world, names) => names.map((n) => [n, world]);
export const IMAGE_NAMES = {
  group: ["group-hero", "group-about", "group-ethics", "group-texture"],
  prints: [
    "prints-hero",
    "prints-cards",
    "prints-posters",
    "prints-banners",
    "prints-packaging",
    "prints-brochures",
    "prints-design",
    "prints-finish",
    "prints-souvenirs",
  ],
  multimedia: ["mm-hero", "mm-photo", "mm-cinema", "mm-commercial", "mm-social", "mm-design", "mm-events", "mm-edit"],
  apparel: [
    "ap-hero",
    "ap-tailoring",
    "ap-uniforms",
    "ap-merch",
    "ap-embroidery",
    "ap-swatches",
    "ap-lookbook",
    "ap-fitting",
  ],
  aid: ["aid-hero", "aid-education", "aid-community", "aid-relief", "aid-transparency", "aid-donate"],
};
const WORLD_OF = Object.fromEntries(Object.entries(IMAGE_NAMES).flatMap(([w, ns]) => ns.map((n) => [n, w])));
export const imageSrc = (name) => `/images/${WORLD_OF[name] || "group"}/${name}.webp`;

/** Image sets for services without a photo of their own, in the order of the services in site.json. */
export const WORLD_IMAGES = {
  prints: ["prints-design", "prints-brochures", "prints-banners", "prints-souvenirs", "prints-packaging"],
  multimedia: ["mm-design", "mm-photo", "mm-cinema", "mm-commercial", "mm-social", "mm-events", "mm-edit"],
  apparel: ["ap-tailoring", "ap-uniforms", "ap-merch", "ap-embroidery", "ap-swatches", "ap-lookbook", "ap-fitting"],
  aid: ["aid-education", "aid-community", "aid-relief", "aid-donate", "aid-transparency"],
};
export const HERO_OF = { prints: "prints-design", multimedia: "mm-hero", apparel: "ap-hero", aid: "aid-hero" };
export const serviceImage = (world, i) => {
  const l = WORLD_IMAGES[world] || [];
  return l.length ? l[i % l.length] : "group-hero";
};
