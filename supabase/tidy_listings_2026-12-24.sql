-- Tidy-up of live listings, 24 December 2026. Text comes from each listing's own page details or its X profile.
-- Statuses, featured spots, badges and updated_at are not touched. Undo: tidy_listings_2026-12-24_undo.sql
begin;

-- 1. Remove notes-to-self such as 'check current pricing' from the public pricing note.
update listings set pricing_note = nullif(trim(both '; ' from (
  select coalesce(string_agg(part, '; ' order by n), '') from regexp_split_to_table(pricing_note, ';\s*') with ordinality as t(part, n)
  where part !~* '^check\M'
)), '') where pricing_note ~* '(^|;\s*)check\M';
update listings set pricing_note = 'Free picks; membership trial is $0.99 for 7 days' where slug = 'mathodds' and pricing_note = 'Free picks; membership with a 2-week free trial';
update listings set pricing_note = '30-day free trial' where slug = 'sportsphere-hq-aa57' and pricing_note ilike '%black friday%';
update listings set pricing = 'freemium', pricing_note = 'Membership with the first 2 weeks free' where slug = 'racing-rant' and pricing = 'free';

-- 2. Tick features the listing's own text already describes (only where none were ticked).
update listings set features = array['Fantasy rankings','Projections','DFS lineups','Positive EV finder','Odds comparison','Bet tracking']::text[] where slug = '4for4' and cardinality(features) = 0;
update listings set features = array['Free picks','Paid picks']::text[] where slug = 'bens-betting' and cardinality(features) = 0;
update listings set features = array['Odds comparison','Positive EV finder','Arbitrage finder']::text[] where slug = 'betsniper' and cardinality(features) = 0;
update listings set features = array['Positive EV finder','Arbitrage finder']::text[] where slug = 'bookie-charity-7fef' and cardinality(features) = 0;
update listings set features = array['Guest interviews']::text[] where slug = 'business-of-betting' and cardinality(features) = 0;
update listings set features = array['Free plan','Web app']::text[] where slug = 'cleaning-the-glass' and cardinality(features) = 0;
update listings set features = array['Fantasy rankings']::text[] where slug = 'coaches-panel' and cardinality(features) = 0;
update listings set features = array['Free plan','Web app']::text[] where slug = 'databallr' and cardinality(features) = 0;
update listings set features = array['Free plan','Web app','Projections']::text[] where slug = 'dunks-and-threes' and cardinality(features) = 0;
update listings set features = array['Injury and lineup news','Daily content']::text[] where slug = 'establish-the-run' and cardinality(features) = 0;
update listings set features = array['Web app','Projections']::text[] where slug = 'evolving-hockey' and cardinality(features) = 0;
update listings set features = array['Free plan','Web app','Projections','Daily content']::text[] where slug = 'fangraphs' and cardinality(features) = 0;
update listings set features = array['Web app','Projections','Write-ups with reasoning']::text[] where slug = 'fantasy-football-hub' and cardinality(features) = 0;
update listings set features = array['Free plan','Bet tracking','Odds comparison']::text[] where slug = 'juice-reel' and cardinality(features) = 0;
update listings set features = array['Free picks']::text[] where slug = 'nathan-robinson-a328' and cardinality(features) = 0;
update listings set features = array['Free trial','Write-ups with reasoning']::text[] where slug = 'racing-rant' and cardinality(features) = 0;
update listings set features = array['Free plan','Web app','Matchup data']::text[] where slug = 'rbsdm' and cardinality(features) = 0;
update listings set features = array['DFS lineups','Projections','Injury and lineup news','Alerts and notifications']::text[] where slug = 'rotogrinders' and cardinality(features) = 0;
update listings set features = array['Injury and lineup news','Projections']::text[] where slug = 'rotowire' and cardinality(features) = 0;
update listings set features = array['Weekly show']::text[] where slug = 'sharp-or-square' and cardinality(features) = 0;
update listings set features = array['Free picks','Paid picks','Write-ups with reasoning','Staking guidance','Daily content']::text[] where slug = 'slips-n-tips-f778' and cardinality(features) = 0;
update listings set features = array['Paid picks']::text[] where slug = 'sports-investment-masterclass' and cardinality(features) = 0;
update listings set features = array['Free plan','Web app','Matchup data']::text[] where slug = 'tapology' and cardinality(features) = 0;

-- 3. Add the sport where the listing names one but none was ticked.
update listings set sports = array['nba','nfl']::text[] where slug = 'eagleeyesports-cc18' and cardinality(sports) = 0;
update listings set sports = array['racing']::text[] where slug = 'b337-16af' and cardinality(sports) = 0;
update listings set sports = array['soccer']::text[] where slug = 'fine-line-football-predictions-de68' and cardinality(sports) = 0;
update listings set sports = array['soccer']::text[] where slug = 'footballoddsapi-d974' and cardinality(sports) = 0;
update listings set sports = array['tennis']::text[] where slug = 'game-set-algo' and cardinality(sports) = 0;
update listings set sports = array['nhl']::text[] where slug = 'gner8-sports-intelligence-7d32' and cardinality(sports) = 0;
update listings set sports = array['soccer']::text[] where slug = 'scoutelligence-ec7b' and cardinality(sports) = 0;
update listings set sports = array['soccer']::text[] where slug = 'your-no-2-4627' and cardinality(sports) = 0;

-- 4. Give tools a category so they show up in the category filters (only where none was set).
update listings set category = 'Betting calculators', attributes = jsonb_set(attributes, '{categories}', '["Betting calculators"]'::jsonb) where slug = '96fgg-guide-asian-handicap-calculator-640d' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Fantasy tools', attributes = jsonb_set(attributes, '{categories}', '["Fantasy tools"]'::jsonb) where slug = '9cat-h2h-697f' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Odds comparison', attributes = jsonb_set(attributes, '{categories}', '["Odds comparison", "Betting calculators"]'::jsonb) where slug = 'alice-6e63' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Bet tracking and bankroll', attributes = jsonb_set(attributes, '{categories}', '["Bet tracking and bankroll"]'::jsonb) where slug = 'aurum-bet-tracker-a5e9' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Stats and data', attributes = jsonb_set(attributes, '{categories}', '["Stats and data"]'::jsonb) where slug = 'az-score-0c56' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'DFS and pick''em tools', attributes = jsonb_set(attributes, '{categories}', '["DFS and pick''em tools", "Bet tracking and bankroll"]'::jsonb) where slug = 'bankrollszn-51c6' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Bet tracking and bankroll', attributes = jsonb_set(attributes, '{categories}', '["Bet tracking and bankroll"]'::jsonb) where slug = 'betledger-9c33' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Fantasy tools', attributes = jsonb_set(attributes, '{categories}', '["Fantasy tools"]'::jsonb) where slug = 'breakout-9d1c' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Stats and data', attributes = jsonb_set(attributes, '{categories}', '["Stats and data"]'::jsonb) where slug = 'corner-hunter-201d' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections", "Positive EV and arbitrage"]'::jsonb) where slug = 'fine-line-football-predictions-de68' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Odds comparison', attributes = jsonb_set(attributes, '{categories}', '["Odds comparison", "Positive EV and arbitrage"]'::jsonb) where slug = 'footballoddsapi-d974' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections"]'::jsonb) where slug = 'gner8-sports-intelligence-7d32' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'DFS and pick''em tools', attributes = jsonb_set(attributes, '{categories}', '["DFS and pick''em tools", "Models and projections"]'::jsonb) where slug = 'hindcast-sports-5816' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections"]'::jsonb) where slug = 'lazyedge-d093' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Stats and data', attributes = jsonb_set(attributes, '{categories}', '["Stats and data", "Models and projections"]'::jsonb) where slug = 'leggully-d44e' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Odds comparison', attributes = jsonb_set(attributes, '{categories}', '["Odds comparison"]'::jsonb) where slug = 'linecompare-1313' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections", "Stats and data"]'::jsonb) where slug = 'matchup-engine-08c1' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Player prop research', attributes = jsonb_set(attributes, '{categories}', '["Player prop research"]'::jsonb) where slug = 'oddsare-21d4' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Player prop research', attributes = jsonb_set(attributes, '{categories}', '["Player prop research", "Positive EV and arbitrage"]'::jsonb) where slug = 'oddsflare-6d25' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Positive EV and arbitrage', attributes = jsonb_set(attributes, '{categories}', '["Positive EV and arbitrage", "Alerts and line movement"]'::jsonb) where slug = 'oddsniner-308c' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Odds comparison', attributes = jsonb_set(attributes, '{categories}', '["Odds comparison"]'::jsonb) where slug = 'openmarkets-bafb' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections"]'::jsonb) where slug = 'originstats-f644' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Player prop research', attributes = jsonb_set(attributes, '{categories}', '["Player prop research", "Positive EV and arbitrage"]'::jsonb) where slug = 'parlayscout-de8b' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Alerts and line movement', attributes = jsonb_set(attributes, '{categories}', '["Alerts and line movement", "Positive EV and arbitrage"]'::jsonb) where slug = 'pinnacle-terminal-8954' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Bet tracking and bankroll', attributes = jsonb_set(attributes, '{categories}', '["Bet tracking and bankroll"]'::jsonb) where slug = 'pixel-forge-plays-7025' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Community and social betting', attributes = jsonb_set(attributes, '{categories}', '["Community and social betting"]'::jsonb) where slug = 'pmill-311d' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Player prop research', attributes = jsonb_set(attributes, '{categories}', '["Player prop research"]'::jsonb) where slug = 'propjection-d2cf' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Player prop research', attributes = jsonb_set(attributes, '{categories}', '["Player prop research"]'::jsonb) where slug = 'propsdna-cf7b' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections"]'::jsonb) where slug = 'purebetziq-com-03dc' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections"]'::jsonb) where slug = 'scoutelligence-ec7b' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Positive EV and arbitrage', attributes = jsonb_set(attributes, '{categories}', '["Positive EV and arbitrage", "DFS and pick''em tools"]'::jsonb) where slug = 'sharp-shot-picks-de0e' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Positive EV and arbitrage', attributes = jsonb_set(attributes, '{categories}', '["Positive EV and arbitrage", "Odds comparison"]'::jsonb) where slug = 'sharp-signal-b620' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Stats and data', attributes = jsonb_set(attributes, '{categories}', '["Stats and data", "Models and projections"]'::jsonb) where slug = 'sharpai-9c54' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections", "Odds comparison"]'::jsonb) where slug = 'sportsphere-hq-aa57' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Stats and data', attributes = jsonb_set(attributes, '{categories}', '["Stats and data"]'::jsonb) where slug = 'statmuse' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Models and projections', attributes = jsonb_set(attributes, '{categories}', '["Models and projections", "Player prop research"]'::jsonb) where slug = 'statz-football-9915' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Fantasy tools', attributes = jsonb_set(attributes, '{categories}', '["Fantasy tools"]'::jsonb) where slug = 'supercoach-insight' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Fantasy tools', attributes = jsonb_set(attributes, '{categories}', '["Fantasy tools"]'::jsonb) where slug = 'swordplay-toolkit-d7c3' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Positive EV and arbitrage', attributes = jsonb_set(attributes, '{categories}', '["Positive EV and arbitrage"]'::jsonb) where slug = 'vantage-a76c' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Player prop research', attributes = jsonb_set(attributes, '{categories}', '["Player prop research"]'::jsonb) where slug = 'weak-spotz-8dff' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Stats and data', attributes = jsonb_set(attributes, '{categories}', '["Stats and data"]'::jsonb) where slug = 'wheelo-ratings' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;
update listings set category = 'Fantasy tools', attributes = jsonb_set(attributes, '{categories}', '["Fantasy tools"]'::jsonb) where slug = 'your-no-2-4627' and category is null and coalesce(jsonb_array_length(attributes->'categories'),0) = 0;

-- 5. Fill empty taglines and descriptions.
update listings set tagline = 'Aussie tipster with daily write-ups, free plays and a VIP service.' where slug = 'slips-n-tips-f778' and tagline = '';
update listings set tagline = 'Free daily betting cheat sheets and live streams across US sports.' where slug = 'gregcity-96d7' and tagline = '';
update listings set tagline = 'Outspoken commentary and analysis on Australian thoroughbred racing.' where slug = 'racing-rant' and tagline = '';
update listings set tagline = 'Positive-EV picks built on maths and data, with a focus on closing line value.' where slug = 'fairodds-6eca' and tagline = '';
update listings set bio = 'Racing Rant is a Sydney-based commentary and analysis service on thoroughbred racing, with videos on YouTube and a membership that starts with two free weeks.' where slug = 'racing-rant' and bio = '';
update listings set bio = 'FairOdds uses maths and data to find positive-EV bets across the NBA, NFL, NHL and soccer, with a focus on beating the closing line. Picks are shared through a Discord community, with a 3-day free trial.' where slug = 'fairodds-6eca' and bio = '';
update listings set bio = 'Bens Betting covers AFL and NFL player props from an AFL fan who enjoys a punt on the footy, with a paid season pass on Whop.' where slug = 'bens-betting' and bio = '';
update listings set bio = 'Tipster Diogo specialises in the NBA, sharing free picks with the reasoning behind them and running a free Discord community.' where slug = 'tipster-diogo' and bio = '';
update listings set bio = 'The Bet Desk hosts conversations for sports bettors on X, asking what they use, how they approach betting and what they rate.' where slug = 'the-bet-desk' and bio = '';

-- 6. Fix cut-off taglines and typos.
update listings set tagline = replace(tagline, 'Free DFS and sports betting research: projections, ownership, lineup optimizers, odds comparison and a bankroll tracker for NFL, NBA, MLB, N', 'Free DFS and betting research: projections, ownership, lineup optimizers, odds comparison and a bankroll tracker for US sports.') where slug = 'bankrollszn-51c6' and position('Free DFS and sports betting research: projections, ownership, lineup optimizers, odds comparison and a bankroll tracker for NFL, NBA, MLB, N' in tagline) > 0;
update listings set tagline = replace(tagline, 'Graded Pinnacle odds drops, Soft Radar and EV Alpha, a prematch +EV scanner across 250+ books vs a no-vig fair price. 7-day free trial (card', 'Graded Pinnacle odds drops, Soft Radar and EV Alpha, a prematch +EV scanner across 250+ books. 7-day free trial.') where slug = 'pinnacle-terminal-8954' and position('Graded Pinnacle odds drops, Soft Radar and EV Alpha, a prematch +EV scanner across 250+ books vs a no-vig fair price. 7-day free trial (card' in tagline) > 0;
update listings set tagline = replace(tagline, 'Australian punter', 'Australian punters') where slug = 'eagleeyesports-cc18' and tagline like '%Australian punter';
update listings set tagline = replace(tagline, 'Aussie punters,', 'Aussie punters.') where slug = 'bullsbetto-c970' and tagline like '%Aussie punters,';
update listings set tagline = replace(tagline, 'sharps , tipsters', 'sharps, tipsters') where slug = 'corner-hunter-201d' and position('sharps , tipsters' in tagline) > 0;
update listings set bio = replace(bio, 'tge Robon Hood', 'the Robin Hood') where slug = 'gner8-sports-intelligence-7d32' and position('tge Robon Hood' in bio) > 0;
update listings set bio = replace(bio, 'ParalyScout', 'ParlayScout') where slug = 'parlayscout-de8b' and position('ParalyScout' in bio) > 0;

-- 7. Countries stated on the owner's X profile.
update listings set attributes = jsonb_set(attributes, '{country}', '"HR"') where slug = '9cat-h2h-697f' and coalesce(attributes->>'country','') = '';
update listings set attributes = jsonb_set(attributes, '{country}', '"CA"') where slug = 'propedia' and coalesce(attributes->>'country','') = '';
update listings set attributes = jsonb_set(attributes, '{country}', '"US"') where slug = 'wcehoops' and coalesce(attributes->>'country','') = '';

-- 8. Links.
-- Wrong account: BlaisrBets pointed at Goat Fantasy.
update listing_links set url = 'https://x.com/BlaisrBets' where listing_id = (select id from listings where slug = 'blaisrbets') and url = 'https://x.com/GoatFantasyNews';
update listing_links set url = 'https://rotogrinders.com' where listing_id = (select id from listings where slug = 'rotogrinders') and platform = 'Website' and url = 'https://x.com/RotoGrinders';
update listing_links set url = 'https://x.com/RotoWire' where listing_id = (select id from listings where slug = 'rotowire') and url = 'https://x.com/RotoWire/photo';
-- An X link that only repeats the website, and an X account that no longer exists.
delete from listing_links where listing_id = (select id from listings where slug = 'bankrollszn-51c6') and platform = 'X' and url = 'https://bankrollszn.com';
delete from listing_links where listing_id = (select id from listings where slug = 'bullsbetto-c970') and url like 'https://x.com/darealchooks%';
-- Share-tracking tails (owners' own utm tags are left alone).
update listing_links set url = regexp_replace(url, '\?.*$', '') where url ~ '^https://open\.spotify\.com/.*\?si=' or url ~* '^https://(www\.)?(x|twitter)\.com/[^?]+\?s=[0-9]+' or url ~ '^https://www\.instagram\.com/[^?]+\?.*(utm_source=qr|hl=en|igsh)';
-- The same link listed twice on one page.
delete from listing_links a using listing_links b where a.listing_id = b.listing_id and a.url = b.url and a.platform = b.platform and (a.sort_order, a.id) > (b.sort_order, b.id);
-- Missing X accounts, confirmed by the site or channel named on the profile.
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/FotMob', 1 from listings l where l.slug = 'fotmob' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/DocsSports', 1 from listings l where l.slug = 'docs-sports' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/GuyBostonSports', 1 from listings l where l.slug = 'guy-boston-sports' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/LateRoundQB', 1 from listings l where l.slug = 'late-round-fantasy-football' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/SportsLine', 1 from listings l where l.slug = 'sportsline' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/OutlierDotBet', 1 from listings l where l.slug = 'outlier' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/CBBAnalytics', 1 from listings l where l.slug = 'cbb-analytics' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/bankroll_brian', 1 from listings l where l.slug = 'bankroll-brian' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/usageratepod', 1 from listings l where l.slug = 'usage-rate-podcast' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');
insert into listing_links (listing_id, platform, url, sort_order) select l.id, 'X', 'https://x.com/Statz_Ai', 1 from listings l where l.slug = 'statz-cricket' and not exists (select 1 from listing_links k where k.listing_id = l.id and k.url ~* '(//|www[.])(x|twitter)[.]com/');

commit;
