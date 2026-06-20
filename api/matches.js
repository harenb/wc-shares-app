// ============================================================
// WC26 SHARE LEAGUE — LIVE FEED PROXY (Vercel serverless function)
// ------------------------------------------------------------
// Pulls real World Cup fixtures from football-data.org, maps them into
// the shape the front-end expects, and keeps the API key server-side.
// The key is read from the FOOTBALL_DATA_KEY environment variable.
// ============================================================

const API_BASE = "https://api.football-data.org/v4";
const COMPETITION = "WC"; // FIFA World Cup

// football-data.org country name -> our 3-letter code.
// Mapping is by team name; if that misses, we fall back to the team's
// own three-letter abbreviation (tla) when it's one of our codes.
const TEAM_CODES = {
  "argentina": "ARG",
  "spain": "ESP",
  "france": "FRA",
  "england": "ENG",
  "portugal": "POR",
  "brazil": "BRA",
  "morocco": "MAR",
  "netherlands": "NED",
  "belgium": "BEL",
  "germany": "GER",
  "croatia": "CRO",
  "colombia": "COL",
  "mexico": "MEX",
  "senegal": "SEN",
  "uruguay": "URU",
  "usa": "USA",
  "united states": "USA",
  "united states of america": "USA",
  "japan": "JPN",
  "switzerland": "SUI",
  "iran": "IRN",
  "ir iran": "IRN",
  "denmark": "DEN",
  "turkey": "TUR",
  "türkiye": "TUR",
  "ecuador": "ECU",
  "austria": "AUT",
  "norway": "NOR",
  "czechia": "CZE",
  "czech republic": "CZE",
  "paraguay": "PAR",
  "algeria": "ALG",
  "egypt": "EGY",
};

const KNOWN_CODES = new Set(Object.values(TEAM_CODES));

// Returns our code if this team is one the league tracks, else null.
function ownedCode(team) {
  if (!team) return null;
  const byName = TEAM_CODES[(team.name || "").trim().toLowerCase()];
  if (byName) return byName;
  const tla = (team.tla || "").toUpperCase();
  if (KNOWN_CODES.has(tla)) return tla; // fallback to the team's own code
  return null;
}

// Display code for a team we don't track — use its own abbreviation so it
// still renders. It has no owners, so it scores nothing.
function displayCode(team) {
  const tla = (team && team.tla ? team.tla : "").toUpperCase();
  if (tla) return tla;
  const nm = (team && team.name ? team.name : "").toUpperCase().replace(/[^A-Z]/g, "");
  return nm.slice(0, 3) || "UNK";
}

// football-data.org stage -> our round key (must exist in SCORING.roundPots).
function roundKey(stage) {
  const s = (stage || "").toUpperCase();
  if (s.includes("GROUP")) return "group";
  if (s.includes("LAST_32")) return "r32";
  if (s.includes("LAST_16")) return "r16";
  if (s.includes("QUARTER")) return "qf";
  if (s.includes("SEMI")) return "sf";
  if (s.includes("THIRD") || s.includes("3RD")) return "third";
  if (s.includes("FINAL")) return "final";
  return "group";
}

const LIVE_STATUSES = new Set(["IN_PLAY", "PAUSED"]);
const DONE_STATUSES = new Set(["FINISHED", "AWARDED"]);

function statusFor(s) {
  if (LIVE_STATUSES.has(s)) return "live";
  if (DONE_STATUSES.has(s)) return "final";
  return "upcoming"; // SCHEDULED, TIMED, POSTPONED, etc.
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

// "GROUP_A" -> "Group A"
function groupLabel(g) {
  if (!g) return "";
  return g.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default async function handler(req, res) {
  const key = process.env.FOOTBALL_DATA_KEY;
  const ttl = Number(process.env.FEED_CACHE_TTL || "60"); // edge-cache seconds

  if (!key) {
    res.status(500).json({ error: "FOOTBALL_DATA_KEY env var is not set" });
    return;
  }

  try {
    const upstream = await fetch(
      `${API_BASE}/competitions/${COMPETITION}/matches`,
      { headers: { "X-Auth-Token": key } }
    );
    if (!upstream.ok) {
      const body = await upstream.text().catch(() => "");
      throw new Error(`upstream ${upstream.status} ${body.slice(0, 140)}`);
    }
    const data = await upstream.json();
    const list = Array.isArray(data.matches) ? data.matches : [];

    // Full tournament date range (from ALL fixtures, even ones we don't track)
    // so the score-evolution chart can span first day -> final.
    const allDates = list.map((f) => f.utcDate).filter(Boolean).sort();
    const start = allDates[0] || null;
    const end = allDates[allDates.length - 1] || null;

    const matches = [];
    const teamsMeta = {}; // display info for opponents the league doesn't track
    for (const f of list) {
      const oa = ownedCode(f.homeTeam);
      const ob = ownedCode(f.awayTeam);
      if (!oa && !ob) continue; // match doesn't involve any team we track

      const a = oa || displayCode(f.homeTeam);
      const b = ob || displayCode(f.awayTeam);
      if (!oa) teamsMeta[a] = { name: f.homeTeam.name || a, crest: f.homeTeam.crest || null };
      if (!ob) teamsMeta[b] = { name: f.awayTeam.name || b, crest: f.awayTeam.crest || null };

      const status = statusFor(f.status);
      const ft = (f.score && f.score.fullTime) || {};
      const m = {
        id: "wc-" + f.id,
        round: roundKey(f.stage),
        status,
        a,
        b,
        group: groupLabel(f.group),
        kickoff: f.utcDate,        // lets the UI tell "waiting" from "upcoming"
        when: whenStr(f.utcDate),
      };
      // This feed is delayed, so only completed matches carry a trustworthy
      // score. Anything in progress is shown as "awaiting result" with no score.
      if (status === "final") {
        m.sa = ft.home ?? 0;
        m.sb = ft.away ?? 0;
      }
      matches.push(m);
    }

    // Edge-cache so visitor traffic doesn't blow the rate limit (free tier
    // is 10 requests/minute): upstream is hit at most ~once per `ttl` seconds.
    res.setHeader("Cache-Control", `s-maxage=${ttl}, stale-while-revalidate=${ttl * 10}`);
    res.status(200).json({
      source: "football-data.org",
      competition: COMPETITION,
      count: matches.length,
      updated: new Date().toISOString(),
      start,
      end,
      teams: teamsMeta,
      matches,
    });
  } catch (e) {
    res.status(502).json({ error: String((e && e.message) || e) });
  }
}
