import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { isSystemAccount } from "@/lib/core/roles.js";
import { getSettings } from "@/lib/settings";
import { navItemsFor } from "@/lib/nav";
import PageHead from "@/components/shell/PageHead";
import DeviceSwitches from "@/components/shell/DeviceSwitches";
import { Head, Item, Items } from "@/components/ui/rows";

export const metadata = { title: "Settings" };

/** Settings (approved 27 Dec 2026): the company first, then "You", the website's text, and the records. */
export default async function Settings() {
  const staff = await requireStaff();
  const settings = await getSettings();
  const all = navItemsFor(staff, settings.modules, { can, system: isSystemAccount(staff) }).filter(
    (i) => i.section === "settings"
  );
  const group = (g) => all.filter((i) => (i.group || "") === g);
  const list = (g, label) => (
    <Items label={label}>
      {group(g).map((i) => (
        <Item key={i.href} href={i.href} icon={i.icon} title={i.label} sub={i.sub} />
      ))}
    </Items>
  );
  return (
    <div>
      <PageHead title="Settings" />
      <div className="max-w-3xl">
        {group("").length > 0 && list("", "Company")}
        <Head title="You" className={group("").length ? "" : "!mt-0"} />
        {list("You", "You")}
        <DeviceSwitches />
        {["Records", "Website text"].map(
          (g) =>
            group(g).length > 0 && (
              <section key={g}>
                <Head title={g} />
                {list(g, g)}
              </section>
            )
        )}
      </div>
    </div>
  );
}
