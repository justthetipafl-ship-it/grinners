import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getListings } from "@/lib/data";
import { OgMark, headingFont } from "@/lib/og";
import type { Listing } from "@/lib/types";

export const dynamic = "force-dynamic";
// Drawing every listing means fetching a couple of hundred logos, which can take a while.
export const maxDuration = 60;

const W = 2048;
const H = 1800;
const CX = W / 2;
const CY = 1040;
const SHOWN = 40;
const INK = "#0e1012";
const GREEN = "#12a150";

type Spot = {
  listing: Listing;
  label: string;
  image?: string;
  x: number;
  y: number;
};

/** A stable pseudo-random number in [0, 1) from a string, so the layout doesn't jump between loads. */
function hash(text: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** "@handle" from the listing's X link, or its name when it has none. */
function label(listing: Listing) {
  const x = listing.links
    .map(
      (l) =>
        l.url.match(
          /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})/,
        )?.[1],
    )
    .find(Boolean);
  const text = x ? `@${x}` : listing.name;
  return text.length > 15 ? `${text.slice(0, 14)}..` : text;
}

/** Logos come in any format and size; turn each into a small JPEG the image renderer can draw. */
async function avatar(url: string | undefined, pixels: number) {
  if (!url || !/^https?:\/\//.test(url)) return undefined;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return undefined;
    const jpeg = await sharp(Buffer.from(await response.arrayBuffer()))
      .resize(pixels, pixels, { fit: "cover" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 84 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return undefined;
  }
}

/**
 * A shareable map of listings: how big each one's X following is (across) against what it costs (up).
 * Positions come from follower counts and the listing's price, never from opinion or claimed results.
 */
export async function GET(request: Request) {
  // Add ?all to the address for the poster version with every listing. It is drawn on the same layout and then
  // enlarged, so logos and names are sized smaller here to end up readable once scaled.
  const everyone = new URL(request.url).searchParams.has("all");
  const zoom = everyone ? 2 : 1;
  const AVATAR = everyone ? 42 : 100;
  const all = await getListings();
  const score = (l: Listing) => l.followers ?? 0;
  const eligible = all.filter((l) => score(l) > 0 && (everyone || l.logoUrl));

  // Certified Grinners always make the map. The rest are sampled evenly from biggest to smallest following,
  // so the picture shows the whole range and not just the largest accounts.
  const certified = eligible.filter((l) => l.certified).slice(0, SHOWN);
  const others = eligible
    .filter((l) => !l.certified)
    .sort((a, b) => score(b) - score(a) || a.slug.localeCompare(b.slug));
  const room = Math.max(0, SHOWN - certified.length);
  const sampled =
    others.length <= room
      ? others
      : Array.from(
          { length: room },
          (_, i) =>
            others[
              Math.round((i * (others.length - 1)) / Math.max(1, room - 1))
            ],
        );
  const chosen = everyone ? eligible : [...new Set([...certified, ...sampled])];
  const logs = chosen.map((l) => Math.log(score(l)));
  const low = Math.min(...logs);
  const span = Math.max(...logs) - low || 1;

  // Price sets one of three bands. The site doesn't hold prices as numbers, so there is no dollar scale:
  // height within a band only keeps logos apart and means nothing.
  const DIVIDE = 665;
  const band = {
    free: [CY + 160, H - 290],
    freemium: [DIVIDE + 70, CY - 115],
    paid: [380, DIVIDE - 85],
  } as const;
  const bands = [
    { name: "PAID", middle: (330 + DIVIDE) / 2 },
    { name: "FREE + PAID TIERS", middle: (DIVIDE + CY) / 2 },
    { name: "FREE", middle: (CY + H - 190) / 2 },
  ];
  const LEFT = 150;
  const RIGHT = W - 150;
  // Across position: mostly the follower count itself on a log scale, since followings run from hundreds to
  // hundreds of thousands, blended with the listing's place in the order so similar-sized accounts don't stack.
  const order = [...chosen].sort(
    (a, b) => score(a) - score(b) || hash(a.slug, 6) - hash(b.slug, 6),
  );
  const spots: (Spot & { tx: number; lo: number; hi: number })[] = chosen.map(
    (listing) => {
      const [lo, hi] = band[listing.pricing];
      const byCount = (Math.log(score(listing)) - low) / span;
      const byPlace = order.indexOf(listing) / Math.max(1, order.length - 1);
      const tx = LEFT + (0.6 * byCount + 0.4 * byPlace) * (RIGHT - LEFT);
      return {
        listing,
        label: label(listing),
        tx,
        lo,
        hi,
        x: tx,
        y: lo + hash(listing.slug, 5) * (hi - lo),
      };
    },
  );

  // Guide marks along the follower axis, placed with the same rule as the logos so they line up with them.
  const sorted = order.map(score);
  const across = (followers: number) => {
    const byCount = (Math.log(followers) - low) / span;
    const below = sorted.filter((n) => n < followers).length;
    return (
      LEFT +
      (0.6 * byCount + 0.4 * (below / Math.max(1, sorted.length - 1))) *
        (RIGHT - LEFT)
    );
  };
  const short = (n: number) =>
    n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}K` : String(n);
  const ticks: { x: number; text: string }[] = [];
  for (const n of [
    100, 1e3, 1e4, 1e5, 1e6, 500, 5e3, 5e4, 5e5, 250, 2500, 25e3, 25e4,
  ]) {
    if (n < sorted[0] || n > sorted[sorted.length - 1]) continue;
    const x = across(n);
    // Round numbers first; in-between ones only where there's room.
    if (ticks.every((t) => Math.abs(t.x - x) > 150))
      ticks.push({ x, text: short(n) });
  }

  // Nudge overlapping logos apart, mostly up and down so the across position stays true to the data.
  const SX = everyone ? 64 : 152;
  const SY = everyone ? 61 : 142;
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
  await Promise.all(
    spots.map(
      async (s) =>
        void (s.image = await avatar(
          s.listing.logoUrl,
          Math.round(AVATAR * zoom * 2),
        )),
    ),
  );

  const corner = {
    position: "absolute",
    display: "flex",
    fontFamily: "Archivo",
    fontSize: 26,
    letterSpacing: 1,
    color: GREEN,
  } as const;
  const axis = {
    position: "absolute",
    display: "flex",
    fontFamily: "Archivo",
    fontSize: 38,
    color: INK,
  } as const;

  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        backgroundColor: "#ffffff",
      }}
    >
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          position: "relative",
          backgroundColor: "#ffffff",
          color: INK,
          transform: `scale(${zoom})`,
          transformOrigin: "top left",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 80,
            top: 70,
            display: "flex",
            fontFamily: "Archivo",
            fontSize: 92,
            letterSpacing: -3,
            lineHeight: 1,
          }}
        >
          The Grinners Map
        </div>
        <div
          style={{
            position: "absolute",
            left: 84,
            top: 180,
            display: "flex",
            fontSize: 34,
            color: "#5b6570",
          }}
        >
          {everyone
            ? `All ${spots.length} listings on X, by following and price.`
            : "How big their following is, and what they cost."}
        </div>
        <div
          style={{ position: "absolute", right: 80, top: 70, display: "flex" }}
        >
          <OgMark size={120} />
        </div>

        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          style={{ position: "absolute", left: 0, top: 0 }}
        >
          <line
            x1={70}
            y1={CY}
            x2={W - 70}
            y2={CY}
            stroke={INK}
            strokeWidth={3}
          />
          <line
            x1={CX}
            y1={270}
            x2={CX}
            y2={H - 130}
            stroke={INK}
            strokeWidth={3}
          />
          <line
            x1={70}
            y1={DIVIDE}
            x2={W - 70}
            y2={DIVIDE}
            stroke="#9aa3ad"
            strokeWidth={2}
            strokeDasharray="4 12"
          />
          <path
            d={`M${W - 70} ${CY} l-22 -12 v24 Z M70 ${CY} l22 -12 v24 Z`}
            fill={INK}
          />
        </svg>

        {bands.map((b) => (
          <div
            key={b.name}
            style={{
              position: "absolute",
              left: 46 - 200,
              top: b.middle - 20,
              width: 400,
              height: 40,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "Archivo",
              fontSize: 24,
              letterSpacing: 2,
              color: "#5b6570",
              transform: "rotate(-90deg)",
            }}
          >
            {b.name}
          </div>
        ))}
        {ticks.map((t) => (
          <div
            key={t.text}
            style={{
              position: "absolute",
              left: t.x - 60,
              top: CY - 9,
              width: 120,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
            }}
          >
            <div style={{ width: 3, height: 18, backgroundColor: INK }} />
            <div
              style={{
                display: "flex",
                fontFamily: "Archivo",
                fontSize: 24,
                color: INK,
              }}
            >
              {t.text}
            </div>
          </div>
        ))}
        <div style={{ ...axis, fontSize: 28, left: 84, top: CY + 52 }}>
          Fewer followers
        </div>
        <div style={{ ...axis, fontSize: 28, right: 84, top: CY + 52 }}>
          More followers
        </div>

        <div style={{ ...corner, left: 84, top: 268 }}>
          PREMIUM, UNDER THE RADAR
        </div>
        <div style={{ ...corner, right: 84, top: 268 }}>PAID BIG NAMES</div>
        <div style={{ ...corner, left: 84, top: H - 172 }}>
          FREE HIDDEN GEMS
        </div>
        <div style={{ ...corner, right: 84, top: H - 172 }}>
          FREE AND FAMOUS
        </div>

        {spots.map((s) => (
          <div
            key={s.listing.slug}
            style={{
              position: "absolute",
              left: s.x - (everyone ? 50 : 120),
              top: s.y - AVATAR / 2,
              width: everyone ? 100 : 240,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: everyone ? 3 : 8,
            }}
          >
            {s.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={s.image}
                width={AVATAR}
                height={AVATAR}
                alt=""
                style={{
                  borderRadius: AVATAR,
                  border: `${everyone ? 2 : 4}px solid ${s.listing.certified ? GREEN : INK}`,
                }}
              />
            ) : (
              <div
                style={{
                  width: AVATAR,
                  height: AVATAR,
                  borderRadius: AVATAR,
                  border: `${everyone ? 2 : 4}px solid ${s.listing.certified ? GREEN : INK}`,
                  backgroundColor: INK,
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "Archivo",
                  fontSize: everyone ? 14 : 34,
                }}
              >
                {s.listing.initials}
              </div>
            )}
            <div
              style={{
                display: "flex",
                fontFamily: "Archivo",
                fontSize: everyone ? 7.5 : 18,
                backgroundColor: "#ffffff",
                padding: everyone ? "0 2px" : "0 6px",
              }}
            >
              {s.label}
            </div>
          </div>
        ))}

        <div
          style={{
            position: "absolute",
            left: 84,
            bottom: 44,
            display: "flex",
            fontSize: 24,
            color: "#5b6570",
          }}
        >
          Across: followers on X, with rough guide marks. Up: three price
          groups, not a dollar scale. Green ring = Certified Grinner. 18+ only.
        </div>
        <div
          style={{
            position: "absolute",
            right: 84,
            bottom: 40,
            display: "flex",
            fontFamily: "Archivo",
            fontSize: 30,
            color: GREEN,
          }}
        >
          grinnershq.com
        </div>
      </div>
    </div>,
    {
      width: W * zoom,
      height: H * zoom,
      fonts: [
        {
          name: "Archivo",
          data: await headingFont,
          weight: 800,
          style: "normal",
        },
      ],
    },
  );
  image.headers.set("Cache-Control", "public, max-age=0, s-maxage=600");
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
