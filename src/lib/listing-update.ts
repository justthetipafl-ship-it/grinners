/**
 * Works out what an owner's update would change on their listing, so the admin can see it first and then apply it.
 * Everything in the update was typed by a member of the public: values are checked and trimmed here before use.
 */
import { COUNTRIES } from "@/lib/countries";

export type LinkRow = { id: string; platform: string; url: string; sort_order: number };
export type ListingRow = {
  id: string;
  slug: string;
  name: string;
  types: string[];
  tagline: string;
  bio: string;
  website_url: string | null;
  pricing: string;
  pricing_note: string | null;
  sports: string[];
  features: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  attributes: Record<string, any> | null;
  listing_links: LinkRow[];
};

type LinkChange = { action: "add"; platform: string; url: string } | { action: "replace"; id: string; platform: string; from: string; url: string } | { action: "remove"; id: string; url: string };

export type Change = {
  /** Identifies the change in the admin form. */
  key: string;
  label: string;
  before: string;
  after: string;
  /** Ticked to begin with. Removals start unticked, because a blank answer may only have been skipped. */
  ticked: boolean;
  columns?: Record<string, unknown>;
  country?: string;
  link?: LinkChange;
};

export const LISTING_TYPES = ["tipster", "tool", "podcast", "youtube", "creator", "news", "community"];
const PRICING: Record<string, string> = { free: "Free", paid: "Paid", freemium: "Free and paid" };

export const cleanText = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Only plain web addresses are kept. */
export function cleanUrl(value: unknown): string {
  if (typeof value !== "string" || !/^https?:\/\/\S+\.\S+$/i.test(value.trim())) return "";
  const address = value.trim().slice(0, 500);
  try {
    new URL(address);
    return address;
  } catch {
    return "";
  }
}

/** Names a link by where it points. */
export function platformOf(address: string): string {
  const host = new URL(address).hostname.replace(/^www\./, "");
  if (/(^|\.)x\.com$|(^|\.)twitter\.com$/.test(host)) return "X";
  if (/youtube\.com$|youtu\.be$/.test(host)) return "YouTube";
  if (/spotify\.com$/.test(host)) return "Spotify";
  if (/podcasts\.apple\.com$/.test(host)) return "Apple Podcasts";
  if (/instagram\.com$/.test(host)) return "Instagram";
  if (/tiktok\.com$/.test(host)) return "TikTok";
  if (/discord\.(gg|com)$/.test(host)) return "Discord";
  if (/^t\.me$|telegram\.(me|org)$/.test(host)) return "Telegram";
  if (/facebook\.com$/.test(host)) return "Facebook";
  if (/twitch\.tv$/.test(host)) return "Twitch";
  if (/substack\.com$/.test(host)) return "Substack";
  if (/patreon\.com$/.test(host)) return "Patreon";
  return "Website";
}

/** Other names people type for the sports on the site. */
const SPORT_ALIASES: Record<string, string> = {
  "college football": "ncaaf",
  cfb: "ncaaf",
  "college basketball": "ncaab",
  cbb: "ncaab",
  mma: "ufc",
  epl: "soccer",
  "premier league": "soccer",
  f1: "motorsport",
  "formula 1": "motorsport",
  nascar: "motorsport",
  "horse racing": "racing",
  hockey: "nhl",
  "ice hockey": "nhl",
  baseball: "mlb",
  "rugby league": "nrl",
};

/** Matches typed sports ("AFL, NBA") against the sports that exist. */
export function matchSports(typed: string, known: { slug: string; name: string }[]) {
  const wanted = typed
    .split(/[,/&;]|\band\b/i)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .map((part) => (Object.hasOwn(SPORT_ALIASES, part) ? SPORT_ALIASES[part] : part));
  const matches = (s: { slug: string; name: string }, w: string) => w === s.slug.toLowerCase() || w === s.name.toLowerCase();
  return {
    slugs: known.filter((s) => wanted.some((w) => matches(s, w))).map((s) => s.slug),
    unknown: wanted.filter((w) => !known.some((s) => matches(s, w))),
  };
}

const flat = (value: string) => value.replace(/\s+/g, " ").trim();
/** True when two addresses point at the same page, ignoring http/https, www and a trailing slash. */
export const sameAddress = (a: string, b: string) => {
  const plain = (url: string) =>
    url
      .trim()
      .replace(/^https?:\/\/(www\.)?/i, "")
      .replace(/^twitter\.com/i, "x.com")
      .replace(/\/+$/, "");
  return plain(a) === plain(b);
};
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item));

export function listingChanges(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: Record<string, any>,
  listing: ListingRow,
  knownSports: { slug: string; name: string }[],
): { changes: Change[]; notes: string[] } {
  const changes: Change[] = [];
  const notes: string[] = [];
  const add = (change: Omit<Change, "ticked"> & { ticked?: boolean }) => changes.push({ ticked: true, ...change });

  // Plain text. The form cuts long answers short, so text that is only a cut-down copy of what's there is not a change.
  const wording = (key: "name" | "tagline" | "bio", label: string, max: number) => {
    const next = cleanText(payload[key], max);
    const now = listing[key] ?? "";
    if (!next || flat(next) === flat(now)) return;
    if (next.length >= max - 2 && flat(now).startsWith(flat(next))) return;
    add({ key, label, before: now, after: next, columns: { [key]: next } });
  };
  wording("name", "Name", 120);
  wording("tagline", "One-line description", 140);
  wording("bio", "About", 1200);

  if (LISTING_TYPES.includes(payload.type) && payload.type !== listing.types[0]) {
    const types = [payload.type, ...listing.types.filter((t) => t !== payload.type)];
    // Their old main type is swapped out; any other types stay.
    const next = listing.types.includes(payload.type) ? types : [payload.type, ...listing.types.slice(1)];
    add({ key: "type", label: "Type", before: listing.types.join(", "), after: next.join(", "), columns: { types: next } });
  }

  const typedSports = cleanText(payload.sports, 200);
  if (typedSports) {
    const { slugs, unknown } = matchSports(typedSports, knownSports);
    // The sports answer stops at 120 characters: a full one may be missing the end of the list, so nothing is taken away.
    const cut = typedSports.length >= 118;
    const kept = listing.sports.filter((s) => cut || slugs.includes(s));
    const next = [...kept, ...slugs.filter((s) => !kept.includes(s))];
    const names = (list: string[]) => list.map((s) => knownSports.find((k) => k.slug === s)?.name ?? s).join(", ");
    if (next.length && !sameList(next, listing.sports)) add({ key: "sports", label: "Sports", before: names(listing.sports), after: names(next), columns: { sports: next } });
    if (unknown.length && !cut) notes.push(`Not a sport on the site, so left out: ${unknown.join(", ")}.`);
  }

  if (Array.isArray(payload.features)) {
    const sent = [...new Set(payload.features.map((f: unknown) => cleanText(f, 120)).filter(Boolean))].slice(0, 16);
    // The form stops at 16 features: when it is full, features it had no room for are kept.
    const next = sent.length >= 16 ? [...new Set([...listing.features, ...sent])].slice(0, 24) : sent;
    if (next.length && !sameList(next, listing.features)) {
      add({ key: "features", label: "Features", before: listing.features.join(", "), after: next.join(", "), columns: { features: next } });
    }
  }

  const country = listing.attributes?.country ?? "";
  const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
  if (COUNTRIES.some((c) => c.code === payload.country) && payload.country !== country) {
    add({ key: "country", label: "Country", before: countryName(country), after: countryName(payload.country), country: payload.country });
  } else if (!payload.country && country) {
    add({ key: "country", label: "Country", before: countryName(country), after: "", country: "", ticked: false });
  }

  const pricingChanged = Object.hasOwn(PRICING, String(payload.pricing)) && payload.pricing !== listing.pricing;
  if (pricingChanged) add({ key: "pricing", label: "Pricing", before: PRICING[listing.pricing] ?? listing.pricing, after: PRICING[payload.pricing], columns: { pricing: payload.pricing } });
  const note = cleanText(payload.pricing_note, 120);
  const noteNow = listing.pricing_note ?? "";
  if (note ? flat(note) !== flat(noteNow) && !(note.length >= 118 && flat(noteNow).startsWith(flat(note))) : noteNow) {
    // An old note next to a new price would be wrong, so clearing it is ticked when the price changes too.
    add({ key: "pricing_note", label: "Pricing note", before: noteNow, after: note, columns: { pricing_note: note || null }, ticked: Boolean(note) || pricingChanged });
  }

  // Links. A new address takes the place of the one it replaces; anything else is added.
  const others = Array.isArray(payload.other_links) ? payload.other_links.map(cleanUrl).filter(Boolean).slice(0, 5) : [];
  const sent: string[] = [];
  for (const url of [payload.url, payload.x_url, payload.youtube_url, payload.podcast_url].map(cleanUrl).concat(others)) {
    if (url && !sent.some((s) => sameAddress(s, url))) sent.push(url);
  }
  const existing = [...listing.listing_links].sort((a, b) => a.sort_order - b.sort_order);
  // "Other links" holds five: when it is full, a missing link may just not have fitted.
  const missing = others.length >= 5 ? [] : existing.filter((l) => !sent.some((url) => sameAddress(url, l.url)));
  for (const url of sent) {
    if (existing.some((l) => sameAddress(l.url, url))) continue;
    const platform = platformOf(url);
    const at = missing.findIndex((l) => l.platform.toLowerCase() === platform.toLowerCase());
    if (at >= 0) {
      const [old] = missing.splice(at, 1);
      add({ key: `link:${url}`, label: old.platform, before: old.url, after: url, link: { action: "replace", id: old.id, platform: old.platform, from: old.url, url } });
    } else {
      add({ key: `link:${url}`, label: `New link (${platform})`, before: "", after: url, link: { action: "add", platform, url } });
    }
  }
  for (const old of missing) {
    add({ key: `remove:${old.id}`, label: `Remove link (${old.platform})`, before: old.url, after: "", link: { action: "remove", id: old.id, url: old.url }, ticked: false });
  }

  return { changes, notes };
}
