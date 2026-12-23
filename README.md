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

## Varios hogares

- Una misma cuenta puede tener varios hogares (por ejemplo, Puente Alto y La Serena). Se cambia con el botón del nombre del hogar, arriba.
- Cada hogar tiene su inventario, su lista de compras, su código para invitar y su hora de avisos.
- Los avisos llegan de todos tus hogares, con el nombre del hogar al inicio.

## Uso diario

- **Inventario:** todo por sección y cajón. Se puede ordenar A-Z o por fecha de vencimiento, y el buscador busca en todas las secciones.
- **Por vencer:** lo que vence en los próximos 2 meses, agrupado en vencidos, esta semana, este mes y próximos 2 meses.
- **Compras:** lo que llegó a cantidad 0. "Lo compré" lo repone con fechas nuevas y "Copiar lista" la deja lista para pegar en WhatsApp.
- **Carga rápida:** botones de vencimiento ("En 1 semana", "En 1 mes"…), duraciones según el alimento para lo congelado, y "Guardar y otro" para cargar varios productos seguidos.
- **Sugerencias:** al escribir el nombre de algo que ya registraron antes, la app copia sección, cajón, unidad, duración y avisos.
- **Compras escritas a mano:** en la pestaña Compras se puede anotar lo que no está en el inventario (pan, detergente…), marcarlo y borrar lo marcado.
- **Papelera:** lo eliminado queda 30 días en Ajustes → Papelera y se puede recuperar.
- **Sin internet:** los cambios se guardan en el celular y se envían solos cuando vuelve la señal.
- **Respaldo:** Ajustes → "Descargar respaldo (Excel)" baja todo el inventario del hogar.
- **Atajos:** manteniendo apretado el ícono de la app aparecen "Agregar producto", "Por vencer" y "Compras".
- **Deshacer:** al eliminar algo o dejarlo en 0 aparece un aviso para deshacer durante 7 segundos.

## Rendimiento

- Al abrir, muestra al instante la última copia guardada en el celular y la actualiza apenas responde internet.
- Los cambios de otros celulares llegan uno por uno, sin volver a descargar todo el inventario.
- La librería de Supabase va incluida en `lib/` y queda guardada en el celular después de la primera visita.

## Avisos

- **Hora:** cada hogar elige la suya en Ajustes (por defecto 19:00).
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

## Productos por supermercado

`stores.json` (generado con `tools/make_stores.py`) guarda productos y marcas vistos en la página pública de cada supermercado. Al elegir "Voy a Jumbo" o "Voy a Líder" en Compras, esos productos salen primero al escribir y, al elegir uno, se completa la marca. Es una muestra, no el surtido completo, y se desactualiza: para actualizarla se edita el script y se vuelve a generar.

- Jumbo: unos 426 productos de lácteos, congelados, carnes, pescados, fiambres y quesos, despensa, frutas y verduras, panadería, bebidas, snacks, limpieza, higiene y mascotas.
- Líder (también para Express de Líder): pocos productos, porque su página bloquea la lectura automática. Solo se usó lo visible en resultados de búsqueda.
- Santa Isabel, Tottus, Unimarc y otros: sin datos propios todavía. Usan el catálogo general.

## Olvidé mi clave

**Código de desbloqueo (lo más fácil, no necesita correo):** el administrador le pide a Claude, o ejecuta en el SQL Editor de Supabase, `select admin_reset_code('correo@ejemplo.cl');`. Sale un código de 6 dígitos que sirve una vez, dura 30 minutos y se anula después de 5 intentos fallidos. La persona toca "Olvidé mi clave" → "Ya tengo un código", escribe el código y su clave nueva. Nadie más ve la clave: Supabase la guarda cifrada.

**Código por correo:**

En la pantalla de entrada, "Olvidé mi clave" manda un correo con un código de 6 dígitos para crear una clave nueva. También funciona si el correo trae un enlace en vez del código.

Para que llegue a cualquier correo hace falta configurar en Supabase (Authentication):
1. **SMTP propio** (Emails → SMTP Settings). El servicio de correo que trae Supabase solo envía a los miembros del equipo del proyecto y pocas veces por hora.
2. **Plantilla "Reset password"** con `{{ .Token }}` para que el correo traiga el código.
3. **URL Configuration**: Site URL y Redirect URLs = https://familia1916.github.io/Despensa-/
