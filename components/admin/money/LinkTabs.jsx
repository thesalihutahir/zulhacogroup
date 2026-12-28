import Link from "@/components/ui/Link";

/** The filter chips, as links: for lists the server has to work out again. tabs: [{ id, label, href }]. */
export default function LinkTabs({ tabs, value, label, children }) {
  return (
    <nav
      aria-label={label}
      className="-mx-4 flex max-w-[100vw] gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:max-w-full sm:px-0"
    >
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          scroll={false}
          aria-current={value === t.id ? "true" : undefined}
          className={`flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-base font-medium no-underline transition-colors duration-200 ${value === t.id ? "chip-on" : "bg-card text-fg hover:bg-tint"}`}
        >
          {t.label}
        </Link>
      ))}
      {children}
    </nav>
  );
}
