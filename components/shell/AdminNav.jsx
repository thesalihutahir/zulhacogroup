"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { Icon, Avatar, IconButton } from "@/components/ui/core";
import { DropdownMenu, Modal } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";
import NotificationBell, { useInbox } from "@/components/shell/NotificationBell";
import CommandPalette from "@/components/shell/CommandPalette";

const on = (p, h, exact) => (h === "/admin" || exact ? p === h : p === h || p.startsWith(h + "/"));
async function leave() {
  // Saved pages and unsent actions belong to this person: remove them from the device on sign-out.
  try {
    const { listOutbox, clearOutbox } = await import("@/lib/offline/outbox");
    const n = (await listOutbox()).length;
    if (
      n &&
      !window.confirm(`${n} action${n > 1 ? "s" : ""} saved offline have not been sent yet. Sign out and discard them?`)
    )
      return;
    await clearOutbox();
  } catch {}
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k.endsWith("-pages")).map((k) => caches.delete(k)));
  } catch {}
  await fetch("/api/session", { method: "DELETE" });
  try {
    await signOut(fbAuth());
  } catch {}
  window.location.assign("/admin/login");
}

function UserMenu({ me, align = "end" }) {
  return (
    <DropdownMenu
      align={align}
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label="Account menu"
          className="flex items-center gap-2 rounded-full p-1 transition hover:bg-panel"
        >
          <Avatar name={me.name} />
        </button>
      )}
      items={[
        { label: me.name, icon: "user", disabled: true },
        { label: me.roles, icon: me.isProtected ? "lock" : "shield", disabled: true },
        { divider: true },
        { label: "My profile", icon: "user", href: "/admin/me" },
        ...(me.employee === false ? [] : [{ label: "My pay", icon: "wallet", href: "/admin/me/pay" }]),
        { label: "Security", icon: "shield", href: "/admin/security" },
        { label: "View public site", icon: "globe", href: "/" },
        { label: "Sign out", icon: "logout", onClick: leave, danger: true },
      ]}
    />
  );
}

const SearchButton = ({ open, wide = false }) =>
  wide ? (
    <button
      type="button"
      onClick={open}
      aria-label="Search"
      className="flex h-10 w-full items-center gap-2 rounded-xl border border-line px-3 text-sm text-muted transition hover:bg-panel"
    >
      <Icon name="search" size={17} />
      Search<kbd className="ml-auto rounded bg-panel px-1.5 text-xs">Ctrl K</kbd>
    </button>
  ) : (
    <button
      type="button"
      onClick={open}
      aria-label="Search"
      className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-panel"
    >
      <Icon name="search" size={21} />
    </button>
  );

/** Admin navigation: phone bottom tabs + "More" sheet, tablet rail, desktop sidebar. */
export default function AdminNav({ items, me, children }) {
  const path = usePathname() || "/admin";
  const [more, setMore] = useState(false),
    [search, setSearch] = useState(false),
    inbox = useInbox();
  const openSearch = () => setSearch(true);
  const phoneTabs = items.filter((i) => i.phone).slice(0, 3),
    rest = items.filter((i) => !phoneTabs.includes(i));
  const sections = [...new Set(items.map((i) => i.section))];
  const current = items.filter((i) => on(path, i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <div className="min-h-screen bg-page sm:pl-[84px] lg:pl-64 print:pl-0">
      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex h-14 print:hidden items-center justify-between bg-page/90 px-4 backdrop-blur safe-t sm:hidden">
        <p className="text-lg">{current?.label || "Admin"}</p>
        <div className="flex items-center">
          <SearchButton open={openSearch} />
          <NotificationBell inbox={inbox} />
          <ThemeToggle compact />
          <UserMenu me={me} />
        </div>
      </header>
      {/* Tablet rail */}
      <nav
        aria-label="Admin"
        className="print:hidden no-scrollbar fixed inset-y-0 left-0 z-30 hidden w-[84px] flex-col items-center gap-1 overflow-y-auto border-r border-line bg-card py-4 sm:flex lg:hidden"
      >
        <Link href="/admin" className="mb-2 text-xs text-muted no-underline">
          Admin
        </Link>
        {items.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on(path, i.href, i.exact) ? "page" : undefined}
            className={`flex w-[68px] flex-col items-center gap-1 rounded-xl py-2 text-[11px] no-underline transition ${on(path, i.href, i.exact) ? "bg-tint text-link" : "text-muted hover:bg-panel"}`}
          >
            <Icon name={i.icon} size={22} />
            {i.label}
          </Link>
        ))}
        <div className="mt-auto flex flex-col items-center gap-2 pt-3">
          <SearchButton open={openSearch} />
          <NotificationBell inbox={inbox} />
          <ThemeToggle compact className="!flex-col" />
          <UserMenu me={me} align="start" />
        </div>
      </nav>
      {/* Desktop sidebar */}
      <aside className="print:hidden fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-card lg:flex">
        <div className="flex h-[72px] items-center justify-between px-6">
          <img src="/brand/logo-group.svg" alt="Zulhaco Group" className="h-9 w-auto" />
          <NotificationBell inbox={inbox} />
        </div>
        <div className="px-3 pb-3">
          <SearchButton open={openSearch} wide />
        </div>
        <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 pb-4">
          {sections.map((s) => (
            <div key={s} className="mb-4">
              <p className="kicker !mb-1 px-3 !text-[11px]">{s}</p>
              {items
                .filter((i) => i.section === s)
                .map((i) => (
                  <Link
                    key={i.href}
                    href={i.href}
                    aria-current={on(path, i.href, i.exact) ? "page" : undefined}
                    className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 no-underline transition ${on(path, i.href, i.exact) ? "bg-tint text-link" : "hover:bg-panel"}`}
                  >
                    <Icon name={i.icon} size={19} />
                    {i.label}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-2 border-t border-line p-4">
          <div className="flex min-w-0 items-center gap-3">
            <UserMenu me={me} align="start" />
            <div className="min-w-0 text-sm">
              <p className="truncate">{me.name}</p>
              <p className="truncate text-xs text-muted">{me.roles}</p>
            </div>
          </div>
          <ThemeToggle compact />
        </div>
      </aside>
      {/* Phone bottom tabs */}
      <nav
        aria-label="Admin"
        className="print:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-card/95 px-2 pt-1.5 backdrop-blur safe-b sm:hidden"
      >
        {phoneTabs.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on(path, i.href, i.exact) ? "page" : undefined}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] no-underline ${on(path, i.href, i.exact) ? "text-link" : "text-muted"}`}
          >
            <Icon name={i.icon} size={22} />
            {i.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMore(true)}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] text-muted"
        >
          <Icon name="menu" size={22} />
          More
        </button>
      </nav>
      <CommandPalette items={items} open={search} onOpenChange={setSearch} />
      <Modal open={more} onClose={() => setMore(false)} title="More" size="sm">
        <ul className="grid grid-cols-3 gap-3">
          {rest.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                onClick={() => setMore(false)}
                className="flex flex-col items-center gap-2 rounded-xl2 bg-panel/60 p-3 text-center text-xs no-underline"
              >
                <Icon name={i.icon} size={24} />
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </Modal>
      <main className="px-4 pb-[96px] pt-4 sm:px-6 sm:pb-8 sm:pt-6 lg:px-10 lg:pt-8">
        <div className="mx-auto w-full max-w-[1280px]">{children}</div>
      </main>
    </div>
  );
}
