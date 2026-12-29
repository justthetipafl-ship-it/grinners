-- Puts back the featured set and BestBook wording from before 29 December 2026.
update listings set is_featured = false, attributes = attributes - 'featured_order' where is_featured;
update listings l set is_featured = true, attributes = coalesce(l.attributes, '{}'::jsonb) || jsonb_build_object('featured_order', v.pos)
from (values ('kairos-edge-bb71',1),('joshua-reed',2),('surges-and-sixes',3),('sharp-shot-picks-de0e',4),('jack-borman',5),('statchief',6),('hockey-insights',7)) as v(slug, pos)
where l.slug = v.slug;
update listings set tagline = 'Free odds screen, arbs, outliers, dfs tool + 22$/month API', pricing = 'free', pricing_note = null where slug = 'best-book';
