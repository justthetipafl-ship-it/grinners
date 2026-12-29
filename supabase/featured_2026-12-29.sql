-- New featured set, 29 December 2026, plus tidier BestBook wording. Safe to run again.
update listings set is_featured = false, attributes = attributes - 'featured_order'
where is_featured and slug not in ('best-book','statz-cricket','steadypicks','swish-bets','sportsphere-hq-aa57','betbugs','beasyfc-7e2e','nz-trial-watcher');
update listings l set is_featured = true, attributes = coalesce(l.attributes, '{}'::jsonb) || jsonb_build_object('featured_order', v.pos)
from (values ('best-book',1),('statz-cricket',2),('steadypicks',3),('swish-bets',4),('sportsphere-hq-aa57',5),('betbugs',6),('beasyfc-7e2e',7),('nz-trial-watcher',8)) as v(slug, pos)
where l.slug = v.slug and l.status = 'published';
update listings set tagline = 'Free odds screen, arbs, outliers and DFS tool, plus a $22 a month API.', pricing = 'freemium', pricing_note = 'The tools are free. API access is $22 a month.'
where slug = 'best-book' and tagline = 'Free odds screen, arbs, outliers, dfs tool + 22$/month API';
