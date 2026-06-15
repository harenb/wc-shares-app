# The Exchange — WC26 Share League

A live World Cup 2026 share-league standings site. Each player invests 100
shares across teams; when a team wins, its points pot is split among its owners
in proportion to ownership. Standings, ownership %, payouts, and portfolios are
all computed from the data.

- **`index.html`** — the entire front-end (React via in-browser Babel). The
  seed data (players, share allocations, teams, scoring) lives in the data
  `<script>` block near the top.
- **`api/matches.js`** — a serverless function that pulls real fixtures from
  football-data.org, maps them to the app's team codes, and hides your API key.

The site runs in two modes automatically:

- **Live feed** — when `/api/matches` responds (i.e. deployed with a key set),
  the header shows a green **Live feed** chip and scores refresh on their own
  (every 60s while a match is in play, every 5 min otherwise).
- **Manual** — if the feed is unavailable (no key, or you opened `index.html`
  directly as a file), it falls back to the built-in seed data and the **⚙
  Match Control** drawer, where you type scores yourself. Click the **Manual /
  Live feed** chip in the header to switch modes by hand.

The players and their share allocations are **your** data — no feed provides
them. The live feed only supplies fixtures, results, and match status.

---

## Deploy to Vercel (no local tools needed)

### 1. Get a free football-data.org key

1. Sign up at <https://www.football-data.org/client/register> — it's free and
   the **free tier includes the FIFA World Cup**.
2. Check your email for the **API token** they send you.
3. Free tier = **10 requests/minute** (no tight daily cap). See "Rate limits".

### 2. Put the code on GitHub

Easiest without installing anything locally:

1. Create a new repo at <https://github.com/new> (e.g. `wc26-share-league`).
2. On the empty repo page, click **uploading an existing file** and drag in
   `index.html`, the `api/` folder, `package.json`, and `.gitignore`. Commit.

### 3. Import into Vercel

1. Go to <https://vercel.com/new>, sign in with GitHub, and import the repo.
2. Framework preset: **Other**. No build command, no output dir — leave defaults.
3. Before deploying, open **Environment Variables** and add:
   - `FOOTBALL_DATA_KEY` = *your token from step 1*
   - *(optional)* `FEED_CACHE_TTL` = `60` (edge-cache seconds; see below)
4. Click **Deploy**. You'll get a shareable `https://<your-app>.vercel.app` URL.

That's it — share the URL. Pushing a change to GitHub auto-redeploys.

> **Already deployed?** Adding or changing an env var does **not** affect the
> running site until you redeploy: Vercel → your project → **Deployments** →
> latest → **⋯ → Redeploy**.

> **Alternative (Vercel CLI):** if you have Node installed, run `npm i -g vercel`
> then `vercel` in this folder, and `vercel env add FOOTBALL_DATA_KEY`. No GitHub
> needed.

---

## Rate limits

The free football-data.org tier allows **10 requests/minute**. The serverless
function edge-caches responses for `FEED_CACHE_TTL` seconds (default 60), so the
upstream API is hit at most ~once per minute **no matter how many people are
watching** — comfortably inside the limit. There's no tight daily cap to worry
about, so the default 60s polling is fine.

If you ever get rate-limited, the feed simply stops updating until it clears; the
last scores stay on screen and you can switch to **Manual** to keep going.

> **No live scoring:** this feed is delayed, so the app never shows a live
> score. A match that has kicked off but isn't final yet appears under
> **"Waiting for data"** (matchup + ownership, no score); once the feed reports
> the final result it moves to the **Completed** tab and counts in the standings.

---

## Customising

- **Players / ownership:** edit `PLAYERS` and `SHARES` in the data block in
  `index.html`. `SHARES[player][team]` is that player's **% stake** in the team;
  for each team, its owners' stakes should add up to 100% (this is exactly the
  layout of `WC Stock Picks - Input data.csv` — one column per team summing to
  100%). The engine uses these directly as the weights that split each pot.
- **Scoring:** edit `SCORING` (round pots, draw factor) in the same block.
- **Tracking more teams:** add the team to `TEAMS` in `index.html` *and* to
  `TEAM_CODES` in `api/matches.js` (map the exact football-data.org team name to
  your code). Fixtures are only shown when both teams are known.
- **Different competition:** the function defaults to football-data.org
  competition `WC` (FIFA World Cup). Change the `COMPETITION` constant in
  `api/matches.js` to target another competition code.
