import PageHead from "@/components/shell/PageHead";
import { Item, Items } from "@/components/ui/rows";

export const metadata = { title: "Page not found" };

export default function AdminNotFound() {
  return (
    <div className="space-y-5">
      <PageHead
        title="We can’t find that page"
        sub="It may have been moved or removed, or the link is mistyped."
        back="/admin"
      />
      <Items>
        <Item href="/admin" icon="home" title="Home" />
        <Item href="/admin/jobs" icon="briefcase" title="Jobs" />
        <Item href="/admin/notifications" icon="bell" title="Notifications" />
      </Items>
    </div>
  );
}
