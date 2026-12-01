import { ImageResponse } from "next/og";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { getListings, getPopularIds } from "@/lib/data";
import { OgMark, headingFont } from "@/lib/og";
import type { Listing } from "@/lib/types";

export const dynamic = "force-dynamic";

const W = 2048;
const H = 1800;
const CX = W / 2;
const CY = 1040;
const AVATAR = 100;
const SHOWN = 40;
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

/** Clicks and saves per listing id. Needs the secret key, since visitors can't read click data. */
async function popularity(): Promise<Map<string, number> | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secret) return null;
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const [clicks, saves] = await Promise.all([
    db.from("clicks").select("listing_id").not("listing_id", "is", null).limit(20000),
    db.from("saves").select("listing_id").limit(20000),
  ]);
  if (clicks.error) return null;
  const counts = new Map<string, number>();
  for (const row of [...(clicks.data ?? []), ...(saves.data ?? [])]) counts.set(row.listing_id, (counts.get(row.listing_id) ?? 0) + 1);
  return counts;
}

/**
 * A shareable map of listings: how popular each is with Grinners visitors (across) against what it costs (up).
 * Positions come from click counts and the listing's price, never from opinion or claimed results.
 */
export async function GET() {
  const [all, counts, popularTools, popularTipsters] = await Promise.all([getListings(), popularity(), getPopularIds("tool"), getPopularIds("tipster")]);
  // Without the secret key, fall back to the public "most clicked" order so the map still draws.
  const fallback = [...popularTools, ...popularTipsters];
  const score = (l: Listing) => {
    if (counts) return counts.get(l.id ?? "") ?? 0;
    const place = l.id ? fallback.indexOf(l.id) : -1;
    return place >= 0 ? fallback.length - place : 0;
  };

  const chosen = all
    .filter((l) => score(l) > 0)
    .sort((a, b) => score(b) - score(a) || Number(Boolean(b.logoUrl)) - Number(Boolean(a.logoUrl)) || a.slug.localeCompare(b.slug))
    .slice(0, SHOWN);
  const logs = chosen.map((l) => Math.log(score(l)));
  const low = Math.min(...logs);
  const span = Math.max(...logs) - low || 1;

  // Price sets the band: free below the line, part-paid just above it, paid-only at the top.
  const band = { free: [CY + 125, H - 290], freemium: [520, CY - 115], paid: [380, 640] } as const;
  const LEFT = 150;
  const RIGHT = W - 150;
  // Across position: half from the click count itself (log scale, so one runaway leader doesn't flatten the rest)
  // and half from the listing's place in the order, which spreads out the many listings with similar counts.
  const order = [...chosen].sort((a, b) => score(a) - score(b) || hash(a.slug, 6) - hash(b.slug, 6));
  const spots: (Spot & { tx: number; lo: number; hi: number })[] = chosen.map((listing) => {
    const [lo, hi] = band[listing.pricing];
    const byCount = (Math.log(score(listing)) - low) / span;
    const byPlace = order.indexOf(listing) / Math.max(1, order.length - 1);
    const tx = LEFT + (0.5 * byCount + 0.5 * byPlace) * (RIGHT - LEFT);
    return { listing, label: label(listing), tx, lo, hi, x: tx, y: lo + hash(listing.slug, 5) * (hi - lo) };
  });

  // Nudge overlapping logos apart, mostly up and down so the across position stays true to the data.
  const SX = 152;
  const SY = 142;
  for (let step = 0; step < 900; step++) {
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i];
        const b = spots[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const ox = SX - Math.abs(dx);
        const oy = SY - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        if (oy / SY < (ox / SX) * 1.3) {
          const push = (oy / 2) * 0.5 * (dy >= 0 ? 1 : -1);
          a.y -= push;
          b.y += push;
        } else {
          const push = (ox / 2) * 0.5 * (dx >= 0 ? 1 : -1);
          a.x -= push;
          b.x += push;
        }
      }
    }
    for (const s of spots) {
      if (step < 650) s.x += (s.tx - s.x) * 0.015; // the last passes only separate, so no two logos end up stacked
      s.x = Math.min(RIGHT, Math.max(LEFT, s.x));
      s.y = Math.min(s.hi, Math.max(s.lo, s.y));
    }
  }
  await Promise.all(spots.map(async (s) => void (s.image = await avatar(s.listing.logoUrl))));

  const corner = { position: "absolute", display: "flex", fontFamily: "Archivo", fontSize: 26, letterSpacing: 1, color: GREEN } as const;
  const axis = { position: "absolute", display: "flex", fontFamily: "Archivo", fontSize: 38, color: INK } as const;

  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: "#ffffff", color: INK }}>
        <div style={{ position: "absolute", left: 80, top: 70, display: "flex", fontFamily: "Archivo", fontSize: 92, letterSpacing: -3, lineHeight: 1 }}>The Grinners Map</div>
        <div style={{ position: "absolute", left: 84, top: 180, display: "flex", fontSize: 34, color: "#5b6570" }}>What Grinners visitors click most, and what each one costs.</div>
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
        <div style={{ ...axis, left: 84, top: CY + 14 }}>Hidden gem</div>
        <div style={{ ...axis, right: 84, top: CY + 14 }}>Crowd favourite</div>

        <div style={{ ...corner, left: 84, top: 268 }}>PREMIUM HIDDEN GEMS</div>
        <div style={{ ...corner, right: 84, top: 268 }}>PAID AND POPULAR</div>
        <div style={{ ...corner, left: 84, top: H - 172 }}>FREE HIDDEN GEMS</div>
        <div style={{ ...corner, right: 84, top: H - 172 }}>FREE CROWD FAVOURITES</div>

        {spots.map((s) => (
          <div key={s.listing.slug} style={{ position: "absolute", left: s.x - 120, top: s.y - AVATAR / 2, width: 240, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            {s.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.image} width={AVATAR} height={AVATAR} alt="" style={{ borderRadius: AVATAR, border: `4px solid ${s.listing.certified ? GREEN : INK}` }} />
            ) : (
              <div style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR, border: `4px solid ${s.listing.certified ? GREEN : INK}`, backgroundColor: INK, color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Archivo", fontSize: 34 }}>
                {s.listing.initials}
              </div>
            )}
            <div style={{ display: "flex", fontFamily: "Archivo", fontSize: 18, backgroundColor: "#ffffff", padding: "0 6px" }}>{s.label}</div>
          </div>
        ))}

        <div style={{ position: "absolute", left: 84, bottom: 44, display: "flex", fontSize: 24, color: "#5b6570" }}>
          Across: clicks from Grinners visitors. Up: price. Not a ranking of results. Green ring = Certified Grinner. 18+ only.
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
