"""Builds a draft-listings SQL file in the same shape as supabase/draft_listings_*.sql.

Usage: python3 scripts/draft_listings.py <batch.py> <out.sql>
The batch file defines TITLE, DATE and L (a list built with L1/RAW below).
Every statement is an insert that skips existing names, slugs and X handles.
"""
import json, re, sys
q = lambda s: "null" if s is None else "'" + s.replace("'", "''") + "'"
arr = lambda xs, t: "array[" + ",".join(q(x) for x in xs) + "]::" + t
X = lambda h: ("X", "https://x.com/" + h)
W = lambda u: ("Website", u)
T = ("tipster",); TC = ("tipster", "creator"); TOOL = ("tool",)

def L1(slug, name, h, fol, types, tag, bio, price, note, sp, c, feats, vet, url=None, cats=(), extra=()):
    links = ([W(url)] if url else []) + [X(h)] + list(extra)
    return dict(slug=slug, name=name, types=list(types), tag=tag, bio=bio, url=url or "https://x.com/" + h,
                price=price, note=note, sports=sp, cats=list(cats), country=c, feats=feats, links=links,
                vet=vet, fol=fol, handle=h)

def build(title, date, L, features_ts="src/lib/features.ts"):
    ok = set(re.findall(r'"([A-Za-z][^"]*)"', open(features_ts).read()))
    out = ["-- " + title + ". All hidden until checked and published in admin.",
           "-- Skipped if a listing with the same name or slug already exists.", ""]
    for r in L:
        bad = [f for f in r["feats"] if f not in ok]
        assert not bad, (r["name"], bad)
        a = {"starter": True, "vet_note": r["vet"]}
        if r.get("fol"): a["x_followers"] = int(r["fol"]); a["x_followers_at"] = date
        if r["country"]: a["country"] = r["country"]
        if r["cats"]: a["categories"] = r["cats"]
        hx = ""
        if r.get("handle"):
            hx = " and not exists (select 1 from listing_links k where lower(k.url) ~ '(x|twitter)\\.com/@?" + r["handle"].lower() + "($|[/?])')"
        out.append("insert into listings (slug, name, types, tagline, bio, website_url, pricing, pricing_note, sports, category, features, status, attributes) select "
                   + ", ".join([q(r["slug"]), q(r["name"]), arr(r["types"], "listing_type[]"), q(r["tag"]), q(r["bio"]), q(r["url"]),
                                q(r["price"]) + "::pricing_model", q(r["note"]), arr(r["sports"], "text[]"),
                                q(r["cats"][0] if r["cats"] else None), arr(r["feats"], "text[]"), "'draft'::publish_status",
                                q(json.dumps(a)) + "::jsonb"])
                   + " where not exists (select 1 from listings where lower(name) = lower(" + q(r["name"]) + "))" + hx
                   + " on conflict (slug) do nothing;")
        vals = ",".join("(" + q(p) + "," + q(u) + ")" for p, u in r["links"])
        out.append("insert into listing_links (listing_id, platform, url) select l.id, v.platform, v.url from listings l, (values " + vals
                   + ") as v(platform,url) where l.slug = " + q(r["slug"]) + " and l.status = 'draft' and not exists (select 1 from listing_links k where k.listing_id = l.id);")
    return "\n".join(out) + "\n"

if __name__ == "__main__":
    ns = {"L1": L1, "X": X, "W": W, "T": T, "TC": TC, "TOOL": TOOL}
    exec(open(sys.argv[1]).read(), ns)
    open(sys.argv[2], "w").write(build(ns["TITLE"], ns["DATE"], ns["L"]))
    print(len(ns["L"]))
