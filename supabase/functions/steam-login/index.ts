import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const STEAM = "https://steamcommunity.com/openid/login";
const SITE = Deno.env.get("SITE_URL");
const BASE = Deno.env.get("SUPABASE_URL")!;
const SELF = `${BASE}/functions/v1/steam-login`;
const db = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// Қате болса, пайдаланушыны сайтқа қайтарып, себебін көрсетеміз
const fail = (code: string) => Response.redirect(`${SITE}#error=${code}`);

async function getJson(url: string, headers = {}) {
  try { const r = await fetch(url, { headers }); return r.ok ? await r.json() : null; }
  catch { return null; }
}

async function saveProfile(uid: string, sid: string) {
  const key = Deno.env.get("STEAM_API_KEY")!;
  const api = "https://api.steampowered.com";
  const [sum, games, stats, faceit] = await Promise.all([
    getJson(`${api}/ISteamUser/GetPlayerSummaries/v2/?key=${key}&steamids=${sid}`),
    getJson(`${api}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${sid}&include_played_free_games=1`),
    getJson(`${api}/ISteamUserStats/GetUserStatsForGame/v2/?key=${key}&steamid=${sid}&appid=730`),
    getJson(`https://open.faceit.com/data/v4/players?game=cs2&game_player_id=${sid}`,
      { Authorization: `Bearer ${Deno.env.get("FACEIT_API_KEY")}` }),
  ]);
  const p = sum?.response?.players?.[0];
  const min = games?.response?.games?.find((g: any) => g.appid === 730)?.playtime_forever;
  const stat = (n: string) => stats?.playerstats?.stats?.find((s: any) => s.name === n)?.value;
  const hours = min ? Math.round(min / 60) : null; // профиль жабық болса null
  const kills = stat("total_kills"), deaths = stat("total_deaths");
  const kd = kills && deaths ? Math.round((kills / deaths) * 100) / 100 : null;
  const elo = faceit?.games?.cs2?.faceit_elo ?? null;
  // FACEIT ELO бар болса сол, болмаса сағат пен K/D бойынша болжам
  const rating = elo ?? Math.round(600 + Math.min(hours ?? 500, 4000) * 0.25 + ((kd ?? 1) - 1) * 600);
  const { error } = await db.from("profiles").upsert({
    id: uid, steam_id: sid, name: p?.personaname ?? sid, avatar: p?.avatarfull ?? null,
    hours, kd, faceit_elo: elo, rating: Math.max(100, rating),
  });
  if (error) console.error(error.message);
}

Deno.serve(async (req) => {
  if (!SITE) return new Response("SITE_URL secret is not set", { status: 500 });
  const q = new URL(req.url).searchParams;
  if (!q.has("openid.mode")) {
    const p = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.return_to": SELF,
      "openid.realm": BASE,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    });
    return Response.redirect(`${STEAM}?${p}`);
  }
  if (q.get("openid.mode") === "cancel") return fail("cancel");
  const body = new URLSearchParams(q);
  body.set("openid.mode", "check_authentication");
  const check = await (await fetch(STEAM, { method: "POST", body })).text();
  const id = q.get("openid.claimed_id")?.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
  if (!check.includes("is_valid:true") || !id || q.get("openid.return_to") !== SELF)
    return fail("steam");

  const email = `${id}@steam.invalid`;
  await db.auth.admin.createUser({ email, email_confirm: true }); // бар болса, қате еленбейді
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error) { console.error(error.message); return fail("auth"); }
  await db.auth.admin.updateUserById(data.user.id, { app_metadata: { steam_id: id } });
  await saveProfile(data.user.id, id);
  return Response.redirect(`${SITE}#token=${data.properties.hashed_token}`);
});
