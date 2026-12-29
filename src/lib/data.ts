/**
 * Data access layer. Pages only ever call these functions.
 * With Supabase connected they read the database; without it they read sample content.
 */
import { unstable_cache } from "next/cache";
import { cache } from "react";
import * as sample from "@/data/sample";
import { DIRECTORY_TAG } from "./cache-tags";
import { isConfigured, publicClient } from "./supabase";
import type { Article, ContentItem, Listing, ListingType, PricingModel, Spotlight, Sport, Tip } from "./types";

export type ListingFilter = {
  type?: ListingType;
  sport?: string;
  pricing?: PricingModel;
  q?: string;
  featured?: boolean;
  /** Category name turned into a web-safe slug, e.g. "player-prop-research". */
  category?: string;
};

export const categorySlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const initialsOf = (name: string) =>
  name
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(/\s+/)
    .filter((w) => w && !["the", "and", "of"].includes(w.toLowerCase()))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "G";

function warn(what: string, error: { message: string } | null) {
  if (error) console.error(`[data] ${what}: ${error.message}`);
}

/** A deal shows until the end of its last day, Brisbane time. No end date means it runs until removed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function activeDeal(deal: any): Listing["deal"] {
  if (!deal || typeof deal.text !== "string" || !deal.text.trim()) return undefined;
  const expires = typeof deal.expires === "string" && /^\d{4}-\d{2}-\d{2}$/.test(deal.expires) ? deal.expires : undefined;
  if (expires && Date.now() > Date.parse(`${expires}T23:59:59+10:00`)) return undefined;
  const url = typeof deal.url === "string" && /^https?:\/\/\S+\.\S+/.test(deal.url) ? deal.url : undefined;
  return {
    text: deal.text.trim(),
    code: typeof deal.code === "string" && deal.code.trim() ? deal.code.trim() : undefined,
    expires,
    url,
    affiliate: url ? deal.affiliate === true : undefined,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- rows arrive from the database untyped */
function toListing(row: any): Listing {
  const link = (row.affiliate_links ?? []).find((a: any) => a.is_active);
  return {
    slug: row.slug,
    name: row.name,
    types: row.types,
    tagline: row.tagline,
    bio: row.bio,
    initials: initialsOf(row.name),
    logoUrl: row.logo_url ?? undefined,
    // An uploaded preview image wins; otherwise fall back to artwork found in the feed.
    coverUrl: row.cover_url ?? row.attributes?.feed_image ?? undefined,
    sports: row.sports ?? [],
    markets: row.markets?.length ? row.markets : undefined,
    // Several categories live in the listing's extra attributes; older rows have just the one column.
    categories: Array.isArray(row.attributes?.categories) && row.attributes.categories.length
      ? row.attributes.categories.map(String)
      : row.category
        ? [row.category]
        : undefined,
    pricing: row.pricing,
    pricingNote: row.pricing_note ?? undefined,
    links: [...(row.listing_links ?? [])]
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((l: any) => ({ platform: String(l.platform), url: String(l.url) }))
      // Only plain web addresses are ever turned into links.
      .filter((l: { url: string }) => /^https?:\/\//i.test(l.url)),
    cta: link ? { label: link.label, url: `/go/${link.slug}`, affiliate: link.is_affiliate } : undefined,
    country: typeof row.attributes?.country === "string" ? row.attributes.country : undefined,
    isFeatured: row.is_featured,
    featuredOrder: typeof row.attributes?.featured_order === "number" ? row.attributes.featured_order : undefined,
    isSponsored: row.is_sponsored,
    ownershipDisclosure: row.ownership_disclosure ?? undefined,
    features: row.features?.length ? row.features : undefined,
    id: row.id,
    addedAt: row.created_at ?? undefined,
    certified: row.attributes?.certified === true || undefined,
    deal: activeDeal(row.attributes?.deal),
    followers: typeof row.attributes?.x_followers === "number" ? row.attributes.x_followers : undefined,
    gallery: Array.isArray(row.attributes?.gallery) && row.attributes.gallery.length ? row.attributes.gallery.map(String) : undefined,
  };
}

function toTip(row: any): Tip {
  return {
    id: row.id,
    listingSlug: row.listings?.slug ?? "",
    sport: row.sports?.slug ?? "",
    competition: row.competitions?.name ?? row.sports?.name ?? "",
    event: row.event_name,
    eventStart: row.event_start,
    market: row.markets?.name ?? row.market_label ?? "",
    selection: row.selection,
    odds: Number(row.odds),
    bookmaker: row.bookmaker ?? undefined,
    analysis: row.analysis,
    result: row.result,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const LISTING_COLUMNS = "*, listing_links(platform, url, sort_order), affiliate_links(slug, label, is_affiliate, is_active)";

/**
 * Saved copies of the directory. The database plan has a monthly data allowance, and nearly every page needs the
 * listings, so pages share one copy instead of each fetching their own. It's refreshed hourly, straight away after a
 * change in admin (see refreshSite), and by every deployment (DATA_VERSION).
 * A failed fetch throws, so an empty answer is never saved: the last good copy keeps being served, and a deployment
 * that can't read the listings fails, leaving the current site up.
 */
const SAVED = { tags: [DIRECTORY_TAG], revalidate: 3600 };
const VERSION = process.env.DATA_VERSION ?? "";

const savedSports = unstable_cache(
  async (): Promise<Sport[]> => {
    const { data, error } = await publicClient().from("sports").select("slug, name").order("sort_order");
    if (error) throw new Error(`sports: ${error.message}`);
    return data ?? [];
  },
  ["sports", VERSION],
  SAVED,
);

/** Saved in batches, because a single saved entry can't be larger than 2 MB. */
const LISTING_BATCH = 200;
const savedListings = unstable_cache(
  async (batch: number): Promise<Listing[]> => {
    const { data, error } = await publicClient()
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("status", "published")
      // A fixed order, so new listings join the last batch and nothing slips between two.
      .order("created_at")
      .order("id")
      .range(batch * LISTING_BATCH, (batch + 1) * LISTING_BATCH - 1);
    if (error) throw new Error(`listings: ${error.message}`);
    return (data ?? []).map(toListing);
  },
  ["listings", VERSION],
  SAVED,
);

/** Every published listing: featured first in the order set in admin, then by name. Throws if they can't be read. */
const allListings = cache(async (): Promise<Listing[]> => {
  const found = new Map<string, Listing>();
  for (let batch = 0; ; batch++) {
    const rows = await savedListings(batch);
    // A deal that ended since the copy was saved is dropped here.
    for (const row of rows) found.set(row.slug, row.deal?.expires ? { ...row, deal: activeDeal(row.deal) } : row);
    if (rows.length < LISTING_BATCH) break;
  }
  const place = (l: Listing) => (l.isFeatured ? (l.featuredOrder ?? Number.MAX_SAFE_INTEGER - 1) : Number.MAX_SAFE_INTEGER);
  return [...found.values()].sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name, "en"));
});

export async function getSports(): Promise<Sport[]> {
  if (!isConfigured) return sample.sports;
  return savedSports();
}

export async function getListings(filter: ListingFilter = {}): Promise<Listing[]> {
  const q = filter.q?.trim().toLowerCase();

  // Punctuation is ignored in searches.
  const words = q?.replace(/[^a-z0-9 &'-]/g, " ").trim();
  if (q && !words) return [];

  const listings = isConfigured ? await allListings() : sample.listings;
  return listings.filter((l) => {
    if (filter.type && !l.types.includes(filter.type)) return false;
    if (filter.sport && !l.sports.includes(filter.sport)) return false;
    if (filter.pricing && l.pricing !== filter.pricing) return false;
    if (filter.featured && !l.isFeatured) return false;
    if (filter.category && !(l.categories ?? []).some((c) => categorySlug(c) === filter.category)) return false;
    if (words) {
      const matches = [l.name, l.tagline, l.bio, ...(l.categories ?? [])].some((text) => text?.toLowerCase().includes(words));
      if (!matches && !l.sports.includes(words.replace(/\s+/g, "-"))) return false;
    }
    return true;
  });
}

/**
 * Listings of one type ranked by outbound clicks over the last 30 days.
 * Returns null when there isn't enough click data yet (or the ranking function hasn't been
 * added to the database), so the caller can fall back to featured listings and label it honestly.
 */
export async function getPopularListings(type: ListingType, limit = 3): Promise<Listing[] | null> {
  if (!isConfigured) return null;
  const ranked = await publicClient().rpc("popular_listing_ids", { p_type: type, p_days: 30, p_limit: limit });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ids: string[] = ranked.error ? [] : (ranked.data ?? []).map((r: any) => r.listing_id);
  if (ids.length < limit) return null;
  const byId = new Map((await getListings()).map((l) => [l.id, l]));
  const popular = ids.flatMap((id) => byId.get(id) ?? []);
  return popular.length < limit ? null : popular;
}

/** Ids of the most-clicked listings of one type over 30 days, best first. Empty when there isn't enough click data. */
export async function getPopularIds(type: ListingType): Promise<string[]> {
  if (!isConfigured) return [];
  const ranked = await publicClient().rpc("popular_listing_ids", { p_type: type, p_days: 30, p_limit: 20 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ranked.error ? [] : (ranked.data ?? []).map((r: any) => r.listing_id);
}

/**
 * Up to three listings closest to this one: same kind first, then shared sports and categories.
 * Nothing is returned unless there is a real overlap, so the row never shows unrelated listings.
 */
export async function getSimilarListings(listing: Listing, limit = 3): Promise<Listing[]> {
  const score = (other: Listing) => {
    const sharedSports = other.sports.filter((s) => listing.sports.includes(s)).length;
    const sharedCategories = (other.categories ?? []).filter((c) => (listing.categories ?? []).includes(c)).length;
    const sharedTypes = other.types.filter((t) => listing.types.includes(t)).length;
    if (sharedSports + sharedCategories === 0) return 0;
    return sharedCategories * 3 + sharedSports * 2 + sharedTypes * 2 + (other.country && other.country === listing.country ? 1 : 0);
  };
  return (await getListings())
    .filter((other) => other.slug !== listing.slug)
    .map((other) => ({ other, points: score(other) }))
    .filter((entry) => entry.points > 0)
    .sort((a, b) => b.points - a.points || a.other.name.localeCompare(b.other.name))
    .slice(0, limit)
    .map((entry) => entry.other);
}

/** One published listing. */
export async function getListing(slug: string): Promise<Listing | undefined> {
  return (isConfigured ? await allListings() : sample.listings).find((l) => l.slug === slug);
}

export async function getTips(filter: { sport?: string; listingSlug?: string } = {}): Promise<Tip[]> {
  if (!isConfigured) {
    return sample.tips
      .filter((t) => (!filter.sport || t.sport === filter.sport) && (!filter.listingSlug || t.listingSlug === filter.listingSlug))
      .sort((a, b) => b.eventStart.localeCompare(a.eventStart));
  }
  let query = publicClient()
    .from("tips")
    .select("*, listings!inner(slug), sports!inner(slug, name), competitions(name), markets(name)")
    .eq("status", "published");
  if (filter.sport) query = query.eq("sports.slug", filter.sport);
  if (filter.listingSlug) query = query.eq("listings.slug", filter.listingSlug);
  const { data, error } = await query.order("event_start", { ascending: false }).limit(60);
  warn("tips", error);
  return (data ?? []).map(toTip);
}

export async function getArticles(): Promise<Article[]> {
  if (!isConfigured) return sample.articles;
  const { data, error } = await publicClient()
    .from("articles")
    .select("slug, title, excerpt, author_name, published_at, is_sponsored, categories(name)")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(30);
  warn("articles", error);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((a: any) => ({
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    category: a.categories?.name ?? "Article",
    author: a.author_name,
    publishedAt: a.published_at,
    isSponsored: a.is_sponsored,
  }));
}

export async function getArticle(slug: string): Promise<Article | undefined> {
  if (!isConfigured) return sample.articles.find((a) => a.slug === slug);
  const { data, error } = await publicClient()
    .from("articles")
    .select("slug, title, excerpt, body, author_name, published_at, is_sponsored, sponsor_name, categories(name)")
    .eq("status", "published")
    .eq("slug", slug)
    .maybeSingle();
  warn("article", error);
  if (!data) return undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const a = data as any;
  return {
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    body: a.body || undefined,
    category: a.categories?.name ?? "Article",
    author: a.author_name,
    publishedAt: a.published_at,
    isSponsored: a.is_sponsored,
    sponsorName: a.sponsor_name ?? undefined,
  };
}

/** Today's date in Brisbane, as YYYY-MM-DD. */
const brisbaneToday = () => new Date(Date.now() + 10 * 3_600_000).toISOString().slice(0, 10);

/** Spotlights that have started, newest first. Includes finished ones for the archive page. */
export async function getSpotlights(): Promise<Spotlight[]> {
  if (!isConfigured) return [sample.spotlight];
  const { data, error } = await publicClient()
    .from("spotlights")
    .select("kind, headline, body, is_sponsored, starts_on, listings!inner(slug)")
    .lte("starts_on", brisbaneToday())
    .order("starts_on", { ascending: false })
    .limit(60);
  warn("spotlights", error);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((row: any) => ({
    kind: row.kind,
    listingSlug: row.listings.slug,
    headline: row.headline,
    body: row.body,
    isSponsored: row.is_sponsored,
    startsOn: row.starts_on,
  }));
}

/** The spotlight running today, if any. */
export async function getSpotlight(): Promise<Spotlight | undefined> {
  if (!isConfigured) return sample.spotlight;
  const today = brisbaneToday();
  const { data, error } = await publicClient()
    .from("spotlights")
    .select("kind, headline, body, is_sponsored, starts_on, listings!inner(slug)")
    .lte("starts_on", today)
    .gte("ends_on", today)
    .order("starts_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  warn("spotlight", error);
  if (!data) return undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = data as any;
  return { kind: row.kind, listingSlug: row.listings.slug, headline: row.headline, body: row.body, isSponsored: row.is_sponsored, startsOn: row.starts_on };
}

export async function getTip(id: string): Promise<Tip | undefined> {
  if (!isConfigured) return sample.tips.find((t) => t.id === id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
  const { data, error } = await publicClient()
    .from("tips")
    .select("*, listings!inner(slug), sports!inner(slug, name), competitions(name), markets(name)")
    .eq("status", "published")
    .eq("id", id)
    .maybeSingle();
  warn("tip", error);
  return data ? toTip(data) : undefined;
}

/**
 * Latest videos and episodes pulled from listings' feeds.
 * With `onePerListing`, each show or channel appears once (its newest item), featured listings first,
 * so one busy channel can't fill a whole row.
 */
export async function getContent(
  filter: { listingSlug?: string; kind?: "episode" | "video"; limit?: number; onePerListing?: boolean } = {},
): Promise<ContentItem[]> {
  if (!isConfigured) return [];
  const limit = filter.limit ?? 6;
  let query = publicClient().from("content_items").select("kind, title, url, thumbnail_url, published_at, listings!inner(name, slug, is_featured, attributes)");
  if (filter.listingSlug) query = query.eq("listings.slug", filter.listingSlug);
  if (filter.kind) query = query.eq("kind", filter.kind);
  const { data, error } = await query.order("published_at", { ascending: false }).limit(filter.onePerListing ? 120 : limit);
  warn("content", error);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rows = (data ?? []) as any[];
  if (filter.onePerListing) {
    const all = rows;
    const seen = new Set<string>();
    rows = rows.filter((row) => !seen.has(row.listings?.slug) && seen.add(row.listings?.slug));
    // Featured listings first; within each group the newest stays first.
    const order = (r: any) => r.listings?.attributes?.featured_order ?? Number.MAX_SAFE_INTEGER; // eslint-disable-line @typescript-eslint/no-explicit-any
    const featuredRows = rows.filter((r) => r.listings?.is_featured).sort((a, b) => order(a) - order(b));
    const onePerShow = [...featuredRows, ...rows.filter((r) => !r.listings?.is_featured)];
    // With fewer shows than places, top the row up with the next-newest items rather than leave gaps.
    const chosen = new Set(onePerShow.map((r) => r.url));
    rows = [...onePerShow, ...all.filter((r) => !chosen.has(r.url))].slice(0, limit);
  }
  return rows.map((c) => ({
    kind: c.kind,
    title: c.title,
    url: c.url,
    thumbnailUrl: c.thumbnail_url ?? undefined,
    publishedAt: c.published_at,
    listingName: c.listings?.name,
    listingSlug: c.listings?.slug,
  }));
}

/** Record from tips graded on Grinners only. Never mixes in a creator's own claims. */
export function gradedRecord(tips: Tip[]) {
  const graded = tips.filter((t) => t.result === "won" || t.result === "lost");
  const won = graded.filter((t) => t.result === "won").length;
  return { won, lost: graded.length - won, graded: graded.length };
}
