// Cambia la clave con un código de desbloqueo de un solo uso (lo genera el administrador con admin_reset_code).
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Content-Type": "application/json" };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return out({ error: "method" }, 405);
  let b: { email?: string; code?: string; password?: string };
  try { b = await req.json(); } catch { return out({ error: "json" }, 400); }
  const email = String(b.email || "").trim().slice(0, 200), code = String(b.code || "").slice(0, 20), password = String(b.password || "");
  if (!email || !code) return out({ error: "faltan datos" }, 400);
  if (password.length < 6 || password.length > 72) return out({ error: "clave corta" }, 400);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: uid, error } = await sb.rpc("use_reset_code", { p_email: email, p_code: code });
  if (error) return out({ error: "servidor" }, 500);
  if (!uid) return out({ error: "codigo" }, 400);
  const u = await sb.auth.admin.updateUserById(uid as string, { password });
  if (u.error) return out({ error: "no se pudo", detail: u.error.message }, 400);
  return out({ ok: true });
});
