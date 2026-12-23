// Función "avisos": revisa vencimientos y manda notificaciones push a la familia.
// La llama un cron una vez al día (ver supabase/cron.sql). También acepta
// { "test": true } desde la app para enviar un aviso de prueba al usuario conectado.
//
// Secretos necesarios (Edge Functions → Secrets, o tabla app_secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (ej.: mailto:tu@correo.cl),
//   CRON_SECRET (texto largo cualquiera), APP_URL (dirección de la app en GitHub Pages)
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase automáticamente.

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const env = (k: string) => Deno.env.get(k) ?? "";
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
// Los secretos se leen de Edge Function Secrets o, si no están, de la tabla privada app_secrets
// (RLS activado y sin políticas: solo la clave de servicio puede leerla).
let secrets: Record<string, string> | null = null;
async function secret(k: string) {
  if (env(k)) return env(k);
  if (!secrets) {
    const { data } = await admin.from("app_secrets").select("name,value");
    secrets = Object.fromEntries((data ?? []).map((r: any) => [r.name, r.value]));
  }
  return secrets[k] ?? "";
}
let vapidReady = false;
async function initVapid() {
  if (vapidReady) return;
  webpush.setVapidDetails((await secret("VAPID_SUBJECT")) || "mailto:avisos@example.com", await secret("VAPID_PUBLIC_KEY"), await secret("VAPID_PRIVATE_KEY"));
  vapidReady = true;
}
let APP_URL = "./";
const TZ = "America/Santiago";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- fechas ----------
const todayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
const weekday = () => new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(new Date()); // Mon, Thu...
const toUTC = (s: string) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d); };
function addLife(s: string | null, n: number | null, u: string) {
  if (!s || !n || n <= 0) return null;
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (u === "d") dt.setUTCDate(dt.getUTCDate() + n); else dt.setUTCMonth(dt.getUTCMonth() + n * (u === "a" ? 12 : 1));
  return dt.getTime();
}
const fmt = (t: number) => new Date(t).toLocaleDateString("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
function phrase(n: number) {
  if (n < 0) return n === -1 ? "venció ayer" : `venció hace ${-n} días`;
  if (n === 0) return "vence hoy";
  if (n === 1) return "vence mañana";
  if (n < 60) return `faltan ${n} días`;
  return `faltan ~${Math.round(n / 30.4)} meses`;
}

// ---------- envío ----------
async function sendTo(subs: any[], payload: Record<string, unknown>) {
  await initVapid();
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint); // celular ya no suscrito
      else console.error("push error", e?.statusCode, e?.body);
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const body = await req.json().catch(() => ({}));
  APP_URL = (await secret("APP_URL")) || "./";

  // Aviso de prueba pedido desde la app por un usuario conectado
  if (body?.test) {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return json({ error: "no autorizado" }, 401);
    const { data: subs } = await admin.from("push_subs").select("*").eq("user_id", u.user.id);
    const sent = await sendTo(subs ?? [], { title: "Mi despensa", body: "Aviso de prueba: las notificaciones funcionan en este celular.", url: APP_URL, tag: "prueba" });
    return json({ sent });
  }

  // Revisión diaria: solo el cron (con la clave secreta)
  const cronSecret = await secret("CRON_SECRET");
  if (!cronSecret || req.headers.get("x-cron-secret") !== cronSecret) return json({ error: "no autorizado" }, 401);

  // El cron corre cada hora; cada hogar recibe sus avisos a la hora que eligió (hora de Chile)
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const { data: allHomes } = await admin.from("households").select("id, name, notify_hour");
  const homes = (allHomes ?? []).filter((h: any) => body?.force || (h.notify_hour ?? 19) === hour);
  if (!homes.length) return json({ sent: 0, note: "ningún hogar a esta hora", hour });

  const ids = homes.map((h: any) => h.id);
  const [{ data: sections }, { data: items }, { data: members }, { data: allSubs }] = await Promise.all([
    admin.from("sections").select("*").in("household_id", ids),
    admin.from("items").select("*").in("household_id", ids).is("deleted_at", null).gt("qty", 0),
    admin.from("members").select("user_id, household_id"),
    admin.from("push_subs").select("*"),
  ]);
  if (!allSubs?.length) return json({ sent: 0, note: "sin celulares suscritos" });

  const t0 = toUTC(todayStr());
  const wd = weekday();
  const review = wd === "Mon" || wd === "Thu" || body?.forceReview;
  const secMap = new Map((sections ?? []).map((s: any) => [s.id, s]));
  const homesPerUser = new Map<string, number>();
  for (const m of members ?? []) homesPerUser.set(m.user_id, (homesPerUser.get(m.user_id) ?? 0) + 1);
  const report: Record<string, unknown>[] = [];
  let sent = 0;
  for (const h of homes) {
    // Llega a todos los celulares de las personas de ese hogar, aunque estén viendo otro
    const users = new Set((members ?? []).filter((m: any) => m.household_id === h.id).map((m: any) => m.user_id));
    const subs = allSubs.filter((s: any) => users.has(s.user_id));
    if (!subs.length) continue;
    const multi = [...users].some((u) => (homesPerUser.get(u) ?? 0) > 1);
    const pre = multi ? h.name + ": " : "";
    const hits: string[] = [];
    let urgent = 0, soon = 0;
    for (const it of (items ?? []).filter((i: any) => i.household_id === h.id)) {
      const exp = it.exp ? toUTC(it.exp) : addLife(it.stored, it.life, it.life_unit);
      if (exp == null) continue;
      const n = Math.round((exp - t0) / 864e5);
      const sec: any = secMap.get(it.section_id);
      const alerts: number[] = (Array.isArray(it.alerts) ? it.alerts : sec?.alerts ?? [30, 7]).filter((x: number) => x >= 0);
      if (n < 0 || (alerts.length && n <= Math.min(...alerts))) urgent++;
      else if (alerts.length && n <= Math.max(...alerts)) soon++;
      if (alerts.includes(n) || n === 0) hits.push(`${it.name}${sec ? ` (${sec.name})` : ""}: ${phrase(n)}, ${fmt(exp)}`);
    }
    const url = APP_URL + "#vencer";
    if (hits.length) {
      sent += await sendTo(subs, {
        title: pre + (hits.length === 1 ? "Producto por vencer" : `${hits.length} productos por vencer`),
        body: hits.slice(0, 6).join("\n") + (hits.length > 6 ? `\n… y ${hits.length - 6} más` : ""),
        url, tag: "vencimientos-" + h.id + "-" + todayStr(),
      });
    }
    if (review) {
      const msg = urgent || soon
        ? `${urgent ? urgent + " vencidos o urgentes" : ""}${urgent && soon ? " y " : ""}${soon ? soon + " por vencer" : ""}. Échale un vistazo a la lista.`
        : "Todo en orden. Aprovecha de revisar las frutas y verduras.";
      sent += await sendTo(subs, { title: pre + "Revisión de la despensa", body: msg, url, tag: "revision-" + h.id });
    }
    report.push({ home: h.name, hits: hits.length, urgent, soon });
  }
  return json({ sent, households: report });
});
