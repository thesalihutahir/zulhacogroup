"use client";
import { useMemo, useState } from "react";
import { useInbox } from "@/components/shell/NotificationBell";
import CommandPalette from "@/components/shell/CommandPalette";
import SlideFrame from "@/components/shell/SlideFrame";
import { play } from "@/lib/sound";
import { sectionOf } from "@/lib/nav";
import { useLeaveAdmin } from "@/components/shell/leave";

/** Admin frame: the side menu with the six sections, search and notifications. */
export default function AdminNav({ items, sections, me, children }) {
  const [search, setSearch] = useState(false),
    inbox = useInbox(),
    leave = useLeaveAdmin();
  const extra = useMemo(
    () => ({
      openSearch: () => {
        play("tap", { voice: "admin" });
        setSearch(true);
      },
      inbox,
    }),
    [inbox]
  );
  return (
    <>
      <SlideFrame
        sections={sections}
        me={{ ...me, sub: me.roles, href: "/admin/me" }}
        counts={{ ...inbox.data.counts, settings: inbox.data.unread }}
        current={sectionOf}
        onSignOut={leave}
        extra={extra}
      >
        {children}
      </SlideFrame>
      <CommandPalette items={items} open={search} onOpenChange={setSearch} />
    </>
  );
}
