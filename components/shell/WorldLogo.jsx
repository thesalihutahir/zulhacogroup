/** The logo drawn in the current palette's foreground colour, so it follows every division and dark mode. */
export default function WorldLogo({ world = "group", className = "h-10", label }) {
  const src = `/brand/logo-${["prints", "multimedia", "apparel", "aid"].includes(world) ? world : "group"}.svg`;
  return (
    <span
      role={label === "" ? undefined : "img"}
      aria-hidden={label === "" ? "true" : undefined}
      aria-label={label === "" ? undefined : label || "Zulhaco Group"}
      className={`inline-block aspect-[2616/2544] bg-current ${className}`}
      style={{ WebkitMask: `url(${src}) center / contain no-repeat`, mask: `url(${src}) center / contain no-repeat` }}
    />
  );
}
