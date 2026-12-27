"use client";
import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/forms";
import { Item, Items } from "@/components/ui/rows";
import { applyTheme } from "@/components/theme/ThemeToggle";
import { play, setSoundOn, soundOn } from "@/lib/sound";

/** Two choices kept on this phone or computer only. */
export default function DeviceSwitches() {
  const [sound, setSound] = useState(true),
    [dark, setDark] = useState(false);
  useEffect(() => {
    setSound(soundOn());
    setDark(document.documentElement.getAttribute("data-theme") === "dark");
  }, []);
  return (
    <Items label="This device" className="mt-3">
      <Item icon="megaphone" title="Action sounds">
        <Switch
          ariaLabel="Action sounds"
          checked={sound}
          onChange={(on) => {
            setSoundOn(on);
            setSound(on);
            if (on) play("success", { voice: "admin", force: true });
          }}
        />
      </Item>
      <Item icon="moon" title="Dark screen">
        <Switch
          ariaLabel="Dark screen"
          checked={dark}
          onChange={(on) => {
            setDark(on);
            try {
              localStorage.setItem("zg-theme", on ? "dark" : "light");
            } catch {}
            applyTheme(on ? "dark" : "light");
            play("tap", { voice: "admin" });
          }}
        />
      </Item>
    </Items>
  );
}
