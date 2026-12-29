import { ImageResponse } from "next/og";
import { getListings } from "@/lib/data";
import { headingFont, OG_SIZE, OgMark } from "@/lib/og";

export const alt = "Grinners: betting and fantasy tools, tipsters and creators";
export const size = OG_SIZE;
export const contentType = "image/png";
// Redrawn at most once an hour, so the number keeps up with the directory.
export const revalidate = 3600;

/** The homepage's share image. The bottom-left corner is left clear: X can place the page title over it. */
export default async function Image() {
  const total = (await getListings()).length;
  // Rounded down to the nearest ten. If the count can't be read, the card goes without a number instead of showing a wrong one.
  const headline = total >= 10 ? `${Math.floor(total / 10) * 10}+` : "Find yours";
  const lines = total >= 10 ? ["betting and fantasy tools,", "tipsters and creators."] : ["Betting and fantasy tools,", "tipsters and creators."];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", overflow: "hidden", fontFamily: "Archivo", backgroundColor: "#0e1012", color: "#f2f4f5" }}>
        <div style={{ display: "flex", position: "absolute", right: -20, top: 95, transform: "rotate(6deg)" }}>
          <OgMark size={410} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", padding: "48px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <OgMark size={60} />
            <div style={{ display: "flex", fontSize: 36, letterSpacing: -1 }}>GRINNERS</div>
          </div>
          {/* A shorter size once the number reaches four digits, so it stays clear of the badge. */}
          <div style={{ display: "flex", fontSize: total < 10 ? 130 : total >= 1000 ? 195 : 250, lineHeight: 0.9, letterSpacing: total < 10 ? -5 : -13, color: "#22d36b", marginTop: 40 }}>{headline}</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 50, lineHeight: 1.12, letterSpacing: -1.5, marginTop: 26 }}>
            {lines.map((line) => (
              <div key={line} style={{ display: "flex" }}>
                {line}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", position: "absolute", right: 56, bottom: 36, fontSize: 22, color: "#9aa3ad" }}>18+ · Bet responsibly</div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Archivo", data: await headingFont, weight: 800, style: "normal" }] },
  );
}
