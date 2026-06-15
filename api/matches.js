// ============================================================
// WC26 SHARE LEAGUE — LIVE FEED PROXY (Vercel serverless function)
// ------------------------------------------------------------
// Pulls real World Cup fixtures from API-Football, maps them into
// the shape the front-end expects, and keeps the API key server-side.
// The key is read from the API_FOOTBALL_KEY environment variable.
// ============================================================

const API_BASE = "https://v3.football.api-sports.io";

// API-Football national-team name -> our 3-letter code.
// To track more teams: add an entry here AND a matching TEAMS entry
// in index.html (the seed data block). Only fixtures where BOTH teams
// are known are returned, so unknown teams are simply skipped.
const TEAM_CODES = {
  "argentina": "ARG",
  "france": "FRA",
  "brazil": "BRA",
  "england": "ENG",
  "spain": "ESP",
  "portugal": "POR",
  "germany": "GER",
  "netherlands": "NED",
  "usa": "USA",
  "united states": "USA",
  "united states of america": "USA",
  "senegal": "SEN",
  "paraguay": "PAR",
  "croatia": "CRO",
  "morocco": "MAR",
  "japan": "JPN",
  "mexico": "MEX",
  "belgium": "BEL",
  "colombia": "COL",
  "uruguay": "URU",
  "switzerland": "SUI",
  "iran": "IRN",
  "denmark": "DEN",
  "turkey": "TUR",
  "türkiye": "TUR",
  "ecuador": "ECU",
  "austria": "AUT",
  "norway": "NOR",
  "czechia": "CZE",
  "czech republic": "CZE",
  "algeria": "ALG",
  "egypt": "EGY",
};

function codeFor(name) {
  if (!name) return null;
  return TEAM_CODES[name.trim().toLowerCase()] || null;
}

// API-Football round string -> our round key (must exist in SCORING.roundPots).
function roundKey(round) {
  const r = (round || "").toLowerCase();
  if (r.includes("group")) return "group";
  if (r.includes("round of 32")) return "r32";
  if (r.includes("round of 16")) return "r16";
  if (r.includes("quarter")) return "qf";
  if (r.includes("semi")) return "sf";
  if (r.includes("3rd") || r.includes("third")) return "third";
  if (r.includes("final")) return "final";
  return "group";
}

const LIVE_STATUSES = new Set(["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT"]);
const DONE_STATUSES = new Set(["FT", "AET", "PEN"]);

function statusFor(short) {
  if (LIVE_STATUSES.has(short)) return "live";
  if (DONE_STATUSES.has(short)) return "final";
  return "upcoming"; // NS, TBD, PST, etc.
}

function whenStr(iso) {
  try {
    const d = new Date(iso);
    const day = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
    return `${day} · ${time} UTC`;
  } catch {
    return "";
  }
}

export default async function handler(req, res) {
  const key = process.env.API_FOOTBALL_KEY;
  const league = req.query.league || "1"; // 1 = FIFA World Cup in API-Football
  const season = req.query.season || "2026";
  const ttl = Number(process.env.FEED_CACHE_TTL || "60"); // edge-cache seconds

  if (!key) {
    res.status(500).json({ error: "API_FOOTBALL_KEY env var is not set" });
    return;
  }

  try {
    const upstream = await fetch(
      `${API_BASE}/fixtures?league=${league}&season=${season}`,
      { headers: { "x-apisports-key": key } }
    );
    if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
    const data = await upstream.json();
    const list = Array.isArray(data.response) ? data.response : [];

    const matches = [];
    for (const f of list) {
      const a = codeFor(f.teams?.home?.name);
      const b = codeFor(f.teams?.away?.name);
      if (!a || !b) continue; // only teams someone can own

      const status = statusFor(f.fixture?.status?.short);
      const m = {
        id: "wc-" + f.fixture.id,
        round: roundKey(f.league?.round),
        status,
        a,
        b,
        group: f.fixture?.venue?.city || "",
      };
      if (status === "upcoming") {
        m.when = whenStr(f.fixture?.date);
      } else {
        m.sa = f.goals?.home ?? 0;
        m.sb = f.goals?.away ?? 0;
        if (status === "live") m.minute = f.fixture?.status?.elapsed ?? 0;
      }
      matches.push(m);
    }

    // Edge-cache so visitor traffic doesn't blow the API rate limit:
    // the upstream API is hit at most ~once per `ttl` seconds regardless
    // of how many people are watching.
    res.setHeader("Cache-Control", `s-maxage=${ttl}, stale-while-revalidate=${ttl * 10}`);
    res.status(200).json({
      source: "api-football",
      league,
      season,
      count: matches.length,
      updated: new Date().toISOString(),
      matches,
    });
  } catch (e) {
    res.status(502).json({ error: String(e?.message || e) });
  }
}
