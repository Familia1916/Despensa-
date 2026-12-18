// Datos de conexión de la app. Estos valores son públicos (no son secretos):
// la seguridad la dan las reglas de acceso de Supabase (RLS).
window.APP_CONFIG = {
  SUPABASE_URL: "https://azbnruxfsuzwpkcytqku.supabase.co",        // ej.: https://abcd1234.supabase.co
  SUPABASE_ANON_KEY: "sb_publishable_oStlsb-MzdOiTM9hitufzg_9kJ0Y0X9",       // "anon" / "publishable" key
  VAPID_PUBLIC_KEY: "BEMNWM4bQuKnvdJBt6daEBhbBDhA6bZezEY8EcwlSMbXUnT9fCfxfltirf85GTm5xP5A29pjheIb5I4UzYjsOHY"   // para las notificaciones push
};
