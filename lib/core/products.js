// The products on a service's page, from the price list (Prices in the admin and the app). Pure. Only what a visitor may
// see leaves this file: never a cost or a price.
import { priceItem, smallest } from "./pricing.js";
import { OFFER } from "./offer.js";

/** What customers can order from one service: [{ id, name, images, least }], those with a picture first, then by name.
 *  least: "Smallest order: 100", or "". */
export const productsOf = (rows, division, group) =>
  rows
    .map((x) => priceItem(x))
    .filter((x) => x.division === division && x.group === group && x.online && x.name)
    .map((x) => {
      const from = smallest(x);
      return {
        id: x.id,
        name: x.name,
        images: Array.isArray(x.images) ? x.images : [],
        least: from > 1 ? `Smallest order: ${from.toLocaleString("en-NG")}${x.sold === "size" ? " sq ft" : ""}` : "",
      };
    })
    .sort((a, b) => !!b.images.length - !!a.images.length || a.name.localeCompare(b.name));

/** Until the price list has products for a service, its page names what the division makes (lib/core/offer.js). */
export const usualProducts = (division, group) =>
  (division === "prints" ? OFFER.find((o) => o.slug === group)?.items || [] : []).map((name) => ({
    id: name,
    name,
    images: [],
    least: "",
  }));
