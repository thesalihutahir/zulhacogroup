"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Avatar } from "@/components/ui/core";
import { useInbox } from "@/components/shell/NotificationBell";
import CommandPalette from "@/components/shell/CommandPalette";
import { ShellContext } from "@/components/shell/shell-context";
import { useSlide } from "@/components/shell/useSlide";
import { useEscape } from "@/lib/hooks";
import { play } from "@/lib/sound";
import { sectionOf } from "@/lib/nav";
import { leave } from "@/components/shell/leave";

const ITEM =
  "flex h-[52px] w-[222px] items-center gap-3.5 rounded-2xl px-4 text-left text-[16px] font-medium no-underline transition-colors lg:h-12 lg:w-[220px] lg:text-[15px]";

/** The side menu: who is signed in, the six sections, and sign out at the bottom. */
function SideMenu({ sections, me, counts, onGo }) {
  const path = usePathname() || "/admin";
  const [going, setGoing] = useState(null); // the pressed item lights up at once, before its page arrives
  useEffect(() => setGoing(null), [path]);
  const now = going || sectionOf(path);
  return (
    <>
      <Link
        href="/admin/me"
        onClick={onGo}
        className="mb-8 flex items-center gap-3 pr-4 text-white no-underline"
        aria-label={`${me.name}, my details`}
      >
        <Avatar name={me.name} src={me.photo} size={44} className="!rounded-[14px]" />
        <span className="min-w-0">
          <span className="block truncate text-[18px] font-semibold leading-tight tracking-[-0.02em]">
            Hello, {me.name.split(" ")[0]}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-white/70">{me.roles}</span>
        </span>
      </Link>
      <ul className="grid gap-0.5">
        {sections.map((s) => {
          const on = now === s.id;
          return (
            <li key={s.id}>
              <Link
                href={s.href}
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  setGoing(s.id);
                  onGo();
                }}
                className={`${ITEM} ${on ? "bg-white text-deep" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon name={s.icon} size={22} />
                {s.label}
                {counts[s.id] > 0 && !on && (
                  <span className="ml-auto grid h-[22px] min-w-[22px] place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-on-primary">
                    {counts[s.id] > 9 ? "9+" : counts[s.id]}
                    <span className="sr-only"> waiting</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={leave}
        className={`${ITEM} mt-auto shrink-0 text-white/80 hover:bg-white/10 hover:text-white`}
      >
        <Icon name="logout" size={22} />
        Sign out
      </button>
    </>
  );
}

/** Admin frame (approved 27 Dec 2026). Phones and tablets: the page slides aside with a swipe or the menu button and
 *  the side menu is behind it. Computers: the same menu stays on the left. There is no bottom bar. */
export default function AdminNav({ items, sections, me, children }) {
  const path = usePathname() || "/admin";
  const [search, setSearch] = useState(false),
    inbox = useInbox(),
    menuBtn = useRef(null),
    side = useRef(null);
  const slide = useSlide(),
    { open, show, hide, forget } = slide;
  useEscape(hide, open);
  // A new page starts at its top and closes the menu.
  const was = useRef(path);
  useEffect(() => {
    if (was.current === path) return;
    was.current = path;
    forget();
    hide();
  }, [path, forget, hide]);
  // The keyboard goes into the menu when it opens and back to the menu button when it closes.
  const opened = useRef(false);
  useEffect(() => {
    if (open) side.current?.focus({ preventScroll: true });
    else if (opened.current) menuBtn.current?.focus({ preventScroll: true });
    opened.current = open;
  }, [open]);
  const shell = useMemo(
    () => ({
      openMenu: show,
      openSearch: () => {
        play("tap", { voice: "admin" });
        setSearch(true);
      },
      inbox,
      menuBtn,
      menuOpen: open,
    }),
    [show, inbox, open]
  );
  const counts = { ...inbox.data.counts, settings: inbox.data.unread };

  return (
    <ShellContext.Provider value={shell}>
      <div ref={slide.stage} className="admin-stage bg-deep print:bg-white">
        <nav ref={side} aria-label="Menu" className="admin-side bg-deep print:hidden" data-open={open ? "" : undefined}>
          <SideMenu sections={sections} me={me} counts={counts} onGo={() => play("tap", { voice: "admin" })} />
        </nav>
        <div ref={slide.page} className="admin-page bg-canvas print:bg-white">
          <div ref={slide.inner} inert={open} className="min-h-dvh">
            <main className="mx-auto w-full max-w-[1280px] px-4 pb-10 pt-[max(12px,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-7 print:max-w-none print:p-0">
              {children}
            </main>
          </div>
          {open && (
            <button
              type="button"
              onClick={hide}
              aria-label="Close menu"
              className="absolute inset-0 z-50 cursor-pointer lg:hidden"
            />
          )}
        </div>
      </div>
      <CommandPalette items={items} open={search} onOpenChange={setSearch} />
    </ShellContext.Provider>
  );
}
