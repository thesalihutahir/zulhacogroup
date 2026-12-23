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
import PillNav from "@/components/shell/PillNav";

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

function UserMenu({ me, align = "end", onAppearance, tab = false, active = false, tabClass = "" }) {
  return (
    <DropdownMenu
      align={align}
      trigger={({ toggle }) =>
        tab ? (
          <button type="button" onClick={toggle} aria-label="Account menu" className={tabClass}>
            <Avatar name={me.name} src={me.photo} size={active ? 24 : 26} />
            {active ? <span className="truncate">Profile</span> : <span className="sr-only">Profile</span>}
          </button>
        ) : (
          <button
            type="button"
            onClick={toggle}
            aria-label="Account menu"
            className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-tint"
          >
            <Avatar name={me.name} src={me.photo} />
          </button>
        )
      }
      items={[
        { label: me.name, icon: "user", disabled: true },
        { label: me.roles, icon: me.isProtected ? "lock" : "shield", disabled: true },
        { divider: true },
        { label: "My profile", icon: "user", href: "/admin/me" },
        ...(me.employee === false ? [] : [{ label: "My pay", icon: "wallet", href: "/admin/me/pay" }]),
        { label: "Security", icon: "shield", href: "/admin/security" },
        ...(onAppearance ? [{ label: "Appearance", icon: "sun", onClick: onAppearance }] : []),
        { label: "View public site", icon: "globe", href: "/" },
        { label: "Sign out", icon: "logout", onClick: leave, danger: true },
      ]}
    />
  );
}

const FILLED =
  "grid h-11 w-11 place-items-center rounded-full bg-card text-fg shadow-sm transition-transform active:scale-95";
const ON_RAIL = "nav-idle grid h-11 w-11 place-items-center rounded-full transition-colors";
const RoundButton = ({ icon, label, onClick, className = FILLED }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} className={className}>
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
              className={`flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-base font-medium no-underline transition-colors ${on(path, i.href, i.exact) ? "chip-on" : "bg-card text-fg"}`}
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
 *  Phone: logo with round search and bell buttons on top, the floating pill nav bar below (Home, Requests, New, Orders, Profile). Every page is on the Home menu and in search.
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
    { href: "/admin", label: "Home", icon: "home", exact: true },
    byHref("/admin/requests"),
    canCreate ? { href: "/admin/requests/new", label: "New", icon: "plus", main: true } : null,
    byHref("/admin/orders"),
  ].filter(Boolean);
  const hubActive = (h) => (h.id === "today" ? path === "/admin" : hubId === h.id);

  return (
    <div
      className={`min-h-screen bg-canvas [--tabbar:96px] sm:pl-[100px] sm:[--tabbar:0px] print:bg-white print:pl-0 ${panel ? "lg:pl-[340px]" : "lg:pl-[108px]"}`}
    >
      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center gap-2.5 bg-canvas/90 px-4 backdrop-blur safe-t print:hidden sm:hidden">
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
        <p className="min-w-0 flex-1 truncate text-base font-medium text-muted">
          {hub && hub.id !== "today" ? hub.label : ""}
        </p>
        <RoundButton icon="search" label="Search" onClick={openSearch} />
        <NotificationBell inbox={inbox} className={FILLED} />
      </header>

      {/* Floating rail: hubs (tablet and desktop) */}
      <nav
        aria-label="Admin hubs"
        className="nav-surface no-scrollbar fixed bottom-3 left-3 top-3 z-30 hidden w-[76px] flex-col items-center gap-1 overflow-y-auto rounded-[38px] py-4 print:hidden sm:flex lg:w-[84px]"
      >
        <Link
          href="/admin"
          aria-label="Zulhaco admin home"
          className="mb-3 grid place-items-center text-current no-underline"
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
            className={`flex w-[64px] flex-col items-center gap-1 rounded-[22px] py-2.5 text-[11px] font-medium no-underline transition-colors ${hubActive(h) ? "nav-on font-semibold" : "nav-idle"}`}
          >
            <Icon name={h.icon} size={22} />
            {h.label}
          </Link>
        ))}
        <div className="mt-auto flex flex-col items-center gap-1 pt-3">
          <RoundButton icon="search" label="Search (Ctrl K)" onClick={openSearch} className={ON_RAIL} />
          <NotificationBell inbox={inbox} className={ON_RAIL} />
          <UserMenu me={me} align="start" />
        </div>
      </nav>

      {/* Desktop side panel: the current hub's pages */}
      {panel && (
        <aside
          aria-label={`${hub?.label || "Section"} pages`}
          className="fixed bottom-3 left-[108px] top-3 z-20 hidden w-[220px] flex-col overflow-y-auto rounded-[28px] bg-card p-3 shadow-sm print:hidden lg:flex"
        >
          <p className="px-3 pb-3 pt-2 text-[22px] font-bold tracking-[-0.03em]">{hub?.label}</p>
          <ul className="grid gap-0.5">
            {hubItems.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={on(path, i.href, i.exact) ? "page" : undefined}
                  className={`flex min-h-[44px] items-center gap-3 rounded-full px-3.5 text-base no-underline transition-colors ${on(path, i.href, i.exact) ? "chip-on font-medium" : "text-fg hover:bg-tint"}`}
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

      {/* Phone: the floating pill nav bar */}
      <PillNav
        label="Admin"
        items={[
          ...phoneTabs.map((i) => ({
            href: i.href,
            label: i.label === "Dashboard" ? "Home" : i.label,
            icon: i.main ? "plus" : i.icon,
            main: i.main,
            active: !i.main && on(path, i.href, i.exact) && path !== "/admin/requests/new",
          })),
          {
            key: "profile",
            label: "Profile",
            icon: "user",
            active: path.startsWith("/admin/me") || path.startsWith("/admin/security"),
            render: (cls) => (
              <UserMenu
                me={me}
                tab
                tabClass={cls}
                active={path.startsWith("/admin/me") || path.startsWith("/admin/security")}
                onAppearance={() => setMenu(true)}
              />
            ),
          },
        ]}
      />

      <CommandPalette items={items} open={search} onOpenChange={setSearch} />
      <Modal open={menu} onClose={() => setMenu(false)} title="Appearance" size="sm">
        <div className="flex items-center justify-between rounded-row bg-tint px-3 py-2">
          <span className="text-sm text-muted">Light, dark or follow this device</span>
          <ThemeToggle compact />
        </div>
      </Modal>
      <main className="px-4 pb-[calc(112px+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-10 sm:pt-6 lg:px-8 lg:pt-7 print:p-0">
        <div className="mx-auto w-full min-w-0 max-w-[1200px] [overflow-x:clip]">
          {!path.startsWith("/admin/hub/") && <HubChips items={hubItems} path={path} />}
          {children}
        </div>
      </main>
    </div>
  );
}
