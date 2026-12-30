// The pictures on the two home pages that staff can replace (Settings > Website > Home page pictures, web and app), each with a fixed place (`at`: the part to
// keep in view). Pure, so the pages, the admin and
// the Android app agree. The pictures below are real Zulhaco Prints jobs (founders, 30 Dec 2026). Never use one that
// shows a phone number or a private person's name. A replacement is saved in settings/main as `pictures: { [id]: url }`.
const work = (id, file, alt, at) => ({ id, src: `/images/work/work-${file}.webp`, alt, at });

/** In reading order; the grid gives the first one the largest place. */
export const SITE_PICTURES = {
  group: [
    work("group-1", "bagblack", "Black branded carrier bag for a fashion shop"),
    work("group-2", "boxred", "Red rigid gift box tied with a white ribbon"),
    work("group-3", "reunion", "Reunion paper bags and a matching jotter"),
    work("group-4", "van", "Delivery van branded for a bakery", "20% 60%"),
    work("group-5", "cap", "White cap printed with a company name", "50% 40%"),
  ],
  prints: [
    work("prints-1", "bagsblue", "Three full-colour paper bags"),
    work("prints-2", "wall", "Café wall covered in a printed pattern"),
    work("prints-3", "brochure", "Open company brochure"),
    work("prints-4", "pens", "Branded pens laid out in a row"),
    work("prints-5", "noor", "White paper bag with a hang tag and ribbon"),
    work("prints-6", "caps", "Two branded caps, one white and one black", "50% 64%"),
    work("prints-7", "cream", "Printed cartons for a body cream"),
    work("prints-8", "chef", "Pink chef’s jacket with a bakery’s logo", "100% 60%"),
  ],
};

/** The pictures of a page, with the ones staff replaced. */
export const pagePictures = (page, saved = {}) =>
  (SITE_PICTURES[page] || []).map((p) =>
    saved?.[p.id] ? { ...p, src: saved[p.id], alt: "Work finished by Zulhaco", own: true } : p
  );
