// Mi despensa — lógica de la app.
{
const C = window.APP_CONFIG || {};
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEF = [30, 7];
const CACHE_KEY = 'despensa-cache-v1';  // copia antigua (sin hogar); la nueva va por hogar
const cacheKey = () => 'despensa-cache-v2-' + (home?.id || '');

let sb = null, me = null, home = null, lastAct = null, lastBy = null, myName = '', offline = false, sections = [], items = [], cur = 'all', loaded = false;
let editing = null, editingSec = null, photoPath = null, photoFile = null;
let tab = 'inv', sortMode = 'name', homes = [], shopping = [];
try { sortMode = localStorage.getItem('despensa-sort') || 'name'; } catch (e) {}
const urls = {};      // ruta de foto -> URL firmada
const chain = {};     // cola de escrituras por producto

// ---------- fechas (hora local) ----------
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const parse = s => { if (!s) return null; const [y,m,d] = String(s).slice(0,10).split('-').map(Number); return y ? new Date(y, m-1, d) : null; };
const fmt = d => d.toLocaleDateString('es-CL', {day:'numeric', month:'short', year:'numeric'});
function addLife(s, n, u) { const d = parse(s); if (!d || !(n > 0)) return null; if (u === 'd') d.setDate(d.getDate()+n); else d.setMonth(d.getMonth() + n*(u === 'a' ? 12 : 1)); return d; }
const effExp = it => parse(it.exp) || addLife(it.stored, Number(it.life), it.lifeu);
const days = d => Math.round((d - today()) / 864e5);
function phrase(n) {
  if (n < 0) return n === -1 ? 'venció ayer' : 'venció hace ' + (-n) + ' días';
  if (n === 0) return 'vence hoy';
  if (n === 1) return 'vence mañana';
  if (n < 60) return 'faltan ' + n + ' días';
  if (n < 730) return 'faltan ~' + Math.round(n/30.4) + ' meses';
  return 'faltan ~' + (n/365).toFixed(1).replace('.0','').replace('.',',') + ' años';
}
const secOf = it => sections.find(s => s.id === it.section);
const alertsOf = it => Array.isArray(it.alerts) ? it.alerts : (secOf(it)?.alerts ?? DEF);
function status(it) {
  if (Number(it.qty) <= 0) return {k:'out'};
  const e = effExp(it); if (!e) return {k:'none'};
  const n = days(e), a = alertsOf(it).filter(x => x >= 0);
  let k = 'ok';
  if (n < 0) k = 'bad';
  else if (a.length) { if (n <= Math.min(...a)) k = 'bad'; else if (n <= Math.max(...a)) k = 'warn'; }
  return {k, n, e};
}
const parseAlerts = s => [...new Set(String(s||'').split(/[^0-9]+/).filter(Boolean).map(Number))].sort((a,b) => b-a);
const fmtQ = q => String(Math.round((Number(q)||0)*100)/100).replace('.', ',');
const byName = (a,b) => (a.name||'').localeCompare(b.name||'', 'es');
// Orden "por vencer": lo que vence antes arriba; sin fecha y agotados al final
const expKey = it => { const st = status(it); return st.k === 'out' ? 1e9 : st.n ?? 1e8; };
const byExp = (a,b) => expKey(a) - expKey(b) || byName(a,b);
const ymd = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const isFreezer = secId => /congel|freezer/i.test(sections.find(s => s.id === secId)?.name || '');
// fila de la app -> fila de la base (para deshacer un borrado)
const toRow = it => ({id: it.id, name: it.name, section_id: it.section || null, zone: it.zone || '', qty: Number(it.qty) || 0, unit: it.unit || 'unid.',
  made: it.made || null, exp: it.exp || null, stored: it.stored || null, life: it.life || null, life_unit: it.lifeu || 'a',
  alerts: Array.isArray(it.alerts) ? it.alerts : null, photo: it.photo || null, notes: it.notes || '', brand: it.brand || null});

// ---------- aviso flotante con acciones (deshacer, eliminar) ----------
let toastT = null, pendingExpire = [];
function toast(msg, actions = []) {
  const t = $('toast'); clearTimeout(toastT);
  pendingExpire.forEach(f => f()); pendingExpire = actions.filter(a => a.onExpire).map(a => a.onExpire);
  t.innerHTML = '<span>' + esc(msg) + '</span>' + actions.map((a, i) => `<button data-ta="${i}"${a.hi ? ' class="hi"' : ''}>${esc(a.label)}</button>`).join('');
  t.hidden = false;
  t.onclick = e => { const b = e.target.closest('button[data-ta]'); if (!b) return; const a = actions[+b.dataset.ta]; hide(); a.fn(); };
  const hide = () => { t.hidden = true; clearTimeout(toastT); pendingExpire = []; };
  toastT = setTimeout(() => { t.hidden = true; pendingExpire.forEach(f => f()); pendingExpire = []; }, 7000);
}

// filas de la base <-> objetos de la app
const fromItem = r => ({id:r.id, name:r.name, section:r.section_id, zone:r.zone||'', qty:Number(r.qty), unit:r.unit||'',
  made:r.made||'', exp:r.exp||'', stored:r.stored||'', life:r.life, lifeu:r.life_unit||'a', alerts:r.alerts, photo:r.photo, notes:r.notes||'', brand:r.brand||'', updatedAt:r.updated_at, updatedBy:r.updated_by});
const fromSec = r => ({id:r.id, name:r.name, zones:r.zones||[], alerts:r.alerts||[], order:r.sort??0});

// ---------- dibujo ----------
// Las filas que no cambiaron se reutilizan en vez de volver a armarlas
const rowCache = new WeakMap();
function rowHTML(it, showSec) {
  const key = (showSec ? 1 : 0) + '|' + it.qty + '|' + it.unit + '|' + (it.brand || '') + '|' + (it.photo ? urls[it.photo] || '' : '') + '|' + today().getTime() + '|' + (secOf(it)?.name || '') + '|' + JSON.stringify(alertsOf(it));
  const c = rowCache.get(it); if (c && c.k === key) return c.h;
  const h = buildRow(it, showSec); rowCache.set(it, {k: key, h}); return h;
}
function buildRow(it, showSec) {
  const st = status(it), sec = secOf(it);
  const src = it.photo && urls[it.photo];
  const img = src ? `<img src="${esc(src)}" alt="" loading="lazy">` : esc((it.name||'?').trim().charAt(0).toUpperCase());
  const where = showSec ? [it.zone, sec?.name].filter(Boolean).join(' · ') : '';   // primero el cajón: es lo que distingue productos repetidos   // en el inventario el cajón ya va como título
  // etiqueta corta de estado + fecha
  let pill, date = '';
  if (st.k === 'out') pill = 'Agotado';
  else if (st.k === 'none') pill = 'Sin fecha';
  else { pill = short(st.n); date = (parse(it.exp) ? '' : '≈ ') + fmt(st.e); }
  // en listas mezcladas (Por vencer, búsquedas) importa más DÓNDE está que la fecha exacta
  const meta = `<span class="meta"><span class="pill ${st.k}">${pill}</span><span>${esc(where || date)}</span></span>`;
  return `<div class="row ${st.k}" data-id="${esc(it.id)}">
    <button class="thumb" data-open aria-label="Abrir ${esc(it.name)}" tabindex="-1">${img}</button>
    <button class="info" data-open><b>${esc(it.name)}${it.brand ? ' <span class="brand">' + esc(it.brand) + '</span>' : ''}</b>${meta}</button>
    <div class="qty"><button data-d="-1" aria-label="Quitar uno">−</button><span data-qopen role="button" tabindex="0" aria-label="Cambiar cantidad"><b>${esc(fmtQ(it.qty))}</b>${esc(unitLabel(it.qty, it.unit))}</span><button data-d="1" aria-label="Agregar uno">+</button></div>
  </div>`;
}
// "3 días", "Vence hoy", "Vencido", "5 meses"
function short(n) {
  if (n < 0) return 'Vencido';
  if (n === 0) return 'Vence hoy';
  if (n === 1) return 'Mañana';
  if (n < 60) return n + ' días';
  if (n < 730) return Math.round(n / 30.4) + ' meses';
  return (n / 365).toFixed(1).replace('.0', '').replace('.', ',') + ' años';
}
const seenKey = () => 'despensa-seen-' + (home?.id || '');
function readSeen() { try { const v = JSON.parse(localStorage.getItem(seenKey())); if (v?.due && v?.shop) return v; } catch (e) {} return {due: [], shop: []}; }
let seenJSON = '';
function saveSeen(v) { const j = JSON.stringify(v); if (j === seenJSON) return; seenJSON = j; try { localStorage.setItem(seenKey(), j); } catch (e) {} }
const sortedSecs = () => [...sections].sort((a,b) => (a.order??0)-(b.order??0) || byName(a,b));

// Dibuja como máximo una vez por cuadro aunque lleguen varios cambios juntos
let rafId = 0;
function render() { if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; draw(); }); }
function draw() {
  let nb = 0, nw = 0, live = 0; const rev = [];
  for (const it of items) { const st = status(it); if (st.k !== 'out') live++; if (st.k === 'bad') { nb++; rev.push([it,st]); } else if (st.k === 'warn') { nw++; rev.push([it,st]); } }
  $('n-bad').textContent = loaded ? nb : '–'; $('n-warn').textContent = loaded ? nw : '–'; $('n-all').textContent = loaded ? live : '–';
  rev.sort((a,b) => a[1].n - b[1].n);
  if (tab === 'due') renderDue(); else if (tab === 'shop') renderShop();   // solo la pestaña que se ve
  // Números en las pestañas: solo lo NUEVO desde la última vez que abriste esa pestaña.
  // Un producto vuelve a contar si cambia de estado (por ejemplo, de "por vencer" a "vencido").
  const dueKeys = rev.map(([it, st]) => it.id + ':' + st.k);
  const shopKeys = [...items.filter(it => Number(it.qty) <= 0).map(it => it.id), ...shopping.filter(x => !x.done).map(x => x.id)];
  const seen = readSeen();
  if (loaded && tab === 'due') seen.due = dueKeys;
  if (loaded && tab === 'shop') seen.shop = shopKeys;
  if (loaded && (tab === 'due' || tab === 'shop')) saveSeen(seen);
  const newDue = dueKeys.filter(k => !seen.due.includes(k)).length, newShop = shopKeys.filter(k => !seen.shop.includes(k)).length;
  // número en el ícono de la app (Android y iPhone con la app instalada): lo mismo, solo lo nuevo
  if (loaded && 'setAppBadge' in navigator) (newDue ? navigator.setAppBadge(newDue) : navigator.clearAppBadge()).catch(() => {});
  $('dot-due').hidden = !loaded || !newDue; $('dot-due').textContent = newDue;
  $('dot-shop').hidden = true;   // Compras sin número: solo avisa "Por vencer"
  $('sort').value = sortMode;

  const secs = sortedSecs();
  const cnt = id => items.filter(it => it.section === id && ['bad','warn'].includes(status(it).k)).length;
  $('chips').innerHTML = `<button class="chip" data-sec="all" aria-pressed="${cur==='all'}">Todo</button>` +
    secs.map(s => { const c = cnt(s.id); return `<button class="chip" data-sec="${esc(s.id)}" aria-pressed="${cur===s.id}">${esc(s.name)}${c ? `<span class="dot">${c}</span>` : ''}</button>`; }).join('') +
    '<button class="chip add" data-sec="new">+ Sección</button>';
  $('edit-sec').hidden = !(cur !== 'all' && sections.some(s => s.id === cur));
  if (!loaded || tab !== 'inv') return;

  if (!sections.length && !items.length) {
    $('main').innerHTML = `<div class="card"><h2>Empecemos</h2><p>Crea tus secciones: refrigerador, congeladoras, despensa, frutero… Después puedes cambiarles el nombre, agregar cajones y ajustar los avisos.</p><div class="btns"><button class="btn" id="seed">Crear secciones sugeridas</button><button class="btn alt" data-sec="new">Crear una a mano</button></div></div>`;
    return;
  }
  const q = norm($('q').value.trim());
  // Al buscar se busca en TODAS las secciones, aunque haya una elegida
  const list = items.filter(it => (q || cur === 'all' || it.section === cur) && (!q || norm(it.name).includes(q) || norm(it.brand).includes(q) || norm(it.notes).includes(q) || norm(it.zone).includes(q)));
  const showSecs = (cur === 'all' || q) ? secs.concat(items.some(it => !secOf(it)) ? [{id:'__none', name:'Sin sección', zones:[]}] : []) : secs.filter(s => s.id === cur);
  let html = ''; const empties = [];
  for (const s of showSecs) {
    const inSec = list.filter(it => s.id === '__none' ? !secOf(it) : it.section === s.id);
    if (!inSec.length && (q || cur === 'all')) { if (!q && s.id !== '__none') empties.push(s.name); continue; }
    const al = s.alerts?.length ? 'Avisos: ' + s.alerts.join(' y ') + ' días antes' : 'Sin avisos';
    html += `<section class="sec"><div class="sechead"><h2>${esc(s.name)}</h2><small>${inSec.length} ${inSec.length === 1 ? "producto" : "productos"}${s.id !== '__none' ? ' · ' + esc(al) : ''}</small></div>`;
    if (!inSec.length) { html += '<p class="sub">Nada registrado aquí todavía.</p></section>'; continue; }
    const zones = [...(s.zones||[])];
    for (const it of inSec) if (it.zone && !zones.includes(it.zone)) zones.push(it.zone);
    const groups = zones.map(z => [z, inSec.filter(it => it.zone === z)]).concat([['', inSec.filter(it => !it.zone)]]);
    for (const [z, g] of groups) {
      if (!g.length) continue;
      if (zones.length) html += `<div class="zone"><span>${esc(z || 'Sin cajón indicado')}</span><span>${g.length}</span></div>`;
      html += '<div class="list">' + g.sort(sortMode === 'exp' ? byExp : byName).map(it => rowHTML(it, false)).join('') + '</div>';
    }
    html += '</section>';
  }
  if (empties.length) html += `<p class="empties">Sin productos: ${esc(empties.join(', '))}. Elige una sección arriba para agregarle productos.</p>`;
  $('main').innerHTML = html || '<p class="sub" style="margin-top:16px">No hay productos que coincidan.</p>';
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Vista "Por vencer": todo lo que vence en los próximos 60 días, agrupado
function renderDue() {
  if (!loaded) { $('due').innerHTML = ''; return; }
  const G = [['bad', 'Vencidos', n => n < 0], ['warn', 'Esta semana', n => n <= 7], ['', 'Este mes', n => n <= 30], ['', 'Próximos 2 meses', n => n <= 60]];
  const live = items.map(it => [it, status(it)]).filter(([, st]) => st.n != null && st.k !== 'out' && st.n <= 60).sort((a, b) => a[1].n - b[1].n);
  const used = new Set(); let html = '';
  for (const [cls, title, test] of G) {
    const g = live.filter(([it, st]) => !used.has(it.id) && test(st.n));
    if (!g.length) continue;
    g.forEach(([it]) => used.add(it.id));
    html += `<div class="grp ${cls}">${title}<small>${g.length}</small></div><div class="list">` + g.map(([it]) => rowHTML(it, true)).join('') + '</div>';
  }
  $('due').innerHTML = html || '<div class="card"><h2>Todo en orden</h2><p>Nada vencido ni por vencer en los próximos 2 meses.</p></div>';
}

// Vista "Compras": lo que está en cantidad 0
function shopItems() { return items.filter(it => Number(it.qty) <= 0).sort((a, b) => (secOf(a)?.order ?? 99) - (secOf(b)?.order ?? 99) || byName(a, b)); }
// ¿Cuánto tengo ya de esto? Busca en el inventario por nombre (sin tildes; "tomate" encuentra "Tomates")
const stem = x => norm(x).trim().replace(/(es|s)$/, '');
function sameThing(a, b) { const x = stem(a), y = stem(b); return x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x)); }
function matchStock(name) { return items.filter(it => Number(it.qty) > 0 && sameThing(name, it.name)); }
// "1 bolsa", "2 bolsas"
const ONE = {bolsas: 'bolsa', frascos: 'frasco', paquetes: 'paquete', latas: 'lata', cajas: 'caja', potes: 'pote', porciones: 'porción'};
const unitLabel = (q, u) => (Number(q) === 1 && ONE[u]) || u || '';
function stockHTML(name) {
  const m = matchStock(name);
  if (!m.length) return 'No tienes en el inventario';
  const byUnit = {};
  for (const it of m) byUnit[it.unit || 'unid.'] = (byUnit[it.unit || 'unid.'] || 0) + (Number(it.qty) || 0);
  const total = Object.entries(byUnit).map(([u, q]) => fmtQ(q) + ' ' + unitLabel(q, u)).join(' y ');
  const dated = m.map(it => status(it)).filter(st => st.n != null).sort((a, b) => a.n - b.n)[0];
  let when = '';
  if (dated) when = dated.n < 0 ? ' · <span class="bad">uno ya venció</span>'
    : ' · <span class="' + (dated.k === 'bad' ? 'bad' : dated.k === 'warn' ? 'warn' : '') + '">' + (dated.n === 0 ? 'uno vence hoy' : 'vence en ' + short(dated.n).toLowerCase()) + '</span>';
  return 'Tienes ' + esc(total) + when;
}
// Pasillos del súper: agrupa la lista en el orden en que se suele recorrer
const AISLE = {'Frutas': 'Frutas y verduras', 'Verduras': 'Frutas y verduras', 'Frutas y verduras': 'Frutas y verduras', 'Panadería': 'Panadería',
  'Carnes': 'Carnes y pescados', 'Pescados y mariscos': 'Carnes y pescados', 'Fiambres': 'Fiambres y quesos', 'Lácteos y huevos': 'Lácteos y huevos',
  'Congelados': 'Congelados', 'Arroz y legumbres': 'Despensa', 'Pastas y fideos': 'Despensa', 'Harinas y repostería': 'Despensa', 'Aceites y aderezos': 'Despensa',
  'Condimentos': 'Despensa', 'Conservas': 'Despensa', 'Desayuno': 'Despensa', 'Despensa': 'Despensa', 'Galletas y snacks': 'Galletas y snacks', 'Bebidas': 'Bebidas',
  'Limpieza': 'Limpieza y hogar', 'Higiene personal': 'Higiene y bebé', 'Bebé': 'Higiene y bebé', 'Mascotas': 'Mascotas'};
const AISLES = ['Frutas y verduras', 'Panadería', 'Carnes y pescados', 'Fiambres y quesos', 'Lácteos y huevos', 'Congelados', 'Despensa', 'Galletas y snacks', 'Bebidas', 'Limpieza y hogar', 'Higiene y bebé', 'Mascotas', 'Otros'];
const aisleOf = name => AISLE[categoryFor(name)] || 'Otros';
// Lista visible: lo anotado (de esta tienda o sin tienda) + lo que se acabó en el inventario y aún no está anotado
function shopEntries() {
  const man = shopping.filter(x => !store || !x.store || x.store === store);
  const virt = shopItems().filter(it => !shopping.some(x => sameThing(x.name, it.name)))
    .map(it => ({vid: it.id, id: 'v-' + it.id, name: it.name, brand: it.brand || null, qty: 1, done: false, out: true, created_at: ''}));
  return [...man.map(x => ({...x, out: shopItems().some(it => sameThing(it.name, x.name))})), ...virt];
}
const qtyOf = x => Math.max(1, Number(x.qty) || 1);
function shopRow(x) {
  const tags = (x.out ? '<span class="tag">se acabó</span>' : '') + (x.store && x.store !== store ? '<span class="tag">' + esc(x.store) + '</span>' : '');
  return `<label class="manual${x.done ? ' done' : ''}" data-sid="${esc(x.id)}">
    <input type="checkbox" ${x.done ? 'checked' : ''} aria-label="${esc(x.name)} en el carro">
    <span><b>${esc(x.name)}${x.brand ? ' <span class="brand">' + esc(x.brand) + '</span>' : ''}${tags}</b>${x.out ? '<span class="stock">Se terminó en el inventario</span>' : matchStock(x.name).length ? '<span class="stock">' + stockHTML(x.name) + '</span>' : ''}</span>
    <span class="sq"><button type="button" data-sq="-1" aria-label="Uno menos">−</button><b>${fmtQ(qtyOf(x))}</b><button type="button" data-sq="1" aria-label="Uno más">+</button></span>
    <button type="button" class="mini x" data-sdel aria-label="Quitar ${esc(x.name)} de la lista">✕</button></label>`;
}
function renderShop() {
  if (!loaded) { $('shop-manual').innerHTML = ''; $('shop-quick').innerHTML = ''; $('shop-prog').innerHTML = ''; $('shop-buy').hidden = true; return; }
  const all = shopEntries(), todo = all.filter(x => !x.done), cart = all.filter(x => x.done);
  const other = shopping.filter(x => store && x.store && x.store !== store && !x.done).length;
  $('shop-how').hidden = !!readFlag('despensa-how-shop');
  // 1) lo que falta: agrupado por pasillo si la lista es larga
  let h = '';
  if (todo.length) {
    if (todo.length >= 4 && catalog) {   // sin catálogo (aún cargando) no se agrupa, para no poner todo en "Otros"
      const g = {}; for (const x of todo) (g[aisleOf(x.name)] ||= []).push(x);
      h += AISLES.filter(k => g[k]).map(k => `<div class="grp">${esc(k)}<small>${g[k].length}</small></div><div class="list">${g[k].map(shopRow).join('')}</div>`).join('');
    } else h += '<div class="grp">Por comprar<small>' + todo.length + '</small></div><div class="list">' + todo.map(shopRow).join('') + '</div>';
  }
  if (cart.length) h += '<div class="grp">En el carro<small>' + cart.length + '</small></div><div class="list">' + cart.map(shopRow).join('') + '</div>';
  if (other) h += `<p class="hint" style="margin:10px 2px 0">Hay ${other} ${other === 1 ? 'producto anotado' : 'productos anotados'} para otro supermercado.</p>`;
  if (!all.length) h = '<div class="card"><h2>Tu lista está vacía</h2><p>Escribe arriba lo que falta, o toca una de las sugerencias. Lo que dejes en 0 en el inventario aparece aquí solo.</p></div>';
  $('shop-manual').innerHTML = h;
  // 2) avance en el súper
  const tot = all.length;
  $('shop-prog').innerHTML = tot && cart.length ? `<div class="prog"><span>En el carro: ${cart.length} de ${tot}${cart.length === tot ? ' · ¡listo!' : ''}</span><i><b style="width:${Math.round(cart.length / tot * 100)}%"></b></i></div>` : '';
  $('shop-buy').hidden = !cart.length;
  $('buy-open').textContent = cart.length === 1 ? 'Guardar 1 producto en el inventario' : 'Guardar ' + cart.length + ' productos en el inventario';
  // 3) sugerencias de un toque: lo que vence pronto y lo que más tienes en casa
  const listed = n => all.some(x => sameThing(x.name, n));
  const seenN = new Set(), chips = [];
  for (const [it, st] of items.map(it => [it, status(it)]).filter(([it, st]) => Number(it.qty) > 0 && st.n != null && st.n <= 14).sort((a, b) => a[1].n - b[1].n)) {
    const k = stem(it.name); if (seenN.has(k) || listed(it.name)) continue; seenN.add(k);
    chips.push(`<button type="button" data-sadd="${esc(it.name)}" data-sbrand="${esc(it.brand || '')}">+ ${esc(it.name)}<small class="pill ${st.k}">${short(st.n)}</small></button>`);
  }
  const freq = {}; for (const it of items) { const k = stem(it.name); (freq[k] ||= {n: 0, it}).n++; }
  for (const {it} of Object.values(freq).sort((a, b) => b.n - a.n)) {
    if (chips.length >= 8) break;
    const k = stem(it.name); if (seenN.has(k) || listed(it.name) || Number(it.qty) <= 0) continue; seenN.add(k);
    chips.push(`<button type="button" data-sadd="${esc(it.name)}" data-sbrand="${esc(it.brand || '')}">+ ${esc(it.name)}</button>`);
  }
  $('shop-quick').innerHTML = chips.length ? '<div class="quick"><div class="grp">Sugerencias: toca para anotar<small>vence pronto o lo de siempre</small></div><div class="sug">' + chips.join('') + '</div></div>' : '';
  $('shop-copy').hidden = !todo.length;
}
const readFlag = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

function setTab(t) {
  tab = t;
  for (const [k, id] of [['inv', 'pane-inv'], ['due', 'pane-due'], ['shop', 'pane-shop']]) $(id).hidden = k !== t;
  document.querySelectorAll('.tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  try { history.replaceState(null, '', t === 'inv' ? location.pathname + location.search : '#' + ({due: 'vencer', shop: 'compras'})[t]); } catch (e) {}
  scrollTo(0, 0); render();
  if (t === 'shop') { loadCatalog(); if (STORE_DATA[store]) loadStores(); }
}

// ---------- datos ----------
async function load() {
  await flush();
  const hid = home?.id;
  const [s, i, h, sh] = await Promise.all([
    sb.from('sections').select('*'),
    sb.from('items').select('*').is('deleted_at', null),
    sb.from('households').select('last_activity, last_by, notify_hour').eq('id', home.id).maybeSingle(),
    sb.from('shopping').select('*').order('created_at')
  ]);
  if (s.error || i.error) throw (s.error || i.error);
  if (hid !== home?.id) return;          // se cambió de hogar mientras cargaba: se descarta
  shopping = sh?.data || [];
  if (h?.data) home.notify_hour = h.data.notify_hour;
  lastAct = h?.data?.last_activity ? new Date(h.data.last_activity) : null;
  lastBy = h?.data?.last_by || null;
  offline = false;
  sections = s.data.map(fromSec); items = i.data.map(fromItem); loaded = true;
  saveCache();
  setNote();
  render(); signPhotos(); fillNames();
}
let cacheT = null;
function saveCache() { clearTimeout(cacheT); cacheT = setTimeout(() => { try { localStorage.setItem(cacheKey(), JSON.stringify({sections, items, shopping, lastAct, lastBy, at: Date.now()})); } catch (e) {} }, 500); }
function readCache() { try { return JSON.parse(localStorage.getItem(cacheKey())); } catch (e) { return null; } }
// Sugerencias de nombres ya usados al escribir un producto nuevo
// Catálogo base de productos (se descarga recién cuando se necesita, unos 4 KB)
let catalog = null, catOf = new Map(), catLoading = null;
function loadCatalog() {
  if (catalog || catLoading) return catLoading;
  catLoading = fetch('catalog.json?v=1').then(r => r.json()).then(c => {
    catalog = c;
    for (const [cname, v] of Object.entries(c.cats || {})) for (const p of v.p) catOf.set(norm(p), cname);
    fillNames(); if (tab === 'shop') render();
  }).catch(() => { catLoading = null; });
  return catLoading;
}
// Productos vistos en la página de cada supermercado (stores.json, se descarga solo al usarlo)
let stores = null, storesLoading = null;
const STORE_DATA = {'Jumbo': 'Jumbo', 'Líder': 'Líder', 'Express de Líder': 'Líder'};
function loadStores() {
  if (stores || storesLoading) return storesLoading;
  storesLoading = fetch('stores.json?v=1').then(r => r.json()).then(d => { stores = d; showStore(); fillShopNames(); if (tab === 'shop') render(); }).catch(() => { storesLoading = null; });
  return storesLoading;
}
const storeList = s => (stores && STORE_DATA[s] && stores.s[STORE_DATA[s]]) || [];
const allStoreProducts = () => stores ? Object.values(stores.s).flat() : [];
const SEP = ' · ', MES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];
function fillShopNames() {
  const own = storeList(store).map(p => p[0] + SEP + p[1]);
  const mine = items.map(it => (it.name || '').trim()).filter(Boolean);
  const rest = [...new Set([...mine, ...catalogNames()])].sort((a, b) => a.localeCompare(b, 'es'));
  $('shopnames').innerHTML = [...own, ...rest].map(n => `<option value="${esc(n)}">`).join('');
}
// "Leche Entera · Colun" → nombre y marca por separado
function splitPick(v) { const i = v.lastIndexOf(SEP); return i > 0 ? [v.slice(0, i).trim(), v.slice(i + SEP.length).trim()] : [v, '']; }
function catalogNames() { return catalog ? Object.values(catalog.cats).flatMap(v => v.p) : []; }
function categoryFor(name) {
  const n = norm(name).trim(); if (!n || !catalog) return null;
  if (catOf.has(n)) return catOf.get(n);
  // de lo más parecido a lo menos: mismo singular/plural, empieza igual, contiene ("pan" no debe caer en "mezcla para panqueques")
  const sn = stem(n);
  for (const [k, c] of catOf) if (stem(k) === sn) return c;
  for (const [k, c] of catOf) if (k.startsWith(sn + ' ') || n.startsWith(k + ' ') || stem(k.split(' ')[0]) === sn) return c;
  for (const [k, c] of catOf) if (k.startsWith(n) || n.startsWith(k)) return c;
  for (const [k, c] of catOf) if (sameThing(k, n)) return c;
  const sp = allStoreProducts().find(p => norm(p[0]) === n);
  return sp ? sp[2] : null;
}
// Sección probable según la categoría del catálogo (solo si el producto es nuevo para ti)
const SEC_HINT = {'Carnes': ['congel', 'refri'], 'Pescados y mariscos': ['congel', 'refri'], 'Congelados': ['congel'], 'Lácteos y huevos': ['refri'],
  'Fiambres': ['refri', 'conserv'], 'Frutas': ['fruta', 'verdura'], 'Frutas y verduras': ['verdura', 'fruta'], 'Verduras': ['verdura', 'fruta'], 'Bebidas': ['conserv', 'despensa'], 'Panadería': ['despensa']};
function guessSection(name) {
  const c = categoryFor(name); if (!c) return null;
  const keys = SEC_HINT[c] || ['despensa'];
  for (const k of keys) {
    // "despensa" no debe caer en "Congeladora de la despensa": primero nombres que empiezan con la palabra
    const ok = sortedSecs().filter(x => norm(x.name).includes(k) && (k === 'congel' || !norm(x.name).includes('congel')));
    const sx = ok.find(x => norm(x.name).startsWith(k)) || ok[0];
    if (sx) return sx.id;
  }
  return null;
}
// Marcas sugeridas: las de su categoría y las que ya usaste
function fillBrands(name) {
  const c = categoryFor(name);
  const used = items.filter(it => it.brand && (!name || sameThing(it.name, name))).map(it => it.brand);
  const n = norm(name || '').trim();
  const fromStore = n.length < 2 ? [] : [...storeList(store), ...allStoreProducts()].filter(p => norm(p[0]).includes(n) || sameThing(p[0], name)).map(p => p[1]);
  const list = [...new Set([...used, ...fromStore, ...(c && catalog.cats[c] ? catalog.cats[c].b : [])])];
  $('brands').innerHTML = list.map(b => `<option value="${esc(b)}">`).join('');
}
function fillNames() {
  const mine = items.map(it => (it.name || '').trim()).filter(Boolean);
  const names = [...new Set([...mine, ...catalogNames()])].sort((a, b) => a.localeCompare(b, 'es'));
  $('names').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
  fillShopNames();
}
// Cambios en vivo: se aplica solo la fila que cambió, sin volver a descargar todo
function applyChange(kind, p) {
  const hid = p.new?.household_id;
  if (hid && hid !== home?.id) return;                  // cambio de otro de tus hogares
  const list = kind === 'items' ? items : kind === 'shopping' ? shopping : sections;
  const conv = kind === 'items' ? fromItem : kind === 'shopping' ? (r => r) : fromSec;
  if (kind === 'items' && p.new?.deleted_at) p = {eventType: 'DELETE', old: {id: p.new.id}};   // fue a la papelera
  if (p.eventType === 'DELETE') {
    const id = p.old?.id; if (!id) return scheduleLoad();
    const i = list.findIndex(x => x.id === id); if (i >= 0) list.splice(i, 1);
  } else if (p.new?.id) {
    if (pending[p.new.id] > 0) return;
    const row = conv(p.new), i = list.findIndex(x => x.id === row.id);
    if (i >= 0) list[i] = row; else list.push(row);
    if (kind === 'items') { lastAct = new Date(); lastBy = p.new.updated_by || lastBy; if (row.photo && !urls[row.photo]) signPhotos(); }
  } else return scheduleLoad();
  if (kind === 'items' && p.eventType === 'DELETE') lastAct = new Date();
  setNote(); saveCache(); fillNames(); render();
}
function ago(t) {
  const m = (Date.now() - t) / 60000;
  if (m < 1) return 'recién';
  if (m < 60) return 'hace ' + Math.round(m) + ' min';
  const h = Math.round(m / 60);
  if (h < 24) return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
  const d = Math.round(m / 1440);
  if (d === 1) return 'ayer';
  if (d < 30) return 'hace ' + d + ' días';
  const mo = Math.round(d / 30.4);
  return 'hace ' + mo + (mo === 1 ? ' mes' : ' meses');
}
function setNote() {
  if (outbox.length) { $('note').textContent = 'Sin conexión · ' + outbox.length + (outbox.length === 1 ? ' cambio se guardará' : ' cambios se guardarán') + ' cuando vuelva la señal'; return; }
  if (!navigator.onLine && loaded) { $('note').textContent = 'Sin conexión · puedes seguir usando la app'; return; }
  if (!loaded || offline) return;
  const old = lastAct && (Date.now() - lastAct) > 7 * 864e5;
  $('note').textContent = (lastAct ? 'Última actualización: ' + ago(lastAct) + (lastBy ? ' por ' + lastBy : '') : 'Sin cambios todavía') + (old ? ' · conviene revisar' : '');
}
async function signPhotos() {
  const need = [...new Set(items.map(it => it.photo).filter(p => p && !urls[p]))];
  if (!need.length) return;
  const { data, error } = await sb.storage.from('fotos').createSignedUrls(need, 60*60*24*7);
  if (error || !data) return;
  for (const r of data) if (r.signedUrl && r.path) urls[r.path] = r.signedUrl;
  render();
}
let reloadT = null;
const scheduleLoad = () => { clearTimeout(reloadT); reloadT = setTimeout(() => load().catch(showLoadErr), 300); };
function showLoadErr(e) {
  if (!loaded) {
    try { const c = readCache() || JSON.parse(localStorage.getItem(CACHE_KEY)); if (c) { offline = true; sections = c.sections; items = c.items; loaded = true; render(); $('note').textContent = 'Sin conexión: mostrando lo guardado el ' + new Date(c.at).toLocaleString('es-CL') + '. Lo que cambies se guardará cuando vuelva la señal.'; return; } } catch (x) {}
  }
  $('note').textContent = 'No se pudo cargar: ' + (e?.message || e);
}
// ---------- escrituras (con cola sin conexión) ----------
// Cada cambio es una operación {t: tabla, k: insert|update|delete, id, row}. Si no hay señal,
// se guarda en el celular y se envía sola cuando vuelve la conexión, en el mismo orden.
const OUTBOX = 'despensa-outbox-v1';
let outbox = []; try { outbox = JSON.parse(localStorage.getItem(OUTBOX)) || []; } catch (e) {}
const saveOutbox = () => { try { localStorage.setItem(OUTBOX, JSON.stringify(outbox)); } catch (e) {} };
const isNetErr = e => !navigator.onLine || /fetch|network|load failed|timed? ?out/i.test(e?.message || String(e || ''));
function exec(op) {
  const q = sb.from(op.t);
  if (op.k === 'insert') return q.insert(op.row);
  if (op.k === 'update') return q.update(op.row).eq('id', op.id);
  return q.delete().eq('id', op.id);
}
function park(op) { outbox.push(op); saveOutbox(); setNote(); }
function write(op) {
  return queue(op.id, async () => {
    if (outbox.length || !navigator.onLine) return park(op);   // respeta el orden de lo pendiente
    let r; try { r = await exec(op); } catch (e) { if (isNetErr(e)) return park(op); throw e; }
    if (r?.error) { if (isNetErr(r.error)) return park(op); throw r.error; }
  });
}
let flushing = false;
async function flush() {
  if (flushing || !outbox.length || !navigator.onLine) return;
  flushing = true;
  try {
    while (outbox.length) {
      let r; try { r = await exec(outbox[0]); } catch (e) { r = {error: e}; }
      if (r?.error && isNetErr(r.error)) break;          // sigue sin señal: se intenta después
      if (r?.error) console.warn('Cambio descartado', r.error);
      outbox.shift(); saveOutbox();
    }
  } finally { flushing = false; setNote(); }
}
addEventListener('online', async () => { await flush(); scheduleLoad(); });
addEventListener('offline', () => setNote());

const pending = {};   // escrituras en curso por producto: mientras haya, se ignora el eco en vivo
function queue(id, fn) {
  pending[id] = (pending[id] || 0) + 1;
  chain[id] = (chain[id] || Promise.resolve()).then(fn).then(r => { if (r?.error) throw r.error; return r; });
  chain[id].finally(() => { pending[id]--; }).catch(() => {});
  chain[id].catch(e => { $('note').textContent = 'No se pudo guardar: ' + (e.message || e); scheduleLoad(); });
  return chain[id];
}
const stamp = () => ({updated_at: new Date().toISOString(), updated_by: myName || null});

// ---------- inicio ----------
async function start() {
  if (!C.SUPABASE_URL || C.SUPABASE_URL.startsWith('PEGAR') || !window.supabase) {
    document.body.innerHTML = '<div class="card wrap"><h2>Falta configurar</h2><p>Completa config.js con los datos de Supabase.</p></div>';
    return;
  }
  const fromLink = /type=recovery/.test(location.hash);   // abrió el enlace del correo para cambiar la clave
  sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {auth: {persistSession: true, autoRefreshToken: true}});
  const { data } = await sb.auth.getSession();
  if (fromLink && data.session) { history.replaceState(null, '', location.pathname); $('login').hidden = false; showReset('link'); }
  else if (data.session) enter(data.session.user); else { $('login').hidden = false; }
  sb.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_OUT' && !resetting) location.reload();
    if (ev === 'PASSWORD_RECOVERY' && !entered) { $('login').hidden = false; showReset('link'); }
  });
}
let entered = false;
async function enter(user) {
  if (entered) return; entered = true;
  me = user; $('login').hidden = true;
  myName = (user.email || '').split('@')[0];
  try { await loadHomes(); }
  catch (e) { try { homes = JSON.parse(localStorage.getItem('despensa-homes')) || []; } catch (x) {} }   // sin señal: últimos conocidos
  const act = homes.find(h => h.active) || homes[0];
  if (act) { home = act; openApp(); } else $('hogar').hidden = false;
}
async function loadHomes() {
  const m = await sb.from('members').select('household_id, display_name, active, joined_at, households(id, name, code, notify_hour)').eq('user_id', me.id);
  if (m.error) throw m.error;
  homes = (m.data || []).filter(r => r.households).map(r => ({...r.households, active: r.active, joined: r.joined_at}))
    .sort((a, b) => String(a.joined).localeCompare(String(b.joined)));
  const nm = (m.data || []).find(r => r.display_name)?.display_name; if (nm) myName = nm;
  try { localStorage.setItem('despensa-homes', JSON.stringify(homes)); } catch (e) {}
  return homes;
}
// Cambiar de hogar: el servidor marca cuál está activo y se carga su inventario
function resetData() { sections = []; items = []; shopping = []; loaded = false; lastAct = null; lastBy = null; cur = 'all'; $('q').value = ''; }
function useCache() {
  const c = readCache();
  if (c?.items) { sections = c.sections || []; items = c.items; shopping = c.shopping || []; lastAct = c.lastAct ? new Date(c.lastAct) : null; lastBy = c.lastBy || null; loaded = true; fillNames(); signPhotos(); $('note').textContent = 'Actualizando…'; }
}
async function enterHome(h) {
  home = homes.find(x => x.id === h.id) || h; homes.forEach(x => x.active = x.id === home.id);
  try { localStorage.setItem('despensa-homes', JSON.stringify(homes)); } catch (e) {}
  resetData(); useCache(); readStore(); showStore(); setHomeBtn(); render();
  await load().catch(showLoadErr);
}
async function switchHome(id) {
  if (id === home?.id) return $('dlg-homes').close();
  if (outbox.length) { $('nh-err').textContent = 'Hay cambios hechos sin conexión que aún no se guardan. Espera a tener señal.'; return; }
  const { error } = await sb.rpc('activate_household', {p_id: id});
  if (error) { $('nh-err').textContent = isNetErr(error) ? 'Necesitas conexión para cambiar de hogar.' : 'No se pudo: ' + error.message; return; }
  $('dlg-homes').close(); await enterHome({id}); toast('Ahora estás en ' + home.name);
}
const setHomeBtn = () => { $('home-btn').innerHTML = esc(home?.name || 'Mi despensa') + `<small>${homes.length > 1 ? 'cambiar ▾' : '▾'}</small>`; };
async function pickHome(fn, arg, btn) {
  $('h-err').textContent = ''; btn.disabled = true;
  const { data, error } = await sb.rpc(fn, arg);
  btn.disabled = false;
  if (error) { $('h-err').textContent = /no encontrado/i.test(error.message) ? 'No existe una casa con ese código.' : 'No se pudo: ' + error.message; return; }
  home = Array.isArray(data) ? data[0] : data;
  await loadHomes().catch(() => { homes = [home]; });
  $('hogar').hidden = true; openApp();
}
$('h-create').addEventListener('click', e => pickHome('create_household', {p_name: $('h-name').value}, e.currentTarget));
$('h-join').addEventListener('click', e => { const c = $('h-code').value.trim(); if (c.length < 6) { $('h-err').textContent = 'El código tiene 6 caracteres.'; return; } pickHome('join_household', {p_code: c}, e.currentTarget); });
$('h-logout').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });
let opened = false;
function openApp() {
  if (opened) return; opened = true;
  $('app').hidden = false;
  setTab(location.hash === '#vencer' ? 'due' : location.hash === '#compras' ? 'shop' : 'inv');
  // Arranque instantáneo: muestra lo último guardado en el celular mientras llega lo nuevo
  setHomeBtn(); useCache(); readStore(); showStore();
  render();
  load().catch(showLoadErr).then(() => { if (location.hash === '#agregar' && sections.length) { history.replaceState(null, '', location.pathname); openItem(null); } });
  sb.channel('despensa')
    .on('postgres_changes', {event:'*', schema:'public', table:'items'}, p => applyChange('items', p))
    .on('postgres_changes', {event:'*', schema:'public', table:'sections'}, p => applyChange('sections', p))
    .on('postgres_changes', {event:'*', schema:'public', table:'shopping'}, p => applyChange('shopping', p))
    .subscribe(st => { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') scheduleLoad(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleLoad(); });
  setInterval(render, 60*60*1000); // los "faltan N días" cambian a medianoche
  setInterval(setNote, 60*1000);
}
let signup = false;
$('l-mode').addEventListener('click', () => {
  signup = !signup; $('l-err').textContent = '';
  $('l-pass2-l').hidden = !signup;
  $('l-pass').autocomplete = signup ? 'new-password' : 'current-password';
  $('l-btn').textContent = signup ? 'Crear cuenta' : 'Entrar';
  $('l-mode').textContent = signup ? 'Ya tengo cuenta: entrar' : '¿Primera vez? Crear mi cuenta';
});
$('f-login').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('l-email').value.trim(), password = $('l-pass').value;
  $('l-err').textContent = '';
  if (!email || !password) { $('l-err').textContent = 'Escribe el correo y la clave.'; return; }
  if (signup) {
    if (password.length < 6) { $('l-err').textContent = 'La clave debe tener al menos 6 caracteres.'; return; }
    if (password !== $('l-pass2').value) { $('l-err').textContent = 'Las claves no coinciden.'; return; }
  }
  $('l-btn').disabled = true;
  if (signup) {
    const r = await sb.auth.signUp({email, password});
    if (r.error) { $('l-btn').disabled = false; $('l-err').textContent = /already|registered/i.test(r.error.message) ? 'Ese correo ya tiene cuenta: usa "Entrar".' : 'No se pudo crear: ' + r.error.message; return; }
  }
  const { data, error } = await sb.auth.signInWithPassword({email, password});
  $('l-btn').disabled = false;
  if (error) { $('l-err').textContent = 'No se pudo entrar: revisa el correo y la clave.'; return; }
  enter(data.user);
});

// ---------- olvidé mi clave: código al correo ----------
let resetting = false;
function showReset(mode) {
  resetting = true; $('f-login').hidden = true; $('f-reset').hidden = false; $('r-err').textContent = '';
  const link = mode === 'link';
  $('r-email-l').hidden = $('r-send').hidden = link; $('r-code-l').hidden = link;
  $('r-have').hidden = link || mode !== 'email';
  $('r-step2').hidden = mode === 'email';
  $('r-send').textContent = mode === 'mail' ? 'Mandar otro código al correo' : 'Mandarme un código al correo';
  if (mode !== 'email') $('r-step2').after($('r-send')); else $('r-have').after($('r-send'));
  $('r-hint').textContent = link ? 'Escribe tu clave nueva.'
    : mode === 'mail' ? 'Te mandamos un correo. Escribe aquí el código que trae (revisa también Spam). Si en vez de código trae un enlace, ábrelo en este celular.'
    : mode === 'code' ? 'Escribe el código de desbloqueo que te dieron y tu clave nueva. Sirve una sola vez y dura 30 minutos.'
    : 'Escribe tu correo. Si quien administra la app te dio un código de desbloqueo, toca "Ya tengo un código". Si no, te podemos mandar uno al correo.';
}
$('l-forgot').addEventListener('click', () => { $('r-email').value = $('l-email').value.trim(); showReset('email'); $('r-email').focus(); });
$('r-back').addEventListener('click', async () => {
  if (!$('r-email-l').hidden || !(await sb.auth.getSession()).data.session) { resetting = false; $('f-reset').hidden = true; $('f-login').hidden = false; return; }
  await sb.auth.signOut(); location.reload();
});
$('r-send').addEventListener('click', async () => {
  const email = $('r-email').value.trim(); $('r-err').textContent = '';
  if (!/^\S+@\S+\.\S+$/.test(email)) { $('r-err').textContent = 'Escribe tu correo.'; return; }
  $('r-send').disabled = true;
  const { error } = await sb.auth.resetPasswordForEmail(email, {redirectTo: location.origin + location.pathname});
  $('r-send').disabled = false;
  if (error) {
    const m = (error.code || '') + ' ' + error.message;
    $('r-err').textContent = /rate|429|seconds/i.test(m) ? 'Ya se mandaron varios correos. Espera unos minutos y vuelve a intentar.'
      : /not.?authorized/i.test(m) ? 'Por ahora el sistema no puede mandar correos a esa dirección. Pídele ayuda a quien administra la app.'
      : 'No se pudo mandar el correo: ' + error.message;
    return;
  }
  showReset('mail'); $('r-code').focus();
});
$('r-have').addEventListener('click', () => {
  if (!/^\S+@\S+\.\S+$/.test($('r-email').value.trim())) { $('r-err').textContent = 'Escribe tu correo.'; return; }
  showReset('code'); $('r-code').focus();
});
$('r-save').addEventListener('click', async () => {
  const email = $('r-email').value.trim(), code = $('r-code').value.replace(/\s/g, ''), pass = $('r-pass').value, viaCode = !$('r-code-l').hidden;
  $('r-err').textContent = '';
  if (viaCode && code.length < 6) { $('r-err').textContent = 'Escribe el código que llegó al correo.'; return; }
  if (pass.length < 6) { $('r-err').textContent = 'La clave debe tener al menos 6 caracteres.'; return; }
  if (pass !== $('r-pass2').value) { $('r-err').textContent = 'Las claves no coinciden.'; return; }
  $('r-save').disabled = true;
  if (viaCode) {
    // Primero como código de desbloqueo de la familia; si no, como código que llegó al correo
    let ok = false;
    try {
      const r = await fetch(C.SUPABASE_URL + '/functions/v1/clave', {method: 'POST', headers: {'Content-Type': 'application/json', apikey: C.SUPABASE_ANON_KEY},
        body: JSON.stringify({email, code, password: pass})});
      ok = r.ok;
    } catch (e) {}
    if (ok) {
      const s = await sb.auth.signInWithPassword({email, password: pass});
      $('r-save').disabled = false;
      if (s.error) { $('r-err').textContent = 'La clave se cambió, pero no se pudo entrar. Vuelve atrás y entra con la clave nueva.'; return; }
      resetting = false; toast('Clave cambiada'); enter(s.data.user); return;
    }
    const v = await sb.auth.verifyOtp({email, token: code, type: 'recovery'});
    if (v.error) { $('r-save').disabled = false; $('r-err').textContent = 'El código no sirve o ya venció. Pide uno nuevo.'; return; }
  }
  const { data, error } = await sb.auth.updateUser({password: pass});
  $('r-save').disabled = false;
  if (error) { $('r-err').textContent = /different|same/i.test(error.message) ? 'La clave nueva tiene que ser distinta a la anterior.' : 'No se pudo cambiar la clave: ' + error.message; return; }
  resetting = false; toast('Clave cambiada'); enter(data.user);
});

// ---------- clics ----------
document.addEventListener('click', async e => {
  const qo = e.target.closest('[data-qopen]');
  if (qo) { const it = items.find(x => x.id === qo.closest('.row')?.dataset.id); if (it) { openItem(it); setTimeout(() => { $('f-qty').focus(); $('f-qty').select(); }, 50); } return; }
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.tab) { setTab(t.dataset.tab); return; }
  if (t.dataset.sec) { const v = t.dataset.sec; if (v === 'new') return openSec(null); cur = v; $('q').value = ''; render(); return; }
  const srow = t.closest('.shop');
  if (srow) {
    const it = items.find(x => x.id === srow.dataset.id); if (!it) return;
    if ('bought' in t.dataset) return openItem(it, {restock: true});
    if ('remove' in t.dataset) return removeItem(it);
  }
  if (t.id === 'seed') { t.disabled = true; await seed(); return; }
  const row = t.closest('.row');
  if (row) {
    const it = items.find(x => x.id === row.dataset.id); if (!it) return;
    if ('open' in t.dataset) return openItem(it);
    if (t.dataset.d) {
      const before = Number(it.qty) || 0, q = Math.max(0, before + Number(t.dataset.d));
      if (q === before) return;
      it.qty = q; render();
      write({t: 'items', k: 'update', id: it.id, row: {qty: q, ...stamp()}});
      if (q === 0) toast(it.name + ' se acabó y pasó a Compras', [
        {label: 'Deshacer', fn: () => { it.qty = before; render(); write({t: 'items', k: 'update', id: it.id, row: {qty: before, ...stamp()}}); }},
        {label: 'Eliminar', hi: true, fn: () => removeItem(it)}
      ]);
    }
  }
});
$('q').addEventListener('input', render);
$('sort').addEventListener('change', () => { sortMode = $('sort').value; try { localStorage.setItem('despensa-sort', sortMode); } catch (e) {} render(); });
$('shop-copy').addEventListener('click', async () => {
  const todo = shopEntries().filter(x => !x.done), g = {};
  for (const x of todo) (g[aisleOf(x.name)] ||= []).push(x);
  const line = x => '- ' + (qtyOf(x) > 1 ? fmtQ(qtyOf(x)) + ' × ' : '') + x.name + (x.brand ? ' (' + x.brand + ')' : '');
  const txt = 'Lista de compras' + (store ? ' · ' + store : '') + ' · ' + (home?.name || 'Mi despensa') + '\n'
    + AISLES.filter(k => g[k]).map(k => (todo.length >= 4 ? '\n' + k + ':\n' : '') + g[k].map(line).join('\n')).join('\n');
  if (navigator.share) { try { await navigator.share({text: txt}); return; } catch (x) { if (x.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(txt); toast('Lista copiada: pégala en WhatsApp'); } catch (x) { toast('No se pudo copiar en este navegador'); }
});
// Eliminar = mandar a la papelera (30 días). Deshacer al tiro o recuperar desde Ajustes → Papelera
function removeItem(it) {
  items = items.filter(x => x.id !== it.id); render(); saveCache();
  write({t: 'items', k: 'update', id: it.id, row: {deleted_at: new Date().toISOString(), ...stamp()}});
  toast(it.name + ' fue a la papelera', [{label: 'Deshacer', hi: true, fn: () => restoreItem(it)}]);
}
function restoreItem(it) {
  if (!items.some(x => x.id === it.id)) items.push(it);
  render(); saveCache();
  write({t: 'items', k: 'update', id: it.id, row: {deleted_at: null, ...stamp()}});
}
$('fab').addEventListener('click', () => { if (!sections.length) return openSec(null); openItem(null); });
$('edit-sec').addEventListener('click', () => openSec(sections.find(s => s.id === cur)));

async function seed() {
  const S = [['Refrigerador',['Puerta','Repisa de arriba','Repisa del medio','Cajón de verduras'],[5,2]],
             ['Congeladora del refrigerador',['Cajón 1','Cajón 2'],[60,30]],
             ['Congeladora de la despensa',['Arriba','Abajo'],[60,30]],
             ['Despensa',['Frascos','Legumbres','Conservas','Otros'],[60,30]],
             ['Frutas y verduras',['Frutero','Canasto'],[3]]];
  const { error } = await sb.from('sections').insert(S.map((s,i) => ({name:s[0], zones:s[1], alerts:s[2], sort:i})));
  if (error) $('note').textContent = 'No se pudo crear: ' + error.message;
  scheduleLoad();
}

// ---------- diálogo de producto ----------
function fillZones(secId, val) {
  const s = sections.find(x => x.id === secId); const z = [...(s?.zones||[])];
  if (val && !z.includes(val)) z.push(val);
  $('f-zone').innerHTML = '<option value="">Sin indicar</option>' + z.map(x => `<option>${esc(x)}</option>`).join('');
  $('f-zone').value = val || '';
}
function secAlertText() { const s = sections.find(x => x.id === $('f-sec').value); const a = s?.alerts || DEF; $('f-al-sec-t').textContent = 'Usar los de la sección (' + (a.length ? a.join(' y ') + ' días antes' : 'sin avisos') + ')'; }
// Modo de fecha: "Tiene fecha" (vencimiento impreso) o "Lo congelé o envasé" (fecha de guardado + duración)
let dateMode = 'exp';
function setMode(m, fill) {
  dateMode = m;
  $('m-exp').setAttribute('aria-pressed', m === 'exp'); $('m-life').setAttribute('aria-pressed', m === 'life');
  $('box-exp').hidden = m !== 'exp'; $('box-life').hidden = m !== 'life';
  if (m === 'life' && fill && !$('f-stored').value) $('f-stored').value = ymd(today());
  calc();
}
$('m-exp').addEventListener('click', () => setMode('exp'));
$('m-life').addEventListener('click', () => setMode('life', true));
function calc() {
  const real = dateMode === 'exp' ? parse($('f-exp').value) : null;
  const e = real || addLife($('f-stored').value, Number($('f-life').value), $('f-lifeu').value);
  $('f-calc').textContent = e ? (real ? 'Vencimiento: ' : 'Vencimiento estimado: ') + fmt(e) + ' · ' + phrase(days(e)) : '';
}
let restock = false;
function openItem(it, opts = {}) {
  editing = it; restock = !!opts.restock; photoFile = null; photoPath = it?.photo || null;
  if (!opts.name) shopFrom = null;
  $('fi-title').textContent = restock ? 'Lo compré: ' + it.name : opts.name ? 'Guardar compra: ' + opts.name : it ? 'Editar producto' : 'Agregar producto';
  const secs = sortedSecs();
  $('f-sec').innerHTML = secs.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('f-sec').value = it?.section && secOf(it) ? it.section : (cur !== 'all' && secs.some(s => s.id === cur) ? cur : secs[0]?.id);
  fillZones($('f-sec').value, it?.zone || '');
  $('f-brand').value = it?.brand || opts.brand || '';
  $('f-name').value = it?.name || ''; $('f-qty').value = it && !restock ? Number(it.qty) : 1; $('f-unit').value = it?.unit || 'unid.';
  const fresh = !it || restock;   // producto nuevo o recién comprado: fechas en blanco
  $('f-made').value = fresh ? '' : it.made || ''; $('f-exp').value = fresh ? '' : it.exp || '';
  $('f-stored').value = fresh ? (isFreezer($('f-sec').value) ? ymd(today()) : '') : it.stored || '';
  $('f-life').value = it?.life || ''; $('f-lifeu').value = it?.lifeu || 'a';
  const own = Array.isArray(it?.alerts);
  $('f-al-own').checked = own; $('f-al-sec').checked = !own; $('f-alerts').value = own ? it.alerts.join(', ') : ''; $('f-alerts-l').hidden = !own;
  $('f-notes').value = it?.notes || ''; $('f-photo').value = ''; $('f-err').textContent = '';
  showPrev(photoPath ? urls[photoPath] : null);
  $('f-meta').textContent = it?.updatedAt ? 'Último cambio ' + ago(new Date(it.updatedAt)) + (it.updatedBy && !it.updatedBy.includes('@') ? ' por ' + it.updatedBy : '') : '';
  $('f-del').hidden = !it || restock; $('f-del').textContent = 'Eliminar'; delete $('f-del').dataset.sure;
  $('f-more').hidden = !!it;
  if (restock) $('f-meta').textContent = 'Pon la cantidad y las fechas de lo que compraste.';
  // modo según lo que ya tiene el producto, o congelado si es una congeladora
  setMode(!fresh ? (it.exp ? 'exp' : (it.stored || it.life) ? 'life' : (isFreezer($('f-sec').value) ? 'life' : 'exp')) : isFreezer($('f-sec').value) ? 'life' : 'exp');
  if (dateMode === 'life' && fresh && !$('f-stored').value) $('f-stored').value = ymd(today());
  const stNow = it && !restock ? status(it).k : '';
  $('f-check').hidden = !(stNow === 'bad' || stNow === 'warn');
  $('f-more-box').open = !!(it && !restock && (it.made || it.notes || it.photo || Array.isArray(it.alerts)));
  if (opts.name) {
    $('f-name').value = opts.name;
    $('f-name').dispatchEvent(new Event('input'));
    loadCatalog()?.then(() => { if ($('dlg-item').open && !editing && $('f-name').value === opts.name && !matchStock(opts.name).length) $('f-name').dispatchEvent(new Event('input')); });       // copia sección, cajón y duración si ya lo has tenido
    $('f-more').hidden = true;
    if (!$('f-meta').textContent.startsWith('Datos copiados')) $('f-meta').textContent = 'Elige dónde lo vas a guardar y su fecha.';
  }
  secAlertText(); calc(); $('dlg-item').showModal();
}
function showPrev(src) { $('f-prev').hidden = !src; if (src) $('f-prev').src = src; $('f-rmphoto').hidden = !src && !photoPath; }
$('f-sec').addEventListener('change', () => {
  fillZones($('f-sec').value, ''); secAlertText();
  if ((!editing || restock) && !$('f-exp').value && !$('f-life').value) setMode(isFreezer($('f-sec').value) ? 'life' : 'exp', true);
});
// Botones rápidos de fechas
$('q-exp').addEventListener('click', e => {
  const b = e.target.closest('button[data-exp]'); if (!b) return;
  const d = today(); d.setDate(d.getDate() + Number(b.dataset.exp)); $('f-exp').value = ymd(d); calc();
});
$('q-life').addEventListener('click', e => {
  const b = e.target.closest('button[data-life]'); if (!b) return;
  $('f-life').value = b.dataset.life; $('f-lifeu').value = b.dataset.u;
  setMode('life', true);
});
// "Sigue bueno": nueva fecha desde hoy, para productos frescos revisados a ojo
$('f-check').addEventListener('click', e => {
  const b = e.target.closest('button[data-ok]'); if (!b) return;
  setMode('exp'); const d = today(); d.setDate(d.getDate() + Number(b.dataset.ok)); $('f-exp').value = ymd(d); calc();
  $('f-check').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
});
$('f-today').addEventListener('click', () => { $('f-stored').value = ymd(today()); calc(); });
// Al elegir un nombre ya conocido, copia sección, cajón, unidad, duración y avisos del último igual
$('f-name').addEventListener('focus', loadCatalog);
$('f-brand').addEventListener('focus', () => fillBrands($('f-name').value));
$('shop-brand').addEventListener('focus', () => fillBrands($('shop-new').value));
$('f-name').addEventListener('input', () => {
  fillBrands($('f-name').value);
  if (editing) return;
  const n = norm($('f-name').value.trim()); if (!n) return;
  let prev = items.filter(it => norm(it.name) === n).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
  if (!prev && shopFrom) prev = matchStock($('f-name').value)[0];   // desde la lista: "tomate" sirve para "Tomates"
  if (!prev) {
    const g = guessSection($('f-name').value);
    if (g && g !== $('f-sec').value) { $('f-sec').value = g; fillZones(g, ''); secAlertText(); if (!$('f-exp').value && !$('f-life').value) setMode(isFreezer(g) ? 'life' : 'exp', true); }
    return;
  }
  if (prev.section && sections.some(x => x.id === prev.section)) { $('f-sec').value = prev.section; fillZones(prev.section, prev.zone); secAlertText(); }
  $('f-unit').value = prev.unit || 'unid.';
  if (!$('f-brand').value && prev.brand) $('f-brand').value = prev.brand;
  if (prev.life) { $('f-life').value = prev.life; $('f-lifeu').value = prev.lifeu || 'a'; setMode('life', true); }
  const own = Array.isArray(prev.alerts); $('f-al-own').checked = own; $('f-al-sec').checked = !own; $('f-alerts').value = own ? prev.alerts.join(', ') : ''; $('f-alerts-l').hidden = !own;
  $('f-meta').textContent = 'Datos copiados de la última vez que registraste "' + prev.name + '". Revisa las fechas.';
  calc();
});
for (const i of ['f-exp','f-stored','f-life','f-lifeu']) $(i).addEventListener('input', calc);
for (const i of ['f-al-sec','f-al-own']) $(i).addEventListener('change', () => { $('f-alerts-l').hidden = !$('f-al-own').checked; });
$('f-photo').addEventListener('change', () => { const f = $('f-photo').files[0]; if (!f) return; photoFile = f; showPrev(URL.createObjectURL(f)); });
$('f-rmphoto').addEventListener('click', () => { photoFile = null; photoPath = null; $('f-photo').value = ''; showPrev(null); });
$('f-cancel').addEventListener('click', () => $('dlg-item').close());
$('f-del').addEventListener('click', () => {
  const b = $('f-del'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '¿Seguro? Toca otra vez'; return; }
  const it = editing; $('dlg-item').close();
  removeItem(it);
});
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width*k); c.height = Math.round(bmp.height*k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), 'image/jpeg', .8));
  } catch (e) { return file; }
}
const newId = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c === 'x' ? r : (r&3|8)).toString(16); });
$('f-more').addEventListener('click', () => saveItem(true));
$('f-item').addEventListener('submit', e => { e.preventDefault(); saveItem(false); });
async function saveItem(more) {
  const name = $('f-name').value.trim();
  if (!name) { $('f-err').textContent = 'Escribe el nombre del producto.'; $('f-name').focus(); return; }
  if (!$('f-sec').value) { $('f-err').textContent = 'Primero crea una sección.'; return; }
  const save = $('f-save'); save.disabled = true; save.textContent = 'Guardando…';
  try {
    const old = editing?.photo || null;
    if (photoFile && !navigator.onLine) throw new Error('para subir la foto necesitas conexión. Quítala o espera a tener señal');
    if (photoFile) {
      const blob = await shrink(photoFile), path = home.id + '/' + newId() + '.jpg';
      const up = await sb.storage.from('fotos').upload(path, blob, {contentType: 'image/jpeg'});
      if (up.error) throw up.error;
      photoPath = path; urls[path] = URL.createObjectURL(blob);
    }
    const life = Number($('f-life').value);
    const row = {name, brand: $('f-brand').value.trim().slice(0, 40) || null, section_id: $('f-sec').value, zone: $('f-zone').value, qty: Math.max(0, Number($('f-qty').value) || 0), unit: $('f-unit').value,
      made: $('f-made').value || null, exp: dateMode === 'exp' ? ($('f-exp').value || null) : null, stored: $('f-stored').value || null,
      life: life > 0 ? Math.round(life) : null, life_unit: $('f-lifeu').value,
      alerts: $('f-al-own').checked ? parseAlerts($('f-alerts').value) : null, photo: photoPath || null, notes: $('f-notes').value.trim(), ...stamp()};
    const id = editing?.id || newId();
    await write(editing ? {t: 'items', k: 'update', id, row} : {t: 'items', k: 'insert', id, row: {id, ...row}});
    if (old && old !== photoPath) sb.storage.from('fotos').remove([old]);
    // se refleja al tiro en pantalla, haya o no señal
    const local = fromItem({...row, id, updated_at: row.updated_at}); local.photo = row.photo;
    const ix = items.findIndex(x => x.id === id); if (ix >= 0) items[ix] = local; else items.push(local);
    lastAct = new Date(); lastBy = myName;
    if (shopFrom && !editing) {          // venía de la lista de compras: se saca de la lista
      const sid = shopFrom.id; shopping = shopping.filter(r => r.id !== sid); shopFrom = null;
      write({t: 'shopping', k: 'delete', id: sid}); toast(name + ' guardado en el inventario');
    }
    saveCache(); fillNames(); setNote(); render();
    if (more) {
      // Deja sección, cajón, unidad y fechas para cargar rápido el siguiente
      toast(name + ' guardado');
      editing = null; photoFile = null; photoPath = null;
      $('f-name').value = ''; $('f-brand').value = ''; $('f-qty').value = 1; $('f-notes').value = ''; $('f-photo').value = ''; showPrev(null);
      $('f-err').textContent = ''; $('f-meta').textContent = 'Guardado. Sigue con el siguiente producto.';
      $('f-name').focus();
    } else $('dlg-item').close();
  } catch (err) { $('f-err').textContent = 'No se pudo guardar: ' + (err.message || err); }
  finally { save.disabled = false; save.textContent = 'Guardar'; }
}

// ---------- diálogo de sección ----------
function openSec(s) {
  editingSec = s; $('fs-title').textContent = s ? 'Editar sección' : 'Nueva sección';
  $('s-name').value = s?.name || ''; $('s-zones').value = (s?.zones || []).join('\n'); $('s-alerts').value = (s ? s.alerts || [] : DEF).join(', ');
  $('s-err').textContent = ''; $('s-del').hidden = !s; $('s-del').textContent = 'Eliminar sección'; delete $('s-del').dataset.sure;
  $('dlg-sec').showModal();
}
$('s-cancel').addEventListener('click', () => $('dlg-sec').close());
$('s-del').addEventListener('click', () => {
  const s = editingSec, n = items.filter(it => it.section === s.id).length;
  if (n) { $('s-err').textContent = 'Esta sección tiene ' + n + ' productos. Muévelos o elimínalos antes.'; return; }
  const b = $('s-del'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '¿Seguro? Toca otra vez'; return; }
  $('dlg-sec').close(); cur = 'all';
  sections = sections.filter(x => x.id !== s.id); render();
  write({t: 'sections', k: 'delete', id: s.id});
});
$('f-secf').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('s-name').value.trim(); if (!name) { $('s-err').textContent = 'Ponle un nombre.'; return; }
  const zones = [...new Set($('s-zones').value.split('\n').map(x => x.trim()).filter(Boolean))];
  const old = editingSec, id = old?.id || newId();
  const row = {name, zones, alerts: parseAlerts($('s-alerts').value), sort: old?.order ?? sections.length};
  try {
    await write(old ? {t: 'sections', k: 'update', id, row} : {t: 'sections', k: 'insert', id, row: {id, ...row}});
    const local = fromSec({id, ...row}), ix = sections.findIndex(x => x.id === id);
    if (ix >= 0) sections[ix] = local; else sections.push(local);
    $('dlg-sec').close(); cur = id; saveCache(); render();
  } catch (err) { $('s-err').textContent = 'No se pudo guardar: ' + (err.message || err); }
});

// ---------- ajustes y avisos push ----------
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g,'+').replace(/_/g,'/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
async function currentSub() { if (!pushOK) return null; const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; }
async function refreshPush() {
  $('set-err').textContent = '';
  $('ios-tip').hidden = !(isIOS && !standalone);
  if (!pushOK) { $('push-on').hidden = true; $('push-test').hidden = true; $('push-off').hidden = true; $('push-state').textContent = isIOS && !standalone ? '' : 'Este navegador no permite avisos.'; return; }
  const sub = await currentSub();
  $('push-on').hidden = !!sub; $('push-test').hidden = !sub; $('push-off').hidden = !sub;
  $('push-state').textContent = sub ? 'Avisos activados en este celular.' : (Notification.permission === 'denied' ? 'Los avisos están bloqueados para esta app en los ajustes del celular.' : '');
}
// Ajustes: primero un menú; cada opción abre su panel (sin abrir el teclado de entrada)
function setPanel(id) {
  $('set-menu').hidden = !!id; $('set-back').hidden = !id; $('logout').hidden = !!id; $('set-err').textContent = '';
  document.querySelectorAll('#f-set .panel').forEach(x => x.hidden = x.id !== id);
  $('set-title').textContent = id ? $(id).dataset.title : 'Ajustes';
  $('set-user').hidden = !!id;
}
function setSummary() {
  $('m-name').textContent = myName || 'Sin nombre';
  $('m-share').textContent = 'Código de ' + (home?.name || 'esta casa') + ': ' + (home?.code || '');
  const h = home?.notify_hour ?? 19;
  $('m-push').textContent = 'A las ' + String(h).padStart(2, '0') + ':00' + ($('push-off').hidden ? ' · desactivados en este celular' : ' · activados en este celular');
}
$('open-set').addEventListener('click', () => {
  $('set-user').textContent = 'Conectado como ' + (me?.email || ''); $('set-name').value = myName;
  $('set-home').innerHTML = '<b>' + esc(home?.name) + '</b> · Código: <b>' + esc(home?.code) + '</b>'; $('set-hour').value = home?.notify_hour ?? 19;
  setPanel(null); setSummary(); refreshPush().then(setSummary).catch(() => {}); $('dlg-set').showModal();
});
$('set-menu').addEventListener('click', e => { const b = e.target.closest('[data-panel]'); if (b) { setPanel(b.dataset.panel); $('set-title').focus(); } });
$('set-back').addEventListener('click', () => { setPanel(null); setSummary(); });
$('set-close').addEventListener('click', () => $('dlg-set').close());
$('set-name-save').addEventListener('click', async () => {
  const n = $('set-name').value.trim().slice(0, 40); if (!n) { $('set-err').textContent = 'Escribe un nombre.'; return; }
  const { error } = await sb.from('members').update({display_name: n}).eq('user_id', me.id);
  if (error) { $('set-err').textContent = 'No se pudo guardar el nombre: ' + error.message; return; }
  myName = n; toast('Nombre guardado'); setPanel(null); setSummary();
});
// El botón "atrás" del celular cierra la ventana abierta en vez de salir de la app; tocar fuera cierra los menús
(() => {
  let pending = null;
  const sm = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    sm.call(this);
    if (pending) { clearTimeout(pending); pending = null; } else { try { history.pushState({dlg: 1}, ''); } catch (e) {} }
    this._pushed = true;
  };
  const done = d => {
    if (!d._pushed) return; d._pushed = false;
    if (d._popping) return;
    pending = setTimeout(() => { pending = null; if (history.state?.dlg) history.back(); }, 60);
  };
  const cl = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function (v) { if (this.open) done(this); return cl.call(this, v); };   // al tiro, por si se abre otra ventana enseguida
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => done(d)));        // Esc u otros cierres
  addEventListener('popstate', () => {
    const d = [...document.querySelectorAll('dialog[open]')].pop(); if (!d) return;
    if (d.id === 'dlg-set' && $('set-menu').hidden) { setPanel(null); setSummary(); try { history.pushState({dlg: 1}, ''); } catch (e) {} return; }   // de un panel vuelve al menú
    d._popping = true; d.close(); d._popping = false;
  });
  for (const id of ['dlg-set', 'dlg-homes', 'dlg-trash', 'dlg-buy'])
    $(id).addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
})();
$('copy-code').addEventListener('click', async () => {
  const text = `Únete a "${home.name}" en Mi despensa: entra a ${location.origin + location.pathname}, crea tu cuenta y en Ajustes → Mis casas → Unirme escribe el código ${home.code}`;
  if (navigator.share) { try { await navigator.share({text}); return; } catch (x) { if (x.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Invitación copiada: pégala en WhatsApp'); } catch (x) { toast('Código: ' + home.code); }
});
$('logout').addEventListener('click', async () => { await sb.auth.signOut(); });
$('push-on').addEventListener('click', async () => {
  $('set-err').textContent = '';
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { $('set-err').textContent = 'No diste permiso para avisos.'; return refreshPush(); }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64(C.VAPID_PUBLIC_KEY)});
    const j = sub.toJSON();
    const { error } = await sb.from('push_subs').upsert({endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: me.id, device: navigator.userAgent.slice(0, 200)});
    if (error) throw error;
    refreshPush();
  } catch (err) { $('set-err').textContent = 'No se pudieron activar: ' + (err.message || err); }
});
$('push-off').addEventListener('click', async () => {
  const sub = await currentSub();
  if (sub) { await sb.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  refreshPush();
});
$('push-test').addEventListener('click', async () => {
  $('push-state').textContent = 'Enviando…';
  const { data, error } = await sb.functions.invoke('avisos', {body: {test: true}});
  $('push-state').textContent = error ? '' : 'Aviso de prueba enviado (' + (data?.sent ?? 0) + ' dispositivo/s).';
  if (error) $('set-err').textContent = 'No se pudo enviar: ' + error.message;
});

// ---------- compras escritas a mano ----------
// Supermercado elegido ("Voy a…"): la lista muestra lo de esa tienda y lo que no tiene tienda
const storeKey = () => 'despensa-store-' + (home?.id || '');
let store = '';
function readStore() { try { store = localStorage.getItem(storeKey()) || ''; } catch (e) { store = ''; } }
function showStore() {
  const sel = $('shop-store'), known = [...sel.options].some(o => o.value === store || o.text === store);
  if (store && !known) { const o = document.createElement('option'); o.textContent = store; sel.insertBefore(o, sel.lastElementChild); }
  sel.value = store; $('shop-store-other').hidden = true;
  const n = storeList(store).length, src = $('shop-src');
  src.hidden = !n;
  if (n) src.textContent = `${n} productos de ${STORE_DATA[store]} (vistos en su página, ${MES[+stores.upd.slice(5, 7) - 1]} ${stores.upd.slice(0, 4)}). Elige uno y se pone la marca.`;
}
$('shop-store').addEventListener('change', () => {
  const v = $('shop-store').value;
  if (v === '__otro') { $('shop-store-other').hidden = false; $('shop-store-other').focus(); return; }
  store = v; try { localStorage.setItem(storeKey(), store); } catch (e) {}
  if (STORE_DATA[store]) loadStores(); showStore(); fillShopNames(); render();
});
$('shop-store-other').addEventListener('change', () => {
  const v = $('shop-store-other').value.trim().slice(0, 40); if (!v) return;
  store = v; try { localStorage.setItem(storeKey(), store); } catch (e) {} $('shop-store-other').value = ''; showStore(); render();
});
function addToList(name, brand, opt = {}) {
  name = String(name || '').trim().slice(0, 80); if (!name) return null;
  brand = String(brand || '').trim().slice(0, 40) || null;
  const dup = shopping.find(x => !x.done && sameThing(x.name, name) && (x.store || '') === store && (x.brand || '') === (brand || ''));
  if (dup && !opt.quiet) { toast(name + ' ya está en la lista'); return null; }
  const row = {id: newId(), name, brand, store: store || null, done: !!opt.done, qty: opt.qty || 1, created_by: myName || null, created_at: new Date().toISOString()};
  shopping.push(row); render(); saveCache();
  write({t: 'shopping', k: 'insert', id: row.id, row: {id: row.id, name, brand, store: row.store, done: row.done, qty: row.qty, created_by: row.created_by}});
  if (!opt.quiet) toast(name + ' anotado');
  return row;
}
$('shop-new').addEventListener('focus', () => { loadCatalog(); if (STORE_DATA[store]) loadStores(); });
$('shop-new').addEventListener('input', () => {
  let v = $('shop-new').value.trim();
  if (v.includes(SEP)) { const [n, b] = splitPick(v); $('shop-new').value = v = n; if (!$('shop-brand').value) $('shop-brand').value = b; }
  $('shop-hint').hidden = v.length < 2; if (v.length >= 2) $('shop-hint').innerHTML = stockHTML(v);
  fillBrands(v);
});
let shopFrom = null;   // entrada de la lista que se está guardando en el inventario
$('f-shop').addEventListener('submit', e => {
  e.preventDefault();
  const [pn, pb] = splitPick($('shop-new').value.trim());
  addToList(pn, $('shop-brand').value || pb); $('shop-new').value = ''; $('shop-brand').value = ''; $('shop-hint').hidden = true; $('shop-new').focus();
});
// Una entrada "se acabó" (aún no anotada) pasa a la lista real al tocarla
function realEntry(id) {
  if (!id.startsWith('v-')) return shopping.find(r => r.id === id);
  const it = items.find(x => x.id === id.slice(2)); if (!it) return null;
  return addToList(it.name, it.brand, {quiet: true});
}
$('pane-shop').addEventListener('change', e => {
  const l = e.target.closest('[data-sid]'); if (!l || e.target.type !== 'checkbox') return;
  const x = realEntry(l.dataset.sid); if (!x) return;
  x.done = e.target.checked; render(); saveCache();
  write({t: 'shopping', k: 'update', id: x.id, row: {done: x.done}});
});
$('pane-shop').addEventListener('click', e => {
  const add = e.target.closest('[data-sadd]');
  if (add) { addToList(add.dataset.sadd, add.dataset.sbrand); return; }
  if (e.target.closest('#shop-how-x')) { try { localStorage.setItem('despensa-how-shop', '1'); } catch (x) {} render(); return; }
  const q = e.target.closest('[data-sq]');
  if (q) {
    e.preventDefault();
    const x = realEntry(q.closest('[data-sid]').dataset.sid); if (!x) return;
    x.qty = Math.min(999, Math.max(1, qtyOf(x) + Number(q.dataset.sq))); render(); saveCache();
    write({t: 'shopping', k: 'update', id: x.id, row: {qty: x.qty}}); return;
  }
  const del = e.target.closest('[data-sdel]');
  if (del) {
    e.preventDefault();
    const id = del.closest('[data-sid]').dataset.sid;
    if (id.startsWith('v-')) { const it = items.find(x => x.id === id.slice(2)); if (it) removeItem(it); return; }   // "se acabó": se va a la papelera (con Deshacer)
    const x = shopping.find(r => r.id === id); shopping = shopping.filter(r => r.id !== id); render(); saveCache(); write({t: 'shopping', k: 'delete', id});
    if (x) toast(x.name + ' quitado de la lista', [{label: 'Deshacer', hi: true, fn: () => { shopping.push(x); render(); saveCache(); write({t: 'shopping', k: 'insert', id: x.id, row: {id: x.id, name: x.name, brand: x.brand, store: x.store, done: x.done, qty: qtyOf(x), created_by: x.created_by}}); }}]);
    return;
  }
  if (e.target.closest('#buy-open')) openBuy();
});

// ---------- guardar la compra en el inventario (todo junto) ----------
// La última vez que se registró algo parecido: de ahí salen lugar, unidad y duración
function lastLike(x) {
  const n = norm(x.name);
  const same = items.filter(it => norm(it.name) === n), like = same.length ? same : items.filter(it => sameThing(it.name, x.name));
  return like.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0] || null;
}
const LU = {d: ['día', 'días'], m: ['mes', 'meses'], a: ['año', 'años']};
let buying = [];
function openBuy() {
  buying = shopping.filter(x => x.done && (!store || !x.store || x.store === store));
  if (!buying.length) return;
  if (!sections.length) { toast('Primero crea una sección en el inventario'); return; }
  const opts = sortedSecs().flatMap(sx => [`<option value="${esc(sx.id)}|">${esc(sx.name)}</option>`, ...(sx.zones || []).map(z => `<option value="${esc(sx.id)}|${esc(z)}">${esc(sx.name)} · ${esc(z)}</option>`)]).join('');
  $('buy-list').innerHTML = buying.map(x => {
    const p = lastLike(x), sec = p && sections.some(s => s.id === p.section) ? p.section : guessSection(x.name) || sortedSecs()[0].id;
    const where = sec + '|' + (p && p.section === sec ? p.zone || '' : '');
    const unit = p?.unit || 'unid.';
    const life = p?.life ? `<span class="life">Lo guardas hoy · dura ${p.life} ${LU[p.lifeu || 'a'][p.life === 1 ? 0 : 1]} (como la última vez)</span>` : '';
    return `<div class="buyrow" data-bid="${esc(x.id)}" data-where="${esc(where)}">
      <b>${esc(x.name)}${x.brand ? ' <span class="brand">' + esc(x.brand) + '</span>' : ''}</b>
      <div class="r"><label style="flex:0 0 auto">Cantidad<span class="r" style="flex-wrap:nowrap"><input class="qn" style="width:80px" type="number" inputmode="decimal" min="0" step="any" value="${qtyOf(x)}"><span>${esc(unitLabel(qtyOf(x), unit))}</span></span></label>
        <label>Dónde<select data-w>${opts}</select></label></div>
      ${life || '<label>Vence (opcional)<input type="date" data-e></label><div class="qd">' + [[7, '1 semana'], [30, '1 mes'], [90, '3 meses'], [180, '6 meses'], [365, '1 año']].map(([d, l]) => `<button type="button" data-qd="${d}">${l}</button>`).join('') + '</div>'}
      <button type="button" class="more" data-bmore>Más datos (fotos, notas, fechas)</button>
    </div>`;
  }).join('');
  document.querySelectorAll('#buy-list .buyrow').forEach(r => { r.querySelector('[data-w]').value = r.dataset.where; });
  $('buy-err').textContent = ''; $('dlg-buy').showModal();
}
$('buy-cancel').addEventListener('click', () => $('dlg-buy').close());
$('buy-list').addEventListener('click', e => {
  const qd = e.target.closest('[data-qd]');
  if (qd) { const d = today(); d.setDate(d.getDate() + Number(qd.dataset.qd)); qd.closest('.buyrow').querySelector('[data-e]').value = ymd(d); return; }
  const m = e.target.closest('[data-bmore]'); if (!m) return;
  const x = shopping.find(r => r.id === m.closest('[data-bid]').dataset.bid); if (!x) return;
  $('dlg-buy').close(); shopFrom = x; openItem(null, {name: x.name, brand: x.brand});
});
$('buy-save').addEventListener('click', async () => {
  const btn = $('buy-save'); btn.disabled = true; $('buy-err').textContent = '';
  let n = 0;
  try {
    for (const r of document.querySelectorAll('#buy-list .buyrow')) {
      const x = shopping.find(s => s.id === r.dataset.bid); if (!x) continue;
      const [section_id, zone] = r.querySelector('[data-w]').value.split('|');
      const qty = Math.max(0, Number(r.querySelector('.qn').value) || 0);
      const p = lastLike(x), exp = r.querySelector('[data-e]')?.value || null;
      const dates = p?.life ? {exp: null, stored: ymd(today()), life: p.life, life_unit: p.lifeu || 'a'} : {exp, stored: null, life: null, life_unit: 'a'};
      // si estaba en el inventario en 0 ("se acabó"), se repone ese mismo producto
      const out = items.find(it => Number(it.qty) <= 0 && sameThing(it.name, x.name) && (!x.brand || !it.brand || norm(it.brand) === norm(x.brand)));
      const row = {name: out ? out.name : x.name, brand: x.brand || out?.brand || p?.brand || null, section_id, zone: zone || '', qty, unit: p?.unit || 'unid.',
        made: null, ...dates, alerts: Array.isArray(p?.alerts) ? p.alerts : null, ...stamp()};
      const id = out?.id || newId();
      if (out) await write({t: 'items', k: 'update', id, row});
      else await write({t: 'items', k: 'insert', id, row: {id, ...row, photo: null, notes: ''}});
      const local = fromItem({...(out ? {photo: out.photo, notes: out.notes} : {}), ...row, id, updated_at: row.updated_at}); if (out) local.photo = out.photo || null;
      const ix = items.findIndex(i => i.id === id); if (ix >= 0) items[ix] = local; else items.push(local);
      shopping = shopping.filter(s => s.id !== x.id); write({t: 'shopping', k: 'delete', id: x.id});
      n++;
    }
    lastAct = new Date(); lastBy = myName;
    saveCache(); fillNames(); setNote(); render();
    $('dlg-buy').close();
    toast(n === 1 ? '1 producto guardado en el inventario' : n + ' productos guardados en el inventario', [{label: 'Ver', hi: true, fn: () => setTab('inv')}]);
  } catch (err) { $('buy-err').textContent = 'No se pudo guardar todo: ' + (err.message || err) + (n ? ` (${n} sí se guardaron)` : ''); saveCache(); render(); }
  finally { btn.disabled = false; }
});

// ---------- mis hogares ----------
function openHomes() {
  $('nh-err').textContent = ''; $('nh-name').value = ''; $('nh-code').value = '';
  $('nh-leave').textContent = 'Salir de esta casa'; delete $('nh-leave').dataset.sure;
  $('nh-copy-l').hidden = !sections.length; $('nh-copy').checked = true;
  $('nh-copy-t').textContent = 'Copiar las secciones y cajones de ' + (home?.name || 'esta casa') + ' (sin los productos)';
  $('homes-list').innerHTML = homes.map(h => `<button type="button" data-hid="${esc(h.id)}" aria-current="${h.id === home?.id}">${esc(h.name)}<small>${h.id === home?.id ? 'Estás aquí' : 'Cambiar'}</small></button>`).join('');
  $('dlg-homes').showModal();
}
$('home-btn').addEventListener('click', openHomes);
$('set-homes').addEventListener('click', () => { $('dlg-set').close(); openHomes(); });
$('homes-list').addEventListener('click', e => { const b = e.target.closest('[data-hid]'); if (b) switchHome(b.dataset.hid); });
$('nh-close').addEventListener('click', () => $('dlg-homes').close());
async function newHome(fn, arg, btn) {
  $('nh-err').textContent = '';
  if (outbox.length) { $('nh-err').textContent = 'Hay cambios sin conexión pendientes. Espera a tener señal.'; return; }
  btn.disabled = true;
  const { data, error } = await sb.rpc(fn, arg);
  btn.disabled = false;
  if (error) { $('nh-err').textContent = /no encontrado/i.test(error.message) ? 'No existe una casa con ese código.' : isNetErr(error) ? 'Necesitas conexión.' : 'No se pudo: ' + error.message; return; }
  const h = Array.isArray(data) ? data[0] : data;
  // casa nueva con las mismas secciones y cajones (la nueva queda activa, así que se guardan en ella)
  const copy = fn === 'create_household' && !$('nh-copy-l').hidden && $('nh-copy').checked
    ? sortedSecs().map((x, i) => ({name: x.name, zones: x.zones || [], alerts: x.alerts || [], sort: i})) : [];
  if (copy.length) { const r = await sb.from('sections').insert(copy); if (r.error) toast('La casa se creó, pero no se copiaron las secciones'); }
  await loadHomes().catch(() => homes.push(h));
  $('dlg-homes').close(); setTab('inv'); await enterHome(h); toast('Ahora estás en ' + h.name);
}
$('nh-create').addEventListener('click', e => { if (!$('nh-name').value.trim()) { $('nh-err').textContent = 'Ponle un nombre a la casa.'; return; } newHome('create_household', {p_name: $('nh-name').value}, e.currentTarget); });
$('nh-join').addEventListener('click', e => { const c = $('nh-code').value.trim(); if (c.length < 6) { $('nh-err').textContent = 'El código tiene 6 caracteres.'; return; } newHome('join_household', {p_code: c}, e.currentTarget); });
$('nh-leave').addEventListener('click', async () => {
  const b = $('nh-leave');
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = homes.length > 1 ? '¿Salir de ' + home.name + '? Toca otra vez' : 'Es tu única casa. ¿Salir igual?'; return; }
  const { error } = await sb.rpc('leave_household', {p_id: home.id});
  if (error) { $('nh-err').textContent = 'No se pudo: ' + error.message; return; }
  try { localStorage.removeItem(cacheKey()); } catch (e) {}
  await loadHomes().catch(() => {});
  $('dlg-homes').close();
  const act = homes.find(h => h.active) || homes[0];
  if (act) { await enterHome(act); toast('Ahora estás en ' + act.name); } else location.reload();
});

// ---------- papelera ----------
let trash = [];
async function openTrash() {
  $('dlg-set').close();
  $('trash-list').innerHTML = '<p class="hint">Cargando…</p>'; $('dlg-trash').showModal();
  $('trash-empty').textContent = 'Vaciar papelera'; delete $('trash-empty').dataset.sure;
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data, error } = await sb.from('items').select('*').not('deleted_at', 'is', null).gte('deleted_at', since).order('deleted_at', {ascending: false});
  if (error) { $('trash-list').innerHTML = '<p class="err">' + esc(isNetErr(error) ? 'Necesitas conexión para ver la papelera.' : error.message) + '</p>'; return; }
  trash = data || []; drawTrash();
}
function drawTrash() {
  $('trash-empty').hidden = !trash.length;
  $('trash-list').innerHTML = trash.length ? trash.map(r => `<div class="trash" data-tid="${esc(r.id)}"><div><b>${esc(r.name)}</b><span class="sub">Eliminado ${esc(ago(new Date(r.deleted_at)))}${r.updated_by ? ' por ' + esc(r.updated_by) : ''}</span></div><button type="button" class="mini go" data-restore>Recuperar</button></div>`).join('')
    : '<p class="hint">La papelera está vacía.</p>';
}
$('open-trash').addEventListener('click', openTrash);
$('trash-close').addEventListener('click', () => $('dlg-trash').close());
$('trash-list').addEventListener('click', e => {
  const b = e.target.closest('[data-restore]'); if (!b) return;
  const id = b.closest('[data-tid]').dataset.tid, r = trash.find(x => x.id === id); if (!r) return;
  trash = trash.filter(x => x.id !== id); drawTrash();
  restoreItem(fromItem(r)); toast(r.name + ' recuperado');
});
$('trash-empty').addEventListener('click', async () => {
  const b = $('trash-empty');
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Se borrará para siempre. ¿Seguro?'; return; }
  const ids = trash.map(r => r.id), photos = trash.map(r => r.photo).filter(Boolean);
  const { error } = await sb.from('items').delete().in('id', ids);
  if (error) { b.textContent = 'No se pudo vaciar'; return; }
  if (photos.length) sb.storage.from('fotos').remove(photos);
  trash = []; drawTrash(); b.textContent = 'Vaciar papelera'; delete b.dataset.sure;
});

// ---------- respaldo en Excel (CSV) ----------
$('backup').addEventListener('click', () => {
  const head = ['Sección', 'Cajón', 'Producto', 'Marca', 'Cantidad', 'Unidad', 'Elaboración', 'Vencimiento', 'Guardado o congelado', 'Duración', 'Estado', 'Notas'];
  const life = it => it.life ? it.life + ' ' + ({d: 'días', m: 'meses', a: it.life == 1 ? 'año' : 'años'})[it.lifeu || 'a'] : '';
  const rows = [...items].sort((a, b) => (secOf(a)?.order ?? 99) - (secOf(b)?.order ?? 99) || byName(a, b)).map(it => {
    const st = status(it);
    return [secOf(it)?.name || '', it.zone, it.name, it.brand || '', fmtQ(it.qty), it.unit, it.made, st.e ? ymd(st.e) : '', it.stored, life(it),
      st.k === 'out' ? 'Agotado' : st.n != null ? phrase(st.n) : 'Sin fecha', it.notes];
  });
  const cell = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = '\ufeff' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  a.download = 'Despensa ' + (home?.name || '').replace(/[^\p{L}\p{N} _-]/gu, '') + ' ' + ymd(today()) + '.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
});

// ---------- hora de los avisos ----------
$('set-hour').innerHTML = Array.from({length: 24}, (_, h) => `<option value="${h}">${String(h).padStart(2, '0')}:00</option>`).join('');
$('set-hour').addEventListener('change', async () => {
  const h = Number($('set-hour').value);
  const { error } = await sb.from('households').update({notify_hour: h}).eq('id', home.id);
  if (error) { $('set-err').textContent = isNetErr(error) ? 'Necesitas conexión para cambiar la hora.' : 'No se pudo cambiar la hora: ' + error.message; $('set-hour').value = home.notify_hour ?? 19; return; }
  home.notify_hour = h; $('set-err').textContent = ''; toast('Los avisos de ' + home.name + ' llegarán a las ' + String(h).padStart(2, '0') + ':00');
});

// Abrir desde una notificación o un atajo del ícono (#vencer, #compras, #agregar)
addEventListener('hashchange', () => {
  if (!opened) return;
  if (location.hash === '#vencer') setTab('due'); else if (location.hash === '#compras') setTab('shop');
  else if (location.hash === '#agregar' && sections.length) { setTab('inv'); openItem(null); }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
start();
}
