import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadSitePictures } from "@/lib/site-pictures-page";
import PageHead from "@/components/shell/PageHead";
import SitePictures from "@/components/admin/SitePictures";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home page pictures" };

/** The photos of finished work on the public home pages. */
export default async function HomePagePictures() {
  const pages = await loadSitePictures(await requireStaff());
  if (!pages) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead
        title="Home page pictures"
        sub="Tap a picture to replace it. Never use one that shows a phone number or a private person’s name."
      />
      <SitePictures pages={pages} />
    </div>
  );
}
