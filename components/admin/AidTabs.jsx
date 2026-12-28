import Link from "@/components/ui/Link";

/** Aid funds and Donations are one subject: these links join the two pages. */
export default function AidTabs({ current }) {
  const tabs = [
    ["/admin/aid", "Funds"],
    ["/admin/donations", "Donations"],
  ];
  return (
    <nav aria-label="Aid" className="inline-flex rounded-full bg-panel p-1 print:hidden">
      {tabs.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={current === href ? "page" : undefined}
          className={`rounded-full px-4 py-1.5 text-sm font-medium no-underline transition ${current === href ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
