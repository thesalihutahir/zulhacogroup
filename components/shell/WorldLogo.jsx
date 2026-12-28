const WORLDS = ["prints", "multimedia", "apparel", "aid"];
const BOX = { horizontal: "0 0 1774.5 449", stacked: "0 0 1127 1053", symbol: "0 0 1000 580" };

/** The Zulhaco logo in the current palette, so it follows every division and dark mode. The lettering takes the text
 *  colour; the line and the division name take the palette's accent. Set the height with className.
 *  shape: "horizontal" (default), "stacked", or "symbol" (the zhc mark alone, for small spaces).
 *  onBand: the logo sits on the deep colour (footer, hero, nav bar). */
export default function WorldLogo({
  world = "group",
  shape = "horizontal",
  onBand = false,
  className = "h-10",
  label,
  style,
}) {
  const w = WORLDS.includes(world) ? world : "group";
  const src = shape === "symbol" ? "/brand/symbol.svg" : `/brand/logo-${w}${shape === "stacked" ? "-stacked" : ""}.svg`;
  const [, , width, height] = BOX[shape].split(" ");
  const colour = (token) => `rgb(var(--c-${onBand ? "band-accent" : token}))`;
  return (
    <svg
      viewBox={BOX[shape]}
      role={label === "" ? undefined : "img"}
      aria-hidden={label === "" ? "true" : undefined}
      aria-label={label === "" ? undefined : label || "Zulhaco Group"}
      className={`inline-block w-auto shrink-0 ${className}`}
      style={{ aspectRatio: `${width} / ${height}`, ...style }}
    >
      <use href={`${src}#m`} fill="currentColor" />
      {shape !== "symbol" && (
        <>
          <use href={`${src}#b`} fill={colour("accent")} />
          <use href={`${src}#n`} fill={colour("logo")} />
        </>
      )}
    </svg>
  );
}
