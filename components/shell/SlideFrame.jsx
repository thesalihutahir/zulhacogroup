"use client";
import Link from "@/components/ui/Link";
import { usePathname } from "@/lib/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Avatar } from "@/components/ui/core";
import { ShellContext } from "@/components/shell/shell-context";
import { useSlide } from "@/components/shell/useSlide";
import { useEscape } from "@/lib/hooks";
import { play } from "@/lib/sound";

const ITEM =
  "flex h-[52px] w-[222px] items-center gap-3.5 rounded-2xl px-4 text-left text-[16px] font-medium no-underline transition-colors lg:h-12 lg:w-[220px] lg:text-[15px]";
const tap = () => play("tap", { voice: "admin" });

/** The side menu: who is signed in, the main screens, and sign out at the bottom. `current(path)`: the open screen's id. */
function SideMenu({ sections, me, counts, current, onSignOut }) {
  const path = usePathname() || "/";
  const [going, setGoing] = useState(null); // the pressed item lights up at once, before its page arrives
  useEffect(() => setGoing(null), [path]);
  const now = going || current(path);
  return (
    <>
      <Link
        href={me.href}
        onClick={tap}
        className="mb-8 flex items-center gap-3 pr-5 text-white no-underline"
        aria-label={`${me.name}, my profile`}
      >
        <Avatar name={me.name} src={me.photo} size={44} className="!rounded-[14px]" />
        <span className="min-w-0">
          <span className="block truncate text-[18px] font-semibold leading-tight tracking-[-0.02em]">
            Hello, {me.name.split(/[\s@]/)[0]}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-white/70 [text-wrap:pretty]">{me.sub}</span>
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
                  tap();
                }}
                className={`${ITEM} ${on ? "bg-white text-deep" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon name={s.icon} size={22} />
                {s.label}
                {/* The page itself shows its number, except Email, whose number is the emails not read. */}
                {counts[s.id] > 0 && (!on || s.id === "mail") && (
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
        onClick={onSignOut}
        className={`${ITEM} mt-auto shrink-0 text-white/80 hover:bg-white/10 hover:text-white`}
      >
        <Icon name="logout" size={22} />
        Sign out
      </button>
    </>
  );
}

/** The signed-in frame, for the admin and the client account (approved 27 Dec 2026). Phones and tablets: the page
 *  slides aside with a swipe or the menu button and the side menu is behind it. Computers: the same menu stays on the
 *  left. There is no bottom bar. `extra`: what else the page headers may use (search, notifications). */
export default function SlideFrame({ sections, me, counts = {}, current, onSignOut, extra, children }) {
  const path = usePathname() || "/";
  const menuBtn = useRef(null),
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
  const shell = useMemo(() => ({ ...extra, openMenu: show, menuBtn, menuOpen: open }), [extra, show, open]);
  return (
    <ShellContext.Provider value={shell}>
      <div ref={slide.stage} className="admin-stage bg-deep print:bg-white">
        <nav ref={side} aria-label="Menu" className="admin-side bg-deep print:hidden" data-open={open ? "" : undefined}>
          <SideMenu sections={sections} me={me} counts={counts} current={current} onSignOut={onSignOut} />
        </nav>
        <div ref={slide.page} className="admin-page bg-canvas print:bg-white">
          <div ref={slide.inner} inert={open} className="min-h-dvh">
            <PageFrame>{children}</PageFrame>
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
    </ShellContext.Provider>
  );
}

/** The page's own space inside the frame, also used without a menu for a visitor who has not signed in. */
export const PageFrame = ({ children }) => (
  <main
    id="main"
    tabIndex={-1}
    className="mx-auto w-full max-w-[1280px] px-4 pb-10 pt-[max(12px,env(safe-area-inset-top))] outline-none sm:px-6 lg:px-8 lg:pt-7 print:max-w-none print:p-0"
  >
    {children}
  </main>
);
