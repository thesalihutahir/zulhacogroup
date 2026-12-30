import { SITE_PICTURES, pagePictures } from "@/lib/core/site-pictures.js";
import { getSettings } from "@/lib/settings";
import { can } from "@/lib/rbac";

/** Who may change a page's pictures: whoever publishes that division's website; for the Group's page, any of them. */
export const mayChange = (staff, page) => can(staff, "content:publish", page);
const TITLES = { group: "Zulhaco Group home page", prints: "Zulhaco Prints home page" };

/** The pictures of finished work on the home pages, for the website's page and the app. null: not for this person. */
export async function loadSitePictures(staff) {
  const pages = Object.keys(SITE_PICTURES).filter((p) => mayChange(staff, p));
  if (!pages.length) return null;
  const { pictures } = await getSettings();
  return pages.map((page) => ({ page, title: TITLES[page], pictures: pagePictures(page, pictures) }));
}
