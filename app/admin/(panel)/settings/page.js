import PageHead from "@/components/shell/PageHead";
import DeviceSwitches from "@/components/shell/DeviceSwitches";
import { Rows } from "@/components/admin/settings/SettingsList";
import { settingsRows } from "@/lib/nav";
import { myPages } from "@/lib/settings-menu";

export const metadata = { title: "Settings" };

/** Settings (made shorter 28 Dec 2026): one list for the company, then the choices kept on this device. */
export default async function Settings() {
  const rows = settingsRows(await myPages());
  return (
    <div>
      <PageHead title="Settings" />
      <div className="max-w-2xl">
        {rows.length > 0 && <Rows label="Company" items={rows} />}
        <DeviceSwitches />
      </div>
    </div>
  );
}
