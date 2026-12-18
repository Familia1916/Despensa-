# Mi despensa

App web instalable para llevar el inventario de la cocina en familia: refrigerador, congeladoras, despensa y frutero. Guarda cantidades, cajones, fechas de elaboración y vencimiento (o fecha de congelado más duración), fotos y avisos de vencimiento por sección o por producto.

- **App:** archivos estáticos (`index.html`, `app.js`, `sw.js`), publicados con GitHub Pages.
- **Datos, fotos y cuentas:** Supabase (plan gratuito).
- **Avisos push:** función `avisos` de Supabase, que un cron ejecuta todos los días a las 19:00 (hora de Chile en verano).

## Instalar en el celular

- **Android (Chrome):** abre el enlace de la app → menú ⋮ → "Instalar app" o "Agregar a pantalla principal".
- **iPhone (Safari, iOS 16.4 o más nuevo):** abre el enlace → Compartir → "Agregar a pantalla de inicio". Abre la app **desde ese ícono** para poder activar los avisos.
- Dentro de la app: ⚙ → "Activar avisos" → "Enviar aviso de prueba".

## Cuentas y hogares

- Cada persona crea su propia cuenta en la app ("¿Primera vez? Crear mi cuenta").
- El inventario pertenece a un **hogar**: al entrar por primera vez se crea uno nuevo o se une a uno existente con su código de 6 letras (está en ⚙ Ajustes).
- Cada hogar solo ve sus propios productos, fotos y avisos.

## Avisos

- **Vencimientos:** el día en que un producto llega a uno de sus días de aviso (por ejemplo, cuando le faltan 60 y 30 días) y el día en que vence.
- **Resumen:** los lunes y jueves.
- Los días de aviso se configuran por sección, y cada producto puede tener los suyos.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html`, `app.js` | La app |
| `config.js` | URL y clave pública de Supabase, clave pública VAPID |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalación, uso sin conexión y notificaciones |
| `supabase/schema.sql` | Tablas, permisos y bucket de fotos |
| `supabase/functions/avisos/index.ts` | Envío de avisos push |
| Cron `avisos-despensa` (en Supabase) | Llama a la función todos los días a las 22:00 UTC |
