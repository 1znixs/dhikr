// dhikr app reminders: stores each phone's push subscription and sends prayer and adhkar reminders on time.
// POST {action:'save', sub, lat, lng, tz, prefs, khatmah}  -> upsert this phone
// POST {action:'remove', endpoint}                 -> forget this phone
// POST {action:'tick', key}                        -> called every minute by pg_cron (key = dhikr_config tick_key); sends what is due
// POST {action:'test', endpoint}                   -> sends one test notification to this phone
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

let vapidReady = false;
async function vapid() {
  if (vapidReady) return;
  const { data, error } = await db.from("dhikr_config").select("key,value");
  if (error) throw error;
  const c = Object.fromEntries((data || []).map((r: any) => [r.key, r.value]));
  webpush.setVapidDetails(c.vapid_subject, c.vapid_public, c.vapid_private);
  vapidReady = true;
}

// ---- prayer times, Umm al-Qura (same maths as the app's runtime.js) ----
const rad = (d: number) => d * Math.PI / 180, deg = (r: number) => r * 180 / Math.PI;
const fix = (a: number, b: number) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
function sunAt(jd: number) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), eqt: q / 15 - RA };
}
// local date parts and UTC offset (hours) of a time zone at a moment
function local(tz: string, at: Date) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23", weekday: "short" });
  const p: Record<string, string> = {}; f.formatToParts(at).forEach((x) => p[x.type] = x.value);
  const y = +p.year, m = +p.month, d = +p.day;
  const asUtc = Date.UTC(y, m - 1, d, +p.hour, +p.minute);
  const off = Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000) / 60;
  return { y, m, d, off, wd: p.weekday, mins: +p.hour * 60 + +p.minute };
}
// minutes after local midnight for each time
function times(y: number, m: number, d: number, lat: number, lng: number, off: number, ramadan: boolean) {
  const Y = m <= 2 ? y - 1 : y, M = m <= 2 ? m + 12 : m, A = Math.floor(Y / 100), B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + d + B - 1524.5 - lng / (15 * 24);
  const noon = (t: number) => fix(12 - sunAt(jd + t).eqt, 24);
  const angleTime = (angle: number, t: number, before = false) => {
    const { decl } = sunAt(jd + t);
    const T = deg(Math.acos((-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat))))) / 15;
    return noon(t) + (before ? -T : T);
  };
  const asrTime = (t: number) => { const { decl } = sunAt(jd + t); return angleTime(-deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - decl)))))), t); };
  let h: Record<string, number> = { fajr: 5, shuruq: 6, dhuhr: 12, asr: 13, maghrib: 18 };
  for (let pass = 0; pass < 2; pass++) {
    const t = (k: string) => h[k] / 24;
    h = { fajr: angleTime(18.5, t("fajr"), true), shuruq: angleTime(0.833, t("shuruq"), true), dhuhr: noon(t("dhuhr")), asr: asrTime(t("asr")), maghrib: angleTime(0.833, t("maghrib")) };
  }
  const out: Record<string, number> = {};
  for (const k of Object.keys(h)) out[k] = Math.round(fix(h[k] + off - lng / 15, 24) * 60) % 1440;
  out.isha = (out.maghrib + (ramadan ? 120 : 90)) % 1440;
  return out;
}

const NAMES: Record<string, string> = { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء" };
// everything due for one phone today: [id, minute of day, title, body, url]
function events(s: any, now: Date) {
  const L = local(s.tz || "Asia/Riyadh", now);
  let ramadan = false;
  try { ramadan = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", timeZone: s.tz || "Asia/Riyadh" }).format(now) === "9"; } catch (_) { /* */ }
  const T = times(L.y, L.m, L.d, s.lat, s.lng, L.off, ramadan), p = s.prefs || {}, ev: [string, number, string, string, string][] = [];
  const friday = L.wd === "Fri";
  if (p.adhan !== false) for (const k of Object.keys(NAMES)) {
    if (friday && k === "dhuhr") ev.push(["dhuhr", T.dhuhr, "صلاة الجمعة", "حان وقت صلاة الجمعة", "./#Home"]);
    else ev.push([k, T[k], "صلاة " + NAMES[k], "حان الآن وقت صلاة " + NAMES[k], "./#Home"]);
  }
  if (p.adhkar !== false) {
    ev.push(["am", T.fajr + 20, "أذكار الصباح", "لا تنسَ أذكار الصباح", "./#Main"]);
    ev.push(["pm", T.asr + 20, "أذكار المساء", "لا تنسَ أذكار المساء", "./#Main"]);
  }
  if (friday && p.kahf !== false) ev.push(["kahf", T.shuruq + 60, "سورة الكهف", "من قرأ سورة الكهف يوم الجمعة أضاء له من النور ما بين الجمعتين", "./#Quran"]);
  if (friday && p.fri !== false) ev.push(["fri", T.maghrib - 60, "ساعة الإجابة", "آخر ساعة من يوم الجمعة، فأكثر من الدعاء", "./#Dua"]);
  const day = L.y + "-" + L.m + "-" + L.d;
  // khatmah goal (Quran tab): the phone sends {name, pagesToday, perDay, pct, daysLeft, day}
  const k = s.khatmah;
  if (p.khatmah === true && k && typeof k === "object") {
    let n = Number(k.pagesToday) || 0;
    const iso = L.y + "-" + String(L.m).padStart(2, "0") + "-" + String(L.d).padStart(2, "0");
    if (typeof k.day === "string" && k.day !== iso) {
      // stale summary (app not opened today): a new day's target is perDay, while the goal lasts
      const gone = Math.round((Date.parse(iso) - Date.parse(k.day)) / 864e5);
      const left = (Number(k.daysLeft) || 0) - (gone > 0 ? gone : 0);
      n = left > 0 ? (Number(k.perDay) || Math.ceil(604 * (1 - (Number(k.pct) || 0) / 100) / left)) : 0;
    }
    const tms = Array.isArray(p.khatmahTimes) && p.khatmahTimes.length ? p.khatmahTimes : ["20:00"];
    if (n > 0) for (const t of tms.slice(0, 4)) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(t)); if (!m) continue;
      ev.push(["k" + t, +m[1] * 60 + +m[2], "ختمتك", (n === 1 ? "اقرأ صفحة" : n === 2 ? "اقرأ صفحتين" : "اقرأ " + n + (n <= 10 ? " صفحات" : " صفحة")) + " اليوم" + (k.name ? " · " + String(k.name).slice(0, 40) : ""), "./#Quran"]);
    }
  }
  return { ev, mins: L.mins, day };
}

async function send(s: any, title: string, body: string, url: string, tag: string) {
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, url, tag }), { TTL: 1800, urgency: "high" });
    return true;
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("dhikr_subs").delete().eq("endpoint", s.endpoint);
    else console.error("push failed", e?.statusCode, e?.body || e?.message);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  try {
    if (b.action === "save") {
      const s = b.sub, k = s?.keys;
      if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !k?.p256dh || !k?.auth) return json({ error: "bad subscription" }, 400);
      const lat = Number(b.lat), lng = Number(b.lng);
      const row = { endpoint: String(s.endpoint).slice(0, 1000), p256dh: String(k.p256dh).slice(0, 200), auth: String(k.auth).slice(0, 100),
        lat: isFinite(lat) && Math.abs(lat) <= 90 ? lat : 24.71, lng: isFinite(lng) && Math.abs(lng) <= 180 ? lng : 46.68,
        tz: typeof b.tz === "string" && b.tz.length < 64 ? b.tz : "Asia/Riyadh", prefs: typeof b.prefs === "object" && b.prefs ? b.prefs : {},
        khatmah: typeof b.khatmah === "object" && b.khatmah && JSON.stringify(b.khatmah).length < 500 ? b.khatmah : null, updated_at: new Date().toISOString() };
      try { new Intl.DateTimeFormat("en", { timeZone: row.tz }); } catch { row.tz = "Asia/Riyadh"; }
      const { error } = await db.from("dhikr_subs").upsert(row, { onConflict: "endpoint" });
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "remove") { await db.from("dhikr_subs").delete().eq("endpoint", String(b.endpoint || "")); return json({ ok: true }); }
    if (b.action === "test") {
      await vapid();
      const { data } = await db.from("dhikr_subs").select("*").eq("endpoint", String(b.endpoint || "")).maybeSingle();
      if (!data) return json({ error: "not found" }, 404);
      return json({ ok: await send(data, "ذِكر", "التنبيهات تعمل على هذا الجهاز", "./#Home", "test") });
    }
    if (b.action === "tick") {
      const { data: ck } = await db.from("dhikr_config").select("value").eq("key", "tick_key").maybeSingle();
      if (!ck || b.key !== ck.value) return json({ error: "forbidden" }, 403);
      await vapid();
      const { data, error } = await db.from("dhikr_subs").select("*");
      if (error) throw error;
      const now = new Date(); let sent = 0;
      for (const s of data || []) {
        const { ev, mins, day } = events(s, now);
        const done: Record<string, boolean> = s.last_day === day ? (s.sent || {}) : {};
        let changed = s.last_day !== day;
        for (const [id, at, title, body, url] of ev) {
          // due in the last 10 minutes and not sent yet today (covers a missed minute)
          if (done[id] || mins < at || mins - at > 10) continue;
          done[id] = true; changed = true;
          if (await send(s, title, body, url, id)) sent++;
        }
        if (changed) await db.from("dhikr_subs").update({ last_day: day, sent: done }).eq("endpoint", s.endpoint);
      }
      return json({ ok: true, phones: (data || []).length, sent });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e: any) {
    console.error(e);
    return json({ error: String(e?.message || e) }, 500);
  }
});
