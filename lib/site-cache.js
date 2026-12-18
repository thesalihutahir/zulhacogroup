import "server-only";
import { revalidatePath } from "next/cache";
import { forget } from "./memo";

/**
 * Public pages are cached for a minute (ISR). After staff change what they show
 * (content, settings, testimonials, jobs) clear the in-memory copy and the page cache
 * so the change appears on the next visit instead of up to a minute later.
 */
export function refreshPublicSite(prefix = "content:") {
  forget(prefix);
  try {
    revalidatePath("/", "layout");
  } catch (e) {
    console.error("revalidatePath failed", e.message);
  }
}
