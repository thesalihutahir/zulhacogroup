import { redirect } from "next/navigation";
import PageHead from "@/components/shell/PageHead";
import { Item, Items } from "@/components/ui/rows";
import { SETTINGS_LISTS } from "@/lib/nav";
import { myPages } from "@/lib/settings-menu";

export const Rows = ({ label, items }) => (
  <Items label={label}>
    {items.map((i) => (
      <Item key={i.href} href={i.href} icon={i.icon} title={i.label} sub={i.sub} />
    ))}
  </Items>
);

/** A short list behind one row of the Settings screen (Website, Records). */
export default async function SettingsList({ href }) {
  const { label, group } = SETTINGS_LISTS.find((l) => l.href === href);
  const items = (await myPages()).filter((i) => i.group === group);
  if (!items.length) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title={label} />
      <div className="max-w-2xl">
        <Rows label={label} items={items} />
      </div>
    </div>
  );
}
