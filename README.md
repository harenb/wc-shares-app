# The Exchange — WC26 Share League

A live World Cup 2026 share-league standings site. Each player invests 100
shares across teams; when a team wins, its points pot is split among its owners
in proportion to ownership. Standings, ownership %, payouts, and portfolios are
all computed from the data.

- **`index.html`** — the entire front-end (React via in-browser Babel). The
  seed data (players, share allocations, teams, scoring) lives in the data
  `<script>` block near the top.
- **`api/matches.js`** — a serverless function that pulls real fixtures from
  API-Football, maps them to the app's team codes, and hides your API key.

The site runs in two modes automatically:

- **Live feed** — when `/api/matches` responds (i.e. deployed with a key set),
  the header shows a green **Live feed** chip and scores refresh on their own
  (every 60s while a match is in play, every 5 min otherwise).
- **Manual** — if the feed is unavailable (no key, or you opened `index.html`
  directly as a file), it falls back to the built-in seed data and the **⚙
  Match Control** drawer, where you type scores yourself. Click the **Manual /
  Live feed** chip in the header to switch modes by hand.

The players and their share allocations are **your** data — no feed provides
them. The live feed only supplies fixtures, scores, and live minutes.

---

## Deploy to Vercel (no local tools needed)

### 1. Get a free API-Football key

1. Sign up at <https://dashboard.api-football.com/register> (the direct
   API-Sports plan — **not** the RapidAPI listing; this code uses the
   `x-apisports-key` header).
2. Confirm your email and open the dashboard → copy your **API key**.
3. Free tier = **100 requests/day**. See "Rate limits" below.

### 2. Put the code on GitHub

Easiest without installing anything locally:

1. Create a new repo at <https://github.com/new> (e.g. `wc26-share-league`).
2. On the empty repo page, click **uploading an existing file** and drag in
   `index.html`, the `api/` folder, `package.json`, and `.gitignore`. Commit.

### 3. Import into Vercel

1. Go to <https://vercel.com/new>, sign in with GitHub, and import the repo.
2. Framework preset: **Other**. No build command, no output dir — leave defaults.
3. Before deploying, open **Environment Variables** and add:
   - `API_FOOTBALL_KEY` = *your key from step 1*
   - *(optional)* `FEED_CACHE_TTL` = `60` (edge-cache seconds; see below)
4. Click **Deploy**. You'll get a shareable `https://<your-app>.vercel.app` URL.

That's it — share the URL. Pushing a change to GitHub auto-redeploys.

> **Alternative (Vercel CLI):** if you have Node installed, run `npm i -g vercel`
> then `vercel` in this folder, and `vercel env add API_FOOTBALL_KEY`. No GitHub
> needed.

---

## Rate limits — important

The free API-Football tier allows **100 requests/day**. The serverless function
edge-caches responses for `FEED_CACHE_TTL` seconds (default 60), so the upstream
API is hit at most ~once per minute **no matter how many people are watching**.

Even so, continuous 60s polling is ~1,440 hits/day — over the free cap. Practical
options:

- Keep the tab open only while you're actually watching matches (the app polls
  every 5 min when nothing is live, ~288/day).
- Raise `FEED_CACHE_TTL` (e.g. `900` = 15-min cache → ~96/day, under the cap) at
  the cost of slower live updates.
- Upgrade the API-Football plan if you want true minute-by-minute updates with
  lots of viewers — the paid tiers are inexpensive.

If you hit the daily limit, the feed simply stops updating until it resets; the
last scores stay on screen and you can switch to **Manual** to keep going.

---

## Customising

- **Players / ownership:** edit `PLAYERS` and `SHARES` in the data block in
  `index.html`. `SHARES[player][team]` is that player's **% stake** in the team;
  for each team, its owners' stakes should add up to 100% (this is exactly the
  layout of `WC Stock Picks - Input data.csv` — one column per team summing to
  100%). The engine uses these directly as the weights that split each pot.
- **Scoring:** edit `SCORING` (round pots, draw factor) in the same block.
- **Tracking more teams:** add the team to `TEAMS` in `index.html` *and* to
  `TEAM_CODES` in `api/matches.js` (map the exact API-Football team name to your
  code). Fixtures are only shown when both teams are known.
- **Different competition/season:** the function defaults to API-Football league
  `1` (FIFA World Cup), season `2026`. Override per request with
  `/api/matches?league=<id>&season=<year>`.
