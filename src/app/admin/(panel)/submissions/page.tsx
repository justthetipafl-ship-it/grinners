import { reviewSubmission } from "../../actions";
import { Notices } from "@/components/AdminForm";
import { listingChanges, type ListingRow } from "@/lib/listing-update";
import { requireAdmin } from "@/lib/supabase";

const day = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", day: "numeric", month: "short" });

export default async function AdminSubmissions({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, isAdmin } = await requireAdmin();
  if (!isAdmin) return null;
  const { data: submissions, error: loadError } = await supabase
    .from("submissions")
    .select("id, kind, payload, contact_email, status, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  // Owner updates are compared with what each listing says now, so the changes can be seen before they're applied.
  const updates = (submissions ?? []).filter((s) => s.payload?.request === "update" && s.status !== "rejected");
  const slugs = [...new Set(updates.map((s) => String(s.payload.listing_slug ?? "")))];
  const [listings, sports] = slugs.length
    ? await Promise.all([
        supabase.from("listings").select("*, listing_links(id, platform, url, sort_order)").in("slug", slugs),
        supabase.from("sports").select("slug, name"),
      ])
    : [null, null];
  const compareError = listings?.error ?? sports?.error;
  const bySlug = new Map((listings?.data ?? []).map((l) => [l.slug, l as ListingRow]));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="display text-3xl uppercase">Suggestions</h1>
      <Notices error={error ?? loadError?.message ?? compareError?.message} />
      <p className="text-sm text-muted">
        Approving a listing request starts a draft listing filled in with everything they gave (description, features, sports, country, pricing
        and links) and opens it, so you can check it and vet it before publishing. An update to an existing listing shows what would change: untick anything you don&apos;t want, then apply it. It goes live
        straight away if the listing is published, so confirm by email that the sender runs the listing first. Accepting a spotlight request only marks it accepted: reply to them by email, then write the spotlight under Spotlights.
        Treat every link here as unchecked.
      </p>
      {submissions?.length ? (
        <ul className="flex flex-col gap-3">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {submissions.map((s: any) => (
            <li key={s.id} className="rounded-card border border-line bg-surface p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {s.payload?.request === "update" && (
                      <span className="mr-2 rounded-full border border-fg/40 px-2 py-0.5 text-xs font-semibold">Update to an existing listing</span>
                    )}
                    {s.kind === "feature_request" && (
                      <span className="mr-2 rounded-full border border-spotlight/50 bg-spotlight/15 px-2 py-0.5 text-xs font-semibold text-spotlight">
                        Spotlight request
                      </span>
                    )}
                    {String(s.payload?.name ?? "Unnamed")}
                    {s.kind !== "feature_request" && <span className="font-normal text-muted"> · {String(s.payload?.type ?? "")}</span>}
                  </p>
                  <p className="break-all font-mono text-xs text-muted">{String(s.payload?.url ?? "")}</p>
                </div>
                <span className="text-xs text-muted">
                  {day.format(new Date(s.created_at))} · {s.status}
                </span>
              </div>
              {s.payload?.sports && <p className="mt-2 text-muted">Sports: {String(s.payload.sports)}</p>}
              {s.payload?.tagline && <p className="mt-2 font-medium">{String(s.payload.tagline)}</p>}
              {s.payload?.bio && <p className="mt-2 whitespace-pre-line text-muted">{String(s.payload.bio)}</p>}
              {Array.isArray(s.payload?.features) && s.payload.features.length > 0 && (
                <p className="mt-2 text-muted">Features: {s.payload.features.map(String).join(" · ")}</p>
              )}
              {(s.payload?.country || s.payload?.pricing || s.payload?.pricing_note) && (
                <p className="mt-2 text-muted">
                  {[s.payload?.country && `Based in ${String(s.payload.country)}`, s.payload?.pricing && `Pricing: ${String(s.payload.pricing)}`, s.payload?.pricing_note && String(s.payload.pricing_note)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {[s.payload?.x_url, s.payload?.youtube_url, s.payload?.podcast_url, ...(Array.isArray(s.payload?.other_links) ? s.payload.other_links : [])].filter(Boolean).length > 0 && (
                <p className="mt-2 break-all font-mono text-xs text-muted">
                  {[s.payload?.x_url, s.payload?.youtube_url, s.payload?.podcast_url, ...(Array.isArray(s.payload?.other_links) ? s.payload.other_links : [])]
                    .filter(Boolean)
                    .map(String)
                    .join("  ·  ")}
                </p>
              )}
              {s.payload?.why && <p className="mt-2">{String(s.payload.why)}</p>}
              {s.payload?.pitch && <p className="mt-2 whitespace-pre-line">{String(s.payload.pitch)}</p>}
              <p className="mt-2 text-xs text-muted">
                {s.payload?.is_owner ? "Says they run it. " : ""}
                {s.payload?.sponsored_interest ? "Interested in a paid, labelled spotlight. " : ""}
                {s.contact_email ? `Contact: ${s.contact_email}` : "No contact email."}
              </p>
              {s.payload?.request === "update" && s.status !== "rejected" && !compareError && (
                <UpdateReview submission={s} listing={bySlug.get(String(s.payload.listing_slug ?? ""))} sports={sports?.data ?? []} />
              )}
              {s.status === "new" && s.payload?.request !== "update" && (
                <form action={reviewSubmission} className="mt-3 flex gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <button name="decision" value="approve" className="h-9 rounded-control bg-grin px-4 text-xs font-semibold text-ink hover:brightness-110">
                    {s.kind === "feature_request" ? "Accept" : "Approve and start draft"}
                  </button>
                  <button name="decision" value="reject" className="h-9 rounded-control border border-line px-4 text-xs text-muted hover:text-fg">
                    Reject
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !loadError && <p className="rounded-card border border-dashed border-line p-10 text-center text-muted">No suggestions yet.</p>
      )}
    </div>
  );
}

/** What an owner's update would change, with a tick box for each change. */
function UpdateReview({
  submission,
  listing,
  sports,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  submission: any;
  listing?: ListingRow;
  sports: { slug: string; name: string }[];
}) {
  const isNew = submission.status === "new";
  const reject = isNew && (
    <button name="decision" value="reject" className="h-9 rounded-control border border-line px-4 text-xs text-muted hover:text-fg">
      Reject
    </button>
  );
  if (!listing) {
    return (
      <form action={reviewSubmission} className="mt-3 flex flex-col items-start gap-3 border-t border-line pt-3">
        <input type="hidden" name="id" value={submission.id} />
        <p>The listing this is about no longer exists, or its web address has changed.</p>
        {reject}
      </form>
    );
  }
  const { changes, notes } = listingChanges(submission.payload, listing, sports);
  if (!isNew && !changes.length) return null;

  const review = (
    <form action={reviewSubmission} className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
      <input type="hidden" name="id" value={submission.id} />
      <p className="font-semibold">{changes.length ? `Changes to ${listing.name}` : `Nothing in this update is different from what ${listing.name} says now.`}</p>
      {changes.map((c) => (
        <label key={c.key} className="flex items-start gap-3">
          <input type="checkbox" name="apply" value={c.key} defaultChecked={c.ticked} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-grin)]" />
          <span className="min-w-0 flex-1 break-words">
            <span className="font-medium">{c.label}</span>
            <span className="block whitespace-pre-line text-muted">Now: {c.before || "blank"}</span>
            <span className="block whitespace-pre-line">New: {c.after || "blank"}</span>
          </span>
        </label>
      ))}
      {notes.map((n) => (
        <p key={n} className="text-xs text-muted">
          {n}
        </p>
      ))}
      <div className="flex gap-2">
        <button name="decision" value="approve" className="h-9 rounded-control bg-grin px-4 text-xs font-semibold text-ink hover:brightness-110">
          {changes.length ? "Apply ticked changes" : "Mark as done"}
        </button>
        {reject}
      </div>
    </form>
  );
  if (isNew) return review;
  // Already accepted: kept to one side, since the listing may have been edited on purpose since then.
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-muted hover:text-fg">
        {changes.length} {changes.length === 1 ? "answer differs" : "answers differ"} from the listing now
      </summary>
      {review}
    </details>
  );
}
