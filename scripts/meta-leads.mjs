#!/usr/bin/env node
/* TELEOPERADORAS · leads de Meta (Juan, 10/12/2026).
   Cada 5 minutos (cron-job.org → GitHub Actions del almacén de TELEOPERADORAS):
     1. lee en Meta los leads NUEVOS de los formularios nativos de las páginas de BIOFY y Aquasimply;
     2. los convierte en fichas del origen «Marketing» (tipo BIOFY o Aquasimply), con campaña, anuncio, formulario,
        Facebook o Instagram, hora y respuestas del formulario;
     3. los cifra con la llave de administrar (la misma de los registros) y los añade al archivo del día
        b/meta-<cuenta>-<AAAAMMDD>.json, sin repartir, para que Miriam los reparta;
     4. avisa por Telegram (nombre y teléfono; Juan, 10/12).
   Solo entran los leads nuevos: la primera vez apunta la hora y no importa nada de antes (Juan, 10/12).
   Variables: META_TOKEN, TL_AK, GH_TOKEN, GH_REPO (dueño/repositorio), TG_TOKEN y TG_CHAT (opcionales, chats separados por comas).
   MODO=prueba: no escribe ni avisa; solo dice cuántos leads hay y qué campos traen (sin datos de clientes). */
import { gzipSync, gunzipSync } from 'node:zlib';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const E = process.env, PRUEBA = E.MODO === 'prueba', G = 'https://graph.facebook.com/v26.0/';
const falta = ['META_TOKEN', ...(PRUEBA ? [] : ['TL_AK', 'GH_TOKEN', 'GH_REPO'])].filter(k => !E[k]);
if (falta.length) { console.error('Faltan variables: ' + falta.join(', ')); process.exit(1); }

/* ---------- Cifrado: igual que el módulo (gzip + AES-GCM; IV de 12 bytes delante y la etiqueta al final) ---------- */
const llave = () => Buffer.from(E.TL_AK, 'base64');
function cierra(obj) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', llave(), iv), z = gzipSync(Buffer.from(JSON.stringify(obj))); return Buffer.concat([iv, c.update(z), c.final(), c.getAuthTag()]); }
function abre(b) { const d = createDecipheriv('aes-256-gcm', llave(), b.subarray(0, 12)); d.setAuthTag(b.subarray(b.length - 16)); return JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])).toString()); }

/* ---------- GitHub (almacén) ---------- */
const GH = `https://api.github.com/repos/${E.GH_REPO}/contents/`, HG = { Authorization: 'Bearer ' + E.GH_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'biofy-hub' };
async function lee(p) {
  const r = await fetch(GH + p + '?ref=main', { headers: HG });
  if (r.status === 404) return { sha: null, dato: null };
  if (!r.ok) throw new Error(`No se puede leer ${p} (${r.status})`);
  const j = await r.json(), raw = j.content ? Buffer.from(j.content, 'base64') : Buffer.from(await (await fetch(j.git_url, { headers: { ...HG, Accept: 'application/vnd.github.raw+json' } })).arrayBuffer());
  return { sha: j.sha, dato: abre(raw) };
}
async function escribe(p, dato, sha) {
  const r = await fetch(GH + p, { method: 'PUT', headers: HG, body: JSON.stringify({ message: '·', branch: 'main', content: cierra(dato).toString('base64'), ...(sha ? { sha } : {}) }) });
  if (!r.ok) throw new Error(`No se puede guardar ${p} (${r.status})`);
}

/* ---------- Meta ---------- */
async function meta(ruta, q = {}) {
  const u = ruta.startsWith('http') ? ruta : G + ruta + '?' + new URLSearchParams({ ...q, access_token: q.access_token || E.META_TOKEN });
  const r = await fetch(u), j = await r.json();
  if (!r.ok || j.error) throw new Error('Meta: ' + ((j.error && j.error.message) || r.status));
  return j;
}
async function todo(ruta, q) { const out = []; let j = await meta(ruta, q); for (;;) { out.push(...(j.data || [])); if (!j.paging || !j.paging.next || out.length > 5000) return out; j = await meta(j.paging.next); } }

/* ---------- De lead de Meta a ficha ---------- */
const limpia = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const limpiaTel = t => String(t || '').replace(/\D/g, '').replace(/^(?:00)?34(?=[6789]\d{8}$)/, ''), esTel = t => /^[6789]\d{8}$/.test(t);
const sin = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function ficha(l, form, cuenta) {
  const v = {}; for (const c of l.field_data || []) v[c.name] = limpia((c.values || []).join(', '));
  const k = re => Object.keys(v).find(n => re.test(sin(n))), usa = new Set();
  const toma = re => { const n = k(re); if (n) { usa.add(n); return v[n]; } return ''; };
  const nombre = toma(/^full_?name$|nombre_?(y_?)?apellidos?|^nombre$/) || [toma(/^first_?name$/), toma(/^last_?name$/)].filter(Boolean).join(' ');
  const tel = limpiaTel(toma(/phone|telefono|movil/));
  const cp = toma(/post_?code|zip|codigo_?postal|^cp$/).replace(/\D/g, '').slice(0, 5);
  const poblacion = toma(/^city$|ciudad|poblacion|localidad|municipio/), provincia = toma(/province|provincia|^state$|region/);
  const resp = Object.fromEntries(Object.entries(v).filter(([n]) => !usa.has(n)));   // el resto de respuestas (correo, preguntas propias…)
  return {
    id: 'mt' + l.id, ref: l.id, nombre, tels: esTel(tel) ? [tel] : [], cp: cp ? cp.padStart(5, '0') : '', poblacion, provincia,
    meta: { cuenta, t: l.created_time, camp: l.campaign_name || '', conj: l.adset_name || '', anuncio: l.ad_name || '', form: form.name, plat: l.platform === 'ig' ? 'Instagram' : l.platform === 'fb' ? 'Facebook' : (l.platform || ''), org: !!l.is_organic, resp, telMal: esTel(tel) ? '' : tel }
  };
}

/* ---------- Telegram ---------- */
async function avisa(f) {
  if (!E.TG_TOKEN || !E.TG_CHAT) return;
  const h = s => String(s || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const hora = new Date(f.meta.t).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const txt = `🔔 <b>Nuevo lead de marketing · ${h(f.meta.cuenta)}</b>\n👤 ${h(f.nombre || 'Sin nombre')}\n📞 ${h(f.tels[0] || f.meta.telMal || 'Sin teléfono')}\n📍 ${h([f.poblacion, f.cp].filter(Boolean).join(' · ') || 'Sin población')}\n📣 ${h(f.meta.camp)}${f.meta.anuncio ? ' · ' + h(f.meta.anuncio) : ''}\n📝 ${h(f.meta.form)} · ${h(f.meta.plat)} · ${hora}\nSe reparte en TELEOPERADORAS.`;
  for (const chat of E.TG_CHAT.split(',').map(s => s.trim()).filter(Boolean))
    await fetch(`https://api.telegram.org/bot${E.TG_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: txt, parse_mode: 'HTML', disable_web_page_preview: true }) }).catch(() => {});
}

/* ---------- Principal ---------- */
const ahora = new Date(), dia = ahora.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).replace(/-/g, '');
const est = PRUEBA ? { sha: null, dato: { ult: new Date(Date.now() - 2 * 3600e3).toISOString(), vistos: [] } } : await lee('cfg/meta.json');
if (!est.dato) {   // primera vez: solo se apunta desde cuándo (nada de antes)
  await escribe('cfg/meta.json', { ult: ahora.toISOString(), vistos: [] }, null);
  console.log('Primera vez: desde ahora solo entran los leads nuevos.'); process.exit(0);
}
const desde = Math.floor(new Date(est.dato.ult).getTime() / 1000) - 600, vistos = new Set(est.dato.vistos || []);   // 10 minutos de margen; los repetidos se saltan por su número
const nuevos = { BIOFY: [], Aquasimply: [] }, campos = new Set();
let ult = est.dato.ult;
for (const p of await todo('me/accounts', { fields: 'id,name,access_token', limit: 50 })) {
  const cuenta = /aqua/i.test(p.name) ? 'Aquasimply' : 'BIOFY', tk = p.access_token || E.META_TOKEN;
  for (const form of await todo(p.id + '/leadgen_forms', { fields: 'id,name', limit: 100, access_token: tk })) {
    const ls = await todo(form.id + '/leads', { access_token: tk, limit: 100, fields: 'id,created_time,field_data,campaign_name,adset_name,ad_name,platform,is_organic',
      filtering: JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: desde }]) });
    for (const l of ls) {
      if (vistos.has(l.id)) continue;
      (l.field_data || []).forEach(c => campos.add(c.name));
      nuevos[cuenta].push(ficha(l, form, cuenta)); vistos.add(l.id);
      if (l.created_time > ult) ult = new Date(l.created_time).toISOString();
    }
  }
}
const n = nuevos.BIOFY.length + nuevos.Aquasimply.length;
if (PRUEBA) {
  console.log(`MODO PRUEBA (últimas 2 horas, no se escribe ni se avisa): BIOFY ${nuevos.BIOFY.length} · Aquasimply ${nuevos.Aquasimply.length}`);
  console.log('Campos que traen los formularios: ' + [...campos].sort().join(', '));
  const todas = [...nuevos.BIOFY, ...nuevos.Aquasimply];
  console.log(`Con teléfono válido: ${todas.filter(f => f.tels.length).length} de ${todas.length} · con código postal: ${todas.filter(f => f.cp).length} · con población: ${todas.filter(f => f.poblacion).length}`);
  process.exit(0);
}
for (const [cuenta, fs] of Object.entries(nuevos)) {
  if (!fs.length) continue;
  const p = `b/meta-${cuenta.toLowerCase()}-${dia}.json`, x = await lee(p);
  const lote = x.dato || { t: ahora.toISOString(), por: 'Meta (automático)', origen: 'Marketing', tipo: cuenta, archivo: `Formularios de Meta · ${cuenta} · ${dia.slice(6)}/${dia.slice(4, 6)}`, fichas: [] };
  const ya = new Set(lote.fichas.map(f => f.id)); lote.fichas.push(...fs.filter(f => !ya.has(f.id)));
  await escribe(p, lote, x.sha);
}
// Lo vistos de los últimos 2 días bastan para no repetir (el margen de lectura es de 10 minutos)
const corte = Date.now() - 2 * 864e5, recientes = [...nuevos.BIOFY, ...nuevos.Aquasimply].map(f => f.ref);
await escribe('cfg/meta.json', { ult, vistos: [...new Set([...(est.dato.vistos || []).slice(-3000), ...recientes])], v: corte }, est.sha);
for (const f of [...nuevos.BIOFY, ...nuevos.Aquasimply].sort((a, b) => a.meta.t.localeCompare(b.meta.t))) await avisa(f);
console.log(`${n} leads nuevos (BIOFY ${nuevos.BIOFY.length} · Aquasimply ${nuevos.Aquasimply.length}).`);
