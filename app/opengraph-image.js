import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import site from "@/lib/site.json";

// The picture shown when a page is shared on WhatsApp, LinkedIn, X and similar. Built once at build time.
export const alt = `${site.company.name}: ${site.company.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  // The brand fonts are variable fonts, which the image renderer can't read, so it uses its built-in sans.
  const logo = await readFile(join(process.cwd(), "public/brand/logo-group-light.svg"), "utf8");
  const logoSrc = `data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`;
  const lines = site.company.tagline.split(/(?<=,)\s+/); // "Ethics at Heart," / "Value in Hand."
  const names = site.divisions.map((d) => d.name.replace(/^Zulhaco\s+/, ""));
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "#1C1C1C",
        color: "#FAFAFA",
      }}
    >
      <img src={logoSrc} width={506} height={128} alt="" />
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 84, lineHeight: 1.04, letterSpacing: -2.5 }}>
          {lines.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
        <div style={{ fontSize: 30, color: "#D9D9D9" }}>{names.join("  ·  ")}</div>
      </div>
      <div style={{ height: 10, width: 160, borderRadius: 5, background: "#7BA6C2" }} />
    </div>,
    size
  );
}
