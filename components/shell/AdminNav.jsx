"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { fbAuth } from "@/lib/firebase-client";
import { Icon, Avatar } from "@/components/ui/core";
import { DropdownMenu, Modal } from "@/components/ui/overlay";
import ThemeToggle from "@/components/theme/ThemeToggle";
import NotificationBell, { useInbox } from "@/components/shell/NotificationBell";
import CommandPalette from "@/components/shell/CommandPalette";
import { HUBS } from "@/lib/nav";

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
          className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-tint"
        >
          <Avatar name={me.name} src={me.photo} />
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

const RoundButton = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className="grid h-11 w-11 place-items-center rounded-full text-fg transition-colors hover:bg-tint"
  >
    <Icon name={icon} size={21} />
  </button>
);

/** Pages of one hub as chips (phones and tablets; desktop shows them in the side panel). */
function HubChips({ items, path }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label="Section" className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden">
      <ul className="flex gap-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              aria-current={on(path, i.href, i.exact) ? "page" : undefined}
              className={`flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-medium no-underline shadow-sm transition-colors ${on(path, i.href, i.exact) ? "bg-band text-on-band" : "bg-card text-fg"}`}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Admin navigation (approved redesign): hubs instead of one long list.
 *  Phone: top bar, bottom tabs (Today, Requests, + New, Orders, Menu) and a menu sheet.
 *  Tablet: floating icon rail of hubs + page chips. Desktop: floating rail + a side panel listing the hub's pages. */
export default function AdminNav({ items, me, canCreate = false, children }) {
  const path = usePathname() || "/admin";
  const [menu, setMenu] = useState(false),
    [search, setSearch] = useState(false),
    inbox = useInbox();
  const openSearch = () => setSearch(true);
  const current = items.filter((i) => on(path, i.href, i.exact)).sort((a, b) => b.href.length - a.href.length)[0];
  const hubs = HUBS.filter((h) => h.id === "today" || items.some((i) => i.hub === h.id));
  const hubId = path.startsWith("/admin/hub/")
    ? path.split("/")[3]
    : current?.hub || (path === "/admin" ? "today" : null);
  const hub = hubs.find((h) => h.id === hubId);
  const hubItems = items.filter((i) => i.hub === hubId && i.hub !== "today");
  const panel = hubItems.length > 1;
  const byHref = (h) => items.find((i) => i.href === h);
  const phoneTabs = [
    { href: "/admin", label: "Today", icon: "home", exact: true },
    byHref("/admin/requests"),
    canCreate ? { href: "/admin/requests/new", label: "New", icon: "plus", main: true } : null,
    byHref("/admin/orders"),
  ].filter(Boolean);
  const hubActive = (h) => (h.id === "today" ? path === "/admin" : hubId === h.id);

  return (
    <div
      className={`min-h-screen bg-canvas [--tabbar:76px] sm:pl-[100px] sm:[--tabbar:0px] print:pl-0 ${panel ? "lg:pl-[340px]" : "lg:pl-[108px]"}`}
    >
      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-1 bg-canvas/90 px-3 backdrop-blur safe-t print:hidden sm:hidden">
        <Link href="/admin" aria-label="Zulhaco admin home" className="grid h-11 w-11 place-items-center text-fg">
          <span
            aria-hidden="true"
            className="inline-block aspect-[2616/2544] h-8 bg-current"
            style={{
              WebkitMask: "url(/brand/logo-group.svg) center / contain no-repeat",
              mask: "url(/brand/logo-group.svg) center / contain no-repeat",
            }}
          />
        </Link>
        <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-muted">{hub?.label || "Admin"}</p>
        <RoundButton icon="search" label="Search" onClick={openSearch} />
        <NotificationBell inbox={inbox} />
        <UserMenu me={me} />
      </header>

      {/* Floating rail: hubs (tablet and desktop) */}
      <nav
        aria-label="Admin hubs"
        className="no-scrollbar fixed bottom-3 left-3 top-3 z-30 hidden w-[76px] flex-col items-center gap-1 overflow-y-auto rounded-[28px] bg-card py-4 shadow-md print:hidden sm:flex lg:w-[84px]"
      >
        <Link
          href="/admin"
          aria-label="Zulhaco admin home"
          className="mb-3 grid place-items-center text-fg no-underline"
        >
          <span
            aria-hidden="true"
            className="inline-block aspect-[2616/2544] h-9 bg-current"
            style={{
              WebkitMask: "url(/brand/logo-group.svg) center / contain no-repeat",
              mask: "url(/brand/logo-group.svg) center / contain no-repeat",
            }}
          />
        </Link>
        {hubs.map((h) => (
          <Link
            key={h.id}
            href={h.href}
            aria-current={hubActive(h) ? "page" : undefined}
            className={`flex w-[64px] flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-medium no-underline transition-colors ${hubActive(h) ? "bg-band text-on-band" : "text-muted hover:bg-tint hover:text-fg"}`}
          >
            <Icon name={h.icon} size={22} />
            {h.label}
          </Link>
        ))}
        <div className="mt-auto flex flex-col items-center gap-1 pt-3">
          <RoundButton icon="search" label="Search (Ctrl K)" onClick={openSearch} />
          <NotificationBell inbox={inbox} />
          <UserMenu me={me} align="start" />
        </div>
      </nav>

      {/* Desktop side panel: the current hub's pages */}
      {panel && (
        <aside
          aria-label={`${hub?.label || "Section"} pages`}
          className="fixed bottom-3 left-[108px] top-3 z-20 hidden w-[220px] flex-col overflow-y-auto rounded-[24px] bg-card p-3 shadow-sm print:hidden lg:flex"
        >
          <p className="px-3 pb-2 pt-1 text-[17px] font-semibold">{hub?.label}</p>
          <ul className="grid gap-0.5">
            {hubItems.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={on(path, i.href, i.exact) ? "page" : undefined}
                  className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[15px] no-underline transition-colors ${on(path, i.href, i.exact) ? "bg-tint font-medium text-link" : "text-fg hover:bg-tint"}`}
                >
                  <Icon name={i.icon} size={18} />
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex items-center justify-between gap-2 rounded-xl bg-tint/60 px-3 py-2">
            <span className="text-xs text-muted">Theme</span>
            <ThemeToggle compact />
          </div>
        </aside>
      )}

      {/* Phone bottom tabs */}
      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-40 bg-card/95 shadow-[0_-1px_0_rgb(var(--c-line)/0.7)] backdrop-blur safe-b print:hidden sm:hidden"
      >
        <ul
          className="grid items-end px-1 pt-1"
          style={{ gridTemplateColumns: `repeat(${phoneTabs.length + 1}, minmax(0, 1fr))` }}
        >
          {phoneTabs.map((i) => (
            <li key={i.href}>
              {i.main ? (
                <Link
                  href={i.href}
                  className="flex flex-col items-center gap-0.5 pb-1.5 text-[11px] font-semibold text-fg no-underline"
                >
                  <span className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary shadow-md ring-4 ring-card transition-transform active:scale-95">
                    <Icon name="plus" size={26} />
                  </span>
                  {i.label}
                </Link>
              ) : (
                <Link
                  href={i.href}
                  aria-current={on(path, i.href, i.exact) ? "page" : undefined}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium no-underline ${on(path, i.href, i.exact) ? "text-fg" : "text-muted"}`}
                >
                  <span
                    className={`grid h-8 w-12 place-items-center rounded-full ${on(path, i.href, i.exact) ? "bg-tint text-link" : ""}`}
                  >
                    <Icon name={i.icon} size={22} />
                  </span>
                  {i.label === "Dashboard" ? "Today" : i.label}
                </Link>
              )}
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMenu(true)}
              className="flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted"
            >
              <span className="grid h-8 w-12 place-items-center rounded-full">
                <Icon name="menu" size={22} />
              </span>
              Menu
            </button>
          </li>
        </ul>
      </nav>

      <CommandPalette items={items} open={search} onOpenChange={setSearch} />
      <Modal open={menu} onClose={() => setMenu(false)} title="Menu" size="sm">
        <div className="grid gap-5">
          {hubs
            .filter((h) => h.id !== "today")
            .map((h) => (
              <section key={h.id} aria-labelledby={`hub-${h.id}`}>
                <h2 id={`hub-${h.id}`} className="mb-2 !text-[15px] !font-semibold">
                  {h.label}
                </h2>
                <ul className="grid grid-cols-3 gap-2">
                  {items
                    .filter((i) => i.hub === h.id)
                    .map((i) => (
                      <li key={i.href}>
                        <Link
                          href={i.href}
                          onClick={() => setMenu(false)}
                          className="flex h-full flex-col items-center gap-1.5 rounded-row bg-tint px-2 py-3 text-center text-xs text-fg no-underline"
                        >
                          <Icon name={i.icon} size={22} />
                          {i.label}
                        </Link>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          <div className="flex items-center justify-between rounded-row bg-tint px-3 py-2">
            <span className="text-sm text-muted">Appearance</span>
            <ThemeToggle compact />
          </div>
        </div>
      </Modal>
      <main className="px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-10 sm:pt-6 lg:px-8 lg:pt-7">
        <div className="mx-auto w-full max-w-[1200px]">
          {!path.startsWith("/admin/hub/") && <HubChips items={hubItems} path={path} />}
          {children}
        </div>
      </main>
    </div>
  );
}
