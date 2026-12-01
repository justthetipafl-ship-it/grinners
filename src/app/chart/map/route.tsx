import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getListings, getPopularIds } from "@/lib/data";
import { OgMark, headingFont } from "@/lib/og";
import type { Listing } from "@/lib/types";

export const dynamic = "force-dynamic";

const W = 2048;
const H = 1800;
const CX = W / 2;
const CY = 980;
const AVATAR = 116;
const PER_QUADRANT = 12; // four columns by three rows
const INK = "#0e1012";
const GREEN = "#12a150";

type Spot = { listing: Listing; label: string; image?: string; x: number; y: number };

/** A stable pseudo-random number in [0, 1) from a string, so the layout doesn't jump between loads. */
function hash(text: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** "@handle" from the listing's X link, or its name when it has none. */
function label(listing: Listing) {
  const x = listing.links.map((l) => l.url.match(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})/)?.[1]).find(Boolean);
  const text = x ? `@${x}` : listing.name;
  return text.length > 15 ? `${text.slice(0, 14)}..` : text;
}

/** Logos come in any format and size; turn each into a small PNG the image renderer can draw. */
async function avatar(url?: string) {
  if (!url || !/^https?:\/\//.test(url)) return undefined;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return undefined;
    const png = await sharp(Buffer.from(await response.arrayBuffer()))
      .resize(AVATAR * 2, AVATAR * 2, { fit: "cover" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return undefined;
  }
}

/**
 * A shareable map of tipsters and tools: who hands you picks and who hands you data, free at the bottom and paid at the top.
 * Positions come from each listing's type and price, never from opinion or claimed results.
 */
export async function GET() {
  const [all, popularTools, popularTipsters] = await Promise.all([getListings(), getPopularIds("tool"), getPopularIds("tipster")]);
  const popular = [...popularTools, ...popularTipsters];
  const rank = (l: Listing) => {
    const clicks = l.id ? popular.indexOf(l.id) : -1;
    return (l.certified ? 0 : 1000) + (l.logoUrl ? 0 : 500) + (clicks >= 0 ? clicks : 100) + hash(l.slug, 1);
  };

  const quadrants: Record<string, Listing[]> = { tl: [], tr: [], bl: [], br: [] };
  for (const l of all) {
    const tool = l.types.includes("tool");
    const tipster = l.types.includes("tipster");
    if (!tool && !tipster) continue;
    quadrants[`${l.pricing === "free" ? "b" : "t"}${tool ? "r" : "l"}`].push(l);
  }

  const box = {
    tl: { x0: 110, x1: CX - 40, y0: 330, y1: CY - 60 },
    tr: { x0: CX + 40, x1: W - 110, y0: 330, y1: CY - 60 },
    bl: { x0: 110, x1: CX - 40, y0: CY + 60, y1: H - 190 },
    br: { x0: CX + 40, x1: W - 110, y0: CY + 60, y1: H - 190 },
  };

  const spots: Spot[] = [];
  for (const key of Object.keys(quadrants) as (keyof typeof box)[]) {
    const chosen = quadrants[key].sort((a, b) => rank(a) - rank(b)).slice(0, PER_QUADRANT);
    // Higher rows hold the paid-only listings; within a row, pure tools sit further right and pure tipsters further left.
    const price = (l: Listing) => (l.pricing === "paid" ? 0 : l.pricing === "freemium" ? 1 : 2);
    const lean = (l: Listing) => (l.types.includes("tool") ? 1 : 0) - (l.types.includes("tipster") ? 1 : 0);
    chosen.sort((a, b) => price(a) - price(b) || hash(a.slug, 2) - hash(b.slug, 2));
    const { x0, x1, y0, y1 } = box[key];
    const cols = 4;
    const rows = Math.max(1, Math.ceil(chosen.length / cols));
    const cw = (x1 - x0) / cols;
    const rh = (y1 - y0) / 3;
    for (let r = 0; r < rows; r++) {
      const row = chosen.slice(r * cols, r * cols + cols).sort((a, b) => lean(a) - lean(b) || hash(a.slug, 3) - hash(b.slug, 3));
      // Offset every second row so the names below one avatar don't run into the next.
      const shift = r % 2 ? cw * 0.22 : -cw * 0.12;
      row.forEach((listing, c) => {
        spots.push({
          listing,
          label: label(listing),
          x: x0 + (c + 0.5) * cw + shift + (hash(listing.slug, 4) - 0.5) * cw * 0.1,
          y: y0 + (r + 0.42) * rh + (hash(listing.slug, 5) - 0.5) * rh * 0.22,
        });
      });
    }
  }
  await Promise.all(spots.map(async (s) => void (s.image = await avatar(s.listing.logoUrl))));

  const corner = { position: "absolute", display: "flex", fontFamily: "Archivo", fontSize: 26, letterSpacing: 1, color: GREEN } as const;
  const axis = { position: "absolute", display: "flex", fontFamily: "Archivo", fontSize: 38, color: INK } as const;

  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: "#ffffff", color: INK }}>
        <div style={{ position: "absolute", left: 80, top: 70, display: "flex", fontFamily: "Archivo", fontSize: 92, letterSpacing: -3, lineHeight: 1 }}>The Grinners Map</div>
        <div style={{ position: "absolute", left: 84, top: 180, display: "flex", fontSize: 34, color: "#5b6570" }}>Tipsters and tools worth knowing, by what they give you and what they cost.</div>
        <div style={{ position: "absolute", right: 80, top: 70, display: "flex" }}>
          <OgMark size={120} />
        </div>

        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <line x1={70} y1={CY} x2={W - 70} y2={CY} stroke={INK} strokeWidth={3} />
          <line x1={CX} y1={270} x2={CX} y2={H - 130} stroke={INK} strokeWidth={3} />
          <path d={`M${W - 70} ${CY} l-22 -12 v24 Z M70 ${CY} l22 -12 v24 Z M${CX} 270 l-12 22 h24 Z M${CX} ${H - 130} l-12 -22 h24 Z`} fill={INK} />
        </svg>

        <div style={{ ...axis, left: CX + 26, top: 262 }}>Paid</div>
        <div style={{ ...axis, left: CX + 26, top: H - 178 }}>Free</div>
        <div style={{ ...axis, left: 84, top: CY - 62 }}>Hands you the picks</div>
        <div style={{ ...axis, right: 84, top: CY - 62 }}>Hands you the data</div>

        <div style={{ ...corner, left: 84, top: 268 }}>PREMIUM PICKS</div>
        <div style={{ ...corner, right: 84, top: 268 }}>THE PRO TOOLKIT</div>
        <div style={{ ...corner, left: 84, top: H - 172 }}>FREE TIPS, NO CATCH</div>
        <div style={{ ...corner, right: 84, top: H - 172 }}>FREE DATA GOLD</div>

        {spots.map((s) => (
          <div key={s.listing.slug} style={{ position: "absolute", left: s.x - 120, top: s.y - AVATAR / 2, width: 240, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            {s.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.image} width={AVATAR} height={AVATAR} alt="" style={{ borderRadius: AVATAR, border: `4px solid ${s.listing.certified ? GREEN : INK}` }} />
            ) : (
              <div style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR, border: `4px solid ${s.listing.certified ? GREEN : INK}`, backgroundColor: INK, color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Archivo", fontSize: 40 }}>
                {s.listing.initials}
              </div>
            )}
            <div style={{ display: "flex", fontFamily: "Archivo", fontSize: 19, backgroundColor: "#ffffff", padding: "0 6px" }}>{s.label}</div>
          </div>
        ))}

        <div style={{ position: "absolute", left: 84, bottom: 44, display: "flex", fontSize: 24, color: "#5b6570" }}>
          Placed by listing type and price, not by results. Green ring = Certified Grinner. 18+ only.
        </div>
        <div style={{ position: "absolute", right: 84, bottom: 40, display: "flex", fontFamily: "Archivo", fontSize: 30, color: GREEN }}>grinnershq.com</div>
      </div>
    ),
    { width: W, height: H, fonts: [{ name: "Archivo", data: await headingFont, weight: 800, style: "normal" }] },
  );
  image.headers.set("Cache-Control", "public, max-age=0, s-maxage=600");
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
