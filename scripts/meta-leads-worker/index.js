/* TELEOPERADORAS · leads de Meta en Cloudflare Workers (Juan, 10/12/2026; Hub 6.0).
   Es el mismo trabajo que scripts/meta-leads.mjs, pero corre solo en Cloudflare cada 5 minutos (gratis):
     1. lee en Meta los leads NUEVOS de los formularios de las páginas de BIOFY y Aquasimply;
     2. los convierte en fichas del origen «Marketing» (BIOFY o Aquasimply) con campaña, anuncio, formulario, plataforma y hora;
     3. los cifra con la llave de administrar de TELEOPERADORAS y los añade a b/meta-<cuenta>-<AAAAMMDD>.json, sin repartir;
     4. avisa por Telegram (bot «Biofy Leads») a Juan y a Miriam, con nombre y teléfono (Juan, 10/12).
   Solo entran los nuevos: la primera vez apunta la hora y no importa nada de antes.
   Formularios: solo los que han tenido algún lead en los últimos 90 días (regla de Juan); la lista se repasa CADA HORA
   (segundo horario; Juan, 11/12: antes cada 6 horas), con una llamada por página, dentro del límite de 50 llamadas por pasada.
   Secretos (en Cloudflare, nunca en el código): META_TOKEN, TL_AK, GH_TOKEN, TG_TOKEN, TG_CHAT, TG_AVISO. Variable: GH_REPO.
   Si falla (aprendido el 10/12, noche): avisa a TG_AVISO al primer fallo y luego cada hora; al volver a funcionar, avisa también.
   El estado del fallo se guarda en ESTADO (KV de Cloudflare; sin datos de clientes). Cada hora, repaso de seguridad de 48 horas
   (mete los leads que se hubieran escapado, nunca de antes del encendido). Diagnóstico desde el Mac: diagnostico.mjs.
   No escribe datos de clientes en los registros de Cloudflare: solo cifras. */
const G = 'https://graph.facebook.com/v26.0/';

/* ---------- Cifrado: igual que el módulo (gzip + AES-GCM; IV de 12 bytes delante y la etiqueta al final) ---------- */
const u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64 = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t); };
const flujo = async (b, T) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(T)).arrayBuffer());
let LL = null; const llave = env => LL ||= crypto.subtle.importKey('raw', u8(env.TL_AK), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function cierra(env, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)), z = await flujo(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip')), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await llave(env), z)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
async function abre(env, b) { const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, await llave(env), b.subarray(12)); return JSON.parse(new TextDecoder().decode(await flujo(new Uint8Array(z), new DecompressionStream('gzip')))); }

/* ---------- GitHub (almacén privado de TELEOPERADORAS) ---------- */
const HG = env => ({ Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'biofy-hub-meta' });
async function lee(env, p) {
  const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/contents/${p}?ref=main`, { headers: HG(env) });
  if (r.status === 404) return { sha: null, dato: null };
  if (!r.ok) throw new Error(`No se puede leer ${p} (${r.status})`);
  // El «content» de esta respuesta no vale: a veces GitHub toma el archivo cifrado por texto y lo devuelve convertido (10/12, 18:50).
  // Se baja el archivo crudo por su sha, como hace el módulo (almacen.js).
  const { sha } = await r.json(), b = await fetch(`https://api.github.com/repos/${env.GH_REPO}/git/blobs/${sha}`, { headers: { ...HG(env), Accept: 'application/vnd.github.raw+json' } });
  if (!b.ok) throw new Error(`No se puede leer ${p} (${b.status})`);
  return { sha, dato: await abre(env, new Uint8Array(await b.arrayBuffer())) };
}
async function escribe(env, p, dato, sha) {
  const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/contents/${p}`, { method: 'PUT', headers: HG(env), body: JSON.stringify({ message: '·', branch: 'main', content: b64(await cierra(env, dato)), ...(sha ? { sha } : {}) }) });
  if (!r.ok) throw new Error(`No se puede guardar ${p} (${r.status})`);
}

/* ---------- Meta ---------- */
let llamadas = 0;
async function meta(env, ruta, q = {}) {
  const u = ruta.startsWith('http') ? ruta : G + ruta + '?' + new URLSearchParams({ ...q, access_token: q.access_token || env.META_TOKEN });
  llamadas++; const r = await fetch(u), j = await r.json();
  if (!r.ok || j.error) throw new Error('Meta: ' + ((j.error && j.error.message) || r.status));
  return j;
}
async function todo(env, ruta, q) { const out = []; let j = await meta(env, ruta, q); for (;;) { out.push(...(j.data || [])); if (!j.paging || !j.paging.next || out.length > 2000) return out; j = await meta(env, j.paging.next); } }
const hora = t => new Date(String(t).replace(/([+-]\d\d)(\d\d)$/, '$1:$2')).toISOString();   // Meta da «+0000»; se guarda como ISO

/* ---------- De lead de Meta a ficha (igual que meta-leads.mjs) ---------- */
const limpia = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const limpiaTel = t => String(t || '').replace(/\D/g, '').replace(/^(?:00)?34(?=[6789]\d{8}$)/, ''), esTel = t => /^[6789]\d{8}$/.test(t);
const sin = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function ficha(l, form, cuenta) {
  const v = {}; for (const c of l.field_data || []) v[c.name] = limpia((c.values || []).join(', '));
  const k = re => Object.keys(v).find(n => re.test(sin(n).replace(/\s+/g, '_'))), usa = new Set();   // «full name» y «full_name» valen igual (10/12)
  const toma = re => { const n = k(re); if (n) { usa.add(n); return v[n]; } return ''; };
  const nombre = toma(/^full_?name$|nombre_?(y_?)?apellidos?|^nombre$/) || [toma(/^first_?name$/), toma(/^last_?name$/)].filter(Boolean).join(' ');
  const tel = limpiaTel(toma(/phone|telefono|movil/));
  const cp = toma(/post_?code|zip|codigo_?postal|^cp$/).replace(/\D/g, '').slice(0, 5);
  const poblacion = toma(/^city$|ciudad|poblacion|localidad|municipio/), provincia = toma(/province|provincia|^state$|region/);
  const resp = Object.fromEntries(Object.entries(v).filter(([n]) => !usa.has(n)));
  return {
    id: 'mt' + l.id, ref: l.id, nombre, tels: esTel(tel) ? [tel] : [], cp: cp ? cp.padStart(5, '0') : '', poblacion, provincia,
    meta: { cuenta, t: hora(l.created_time), camp: l.campaign_name || '', conj: l.adset_name || '', anuncio: l.ad_name || '', form: form.name,
      ids: { camp: l.campaign_id || '', conj: l.adset_id || '', anuncio: l.ad_id || '', form: form.id },   // para cruzar con el gasto en el DASHBOARD (Juan, 10/12)
      plat: l.platform === 'ig' ? 'Instagram' : l.platform === 'fb' ? 'Facebook' : (l.platform || ''), org: !!l.is_organic, resp, telMal: esTel(tel) ? '' : tel }
  };
}

/* ---------- Telegram ---------- */
const h = s => String(s || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const horaES = t => new Date(t).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
async function telegram(env, txt) {
  if (!env.TG_TOKEN || !env.TG_CHAT) return;
  for (const chat of env.TG_CHAT.split(',').map(s => s.trim()).filter(Boolean))
    await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: txt, parse_mode: 'HTML', disable_web_page_preview: true }) }).catch(() => {});
}
const msgUno = f => `🔔 <b>Nuevo lead de marketing · ${h(f.meta.cuenta)}</b>\n👤 ${h(f.nombre || 'Sin nombre')}\n📞 ${h(f.tels[0] || f.meta.telMal || 'Sin teléfono')}\n📍 ${h([f.poblacion, f.cp].filter(Boolean).join(' · ') || 'Sin población')}\n📣 ${h(f.meta.camp)}${f.meta.anuncio ? ' · ' + h(f.meta.anuncio) : ''}\n📝 ${h(f.meta.form)} · ${h(f.meta.plat)} · ${horaES(f.meta.t)}\nSe reparte en TELEOPERADORAS.`;
// Con muchos a la vez, un solo mensaje (para no pasar del límite de llamadas de Cloudflare)
const msgVarios = l => `🔔 <b>${l.length} leads nuevos de marketing</b>\n` + l.map(f => `• ${h(f.meta.cuenta)} · ${h(f.nombre || 'Sin nombre')} · ${h(f.tels[0] || f.meta.telMal || 'sin teléfono')} · ${h(f.poblacion || '')}`).join('\n') + '\nSe reparten en TELEOPERADORAS.';

// Aviso de fallo en español claro: qué pasa, que no se pierden leads y qué hacer (10/12, noche)
function msgFallo(m, f) {
  const q = /OAuth|access token|session has expired|permission/i.test(m) ? 'La <b>llave de Meta</b> no vale (caducada o quitada).'
    : /Meta:/.test(m) ? 'Meta no contesta bien.'
    : /Decryption|decrypt|cipher/i.test(m) ? 'No se pueden <b>abrir los archivos</b> del almacén de TELEOPERADORAS.'
    : /\((401|403)\)/.test(m) ? 'La <b>llave de GitHub</b> de TELEOPERADORAS no vale (¿caducada?).'
    : /\((409|422)\)/.test(m) ? 'Choque al guardar en el almacén (alguien lo cambió a la vez).'
    : /\(5\d\d\)|fetch failed|network/i.test(m) ? 'GitHub o la red fallan ahora mismo.' : 'Fallo sin clasificar.';
  return `⚠️ <b>Leads de Meta: no están entrando</b>${f.n > 1 ? ' (sigue)' : ''}\n${q}\nParado desde las ${horaES(f.desde)} · ${f.n} pasada${f.n > 1 ? 's' : ''} con fallo.\n`
    + `<b>No se pierden leads:</b> esperan en Meta y entran solos cuando se arregle.\nQué hacer: díselo a Claude en el chat. Si sigue, te vuelvo a avisar dentro de una hora.\n<i>Detalle: ${h(m).slice(0, 200)}</i>`;
}

/* ---------- Formularios con algún lead en 90 días (cada hora) ---------- */
async function repasaFormularios(env) {
  const desde = Math.floor(Date.now() / 1000) - 90 * 86400, forms = [];
  for (const p of await todo(env, 'me/accounts', { fields: 'id,name,access_token', limit: 50 })) {
    const cuenta = /aqua/i.test(p.name) ? 'Aquasimply' : 'BIOFY';
    // Una sola llamada por página: cada formulario con su último lead (11/12; antes, una llamada por formulario)
    for (const f of await todo(env, p.id + '/leadgen_forms', { fields: 'id,name,leads.limit(1){created_time}', limit: 100, access_token: p.access_token })) {
      const u = (((f.leads || {}).data || [])[0] || {}).created_time;
      if (u && new Date(hora(u)) / 1000 > desde) forms.push({ id: f.id, name: f.name, page: p.id, cuenta });
    }
  }
  return forms;
}

/* ---------- Una pasada ---------- */
const INICIO = '2026-12-10T14:20:17.522Z';   // encendido (15:20 en España); si cfg no dice otra cosa
async function pasada(env, repasar) {
  llamadas = 0;
  const ahora = new Date(), dia = ahora.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).replace(/-/g, '');
  const est = await lee(env, 'cfg/meta.json');
  if (!est.dato) { await escribe(env, 'cfg/meta.json', { ult: ahora.toISOString(), inicio: ahora.toISOString(), vistos: [], forms: await repasaFormularios(env), fRev: ahora.toISOString() }, null); return 'Primera vez: desde ahora solo entran los leads nuevos.'; }
  const E = est.dato; let cambia = false;
  if (repasar || !E.forms || !E.fRev || Date.now() - new Date(E.fRev) > 2 * 3600e3) { E.forms = await repasaFormularios(env); E.fRev = ahora.toISOString(); cambia = true; }
  // Llaves de página (las pide Meta para leer leads); una llamada
  const tk = Object.fromEntries((await todo(env, 'me/accounts', { fields: 'id,access_token', limit: 50 })).map(p => [p.id, p.access_token]));
  // 10 minutos de margen; los repetidos se saltan por su número. Cada hora, repaso de 48 horas por si se escapó alguno (10/12, noche),
  // pero nunca de antes del encendido (los de antes van por la vía de siempre).
  E.inicio ||= INICIO;
  const corto = new Date(E.ult).getTime() - 600e3, largo = Math.max(Date.now() - 48 * 3600e3, new Date(E.inicio).getTime());
  const desde = Math.floor(Math.min(corto, repasar ? largo : corto) / 1000), vistos = new Set(E.vistos || []);
  const nuevos = { BIOFY: [], Aquasimply: [] }; let ult = E.ult;
  for (const form of E.forms) {
    const ls = await todo(env, form.id + '/leads', { access_token: tk[form.page] || env.META_TOKEN, limit: 100, fields: 'id,created_time,field_data,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,platform,is_organic',
      filtering: JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: desde }]) });
    for (const l of ls) {
      if (vistos.has(l.id)) continue;
      const f = ficha(l, form, form.cuenta); nuevos[form.cuenta].push(f); vistos.add(l.id);
      if (f.meta.t > ult) ult = f.meta.t;
    }
  }
  const todos = [...nuevos.BIOFY, ...nuevos.Aquasimply].sort((a, b) => a.meta.t.localeCompare(b.meta.t));
  for (const [cuenta, fs] of Object.entries(nuevos)) {
    if (!fs.length) continue;
    const p = `b/meta-${cuenta.toLowerCase()}-${dia}.json`, x = await lee(env, p);
    const lote = x.dato || { t: ahora.toISOString(), por: 'Meta (automático)', origen: 'Marketing', tipo: cuenta, archivo: `Formularios de Meta · ${cuenta} · ${dia.slice(6)}/${dia.slice(4, 6)}`, fichas: [] };
    const ya = new Set(lote.fichas.map(f => f.id)); lote.fichas.push(...fs.filter(f => !ya.has(f.id)));
    await escribe(env, p, lote, x.sha);
  }
  // Solo se guarda «por dónde va» si ha cambiado algo (cada guardado es un cambio en GitHub)
  if (todos.length || cambia) await escribe(env, 'cfg/meta.json', { ...E, ult, vistos: [...vistos].slice(-3000) }, est.sha);
  if (todos.length > 4) await telegram(env, msgVarios(todos)); else for (const f of todos) await telegram(env, msgUno(f));
  pasada.n = todos.length;
  return `${todos.length} leads nuevos (BIOFY ${nuevos.BIOFY.length} · Aquasimply ${nuevos.Aquasimply.length}) · ${E.forms.length} formularios · ${llamadas} llamadas a Meta`;
}

/* ---------- META · histórico de las campañas para el DASHBOARD (Juan, 11/12/2026) ----------
   Cada mañana vuelve a bajar los últimos 28 días (Meta corrige las cifras unos días) por día y anuncio, y los mezcla en
   meta/gasto-AAAA-MM.json del almacén, cifrado como lo demás. Lo de antes lo subió una vez el Mac (scripts/meta-gasto-historico.mjs).
   Copia de scripts/meta-gasto-comun.mjs (aquí va todo en un archivo). Solo cifras de campañas: ningún dato de clientes.
   Si falla, avisa a TG_AVISO (estado en ESTADO, clave «falloGasto»). Comprobación desde el Mac: scripts/meta-gasto-comprueba.mjs. */
const GASTO_CRON = '47 5 * * *';   // 6:47 en invierno y 7:47 en verano (hora de España)
// Lanzarlo a mano desde el Mac (11/12): poner la marca «probarGasto» en ESTADO y la siguiente pasada de 5 minutos guarda el gasto
// en vez de los leads (que entran en la pasada siguiente):  npx wrangler@3.114.0 kv key put probarGasto 1 --binding ESTADO
const CUENTAS = [{ nombre: 'BIOFY', id: 'act_2023428868099937' }, { nombre: 'Aquasimply', id: 'act_1837203023713578' }];
const COLS = ['dia', 'cuenta', 'camp_id', 'camp', 'conj_id', 'conj', 'ad_id', 'ad', 'gasto', 'impr', 'clics', 'clics_enlace', 'leads'];
const nn = v => Number(v || 0);
const filaG = (c, x) => [x.date_start, c, x.campaign_id || '', x.campaign_name || '', x.adset_id || '', x.adset_name || '', x.ad_id || '', x.ad_name || '',
  Math.round(nn(x.spend) * 100) / 100, nn(x.impressions), nn(x.clicks), nn(x.inline_link_clicks), nn(((x.actions || []).find(a => a.action_type === 'lead') || {}).value)];
async function bajaGasto(env, cuenta, desde, hasta) {
  const q = { level: 'ad', time_increment: '1', limit: '500', fields: 'date_start,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,inline_link_clicks,actions', time_range: JSON.stringify({ since: desde, until: hasta }) };
  let j = await meta(env, cuenta.id + '/insights', q); const out = [];
  for (;;) { out.push(...(j.data || []).map(x => filaG(cuenta.nombre, x))); if (!j.paging || !j.paging.next) return out; j = await meta(env, j.paging.next); }
}
function mezclaG(viejo, nuevas, desde, hasta) {
  const cs = CUENTAS.map(c => c.nombre), quedan = ((viejo && viejo.filas) || []).filter(f => !(f[0] >= desde && f[0] <= hasta && cs.includes(f[1])));
  const filas = [...quedan, ...nuevas].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[6].localeCompare(b[6]));
  return { v: 1, que: 'Meta · gasto, impresiones, clics y leads por día y anuncio', t: new Date().toISOString(), cols: COLS, filas };
}
async function guardaGasto(env) {
  llamadas = 0;
  const dia = d => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }), hasta = dia(new Date()), desde = dia(new Date(Date.now() - 27 * 86400e3));
  const nuevas = []; for (const c of CUENTAS) nuevas.push(...await bajaGasto(env, c, desde, hasta));
  const meses = [...new Set([desde.slice(0, 7), hasta.slice(0, 7)])];
  for (const m of meses) {
    const ini = desde > m + '-01' ? desde : m + '-01', fin = hasta.startsWith(m) ? hasta : m + '-31', p = `meta/gasto-${m}.json`;
    for (let i = 0; ; i++) {   // si el programa de los leads escribe a la vez, se vuelve a leer y se reintenta
      const x = await lee(env, p);
      try { await escribe(env, p, mezclaG(x.dato, nuevas.filter(f => f[0] >= ini && f[0] <= fin), ini, fin), x.sha); break; }
      catch (e) { if (i < 2 && /\((409|422)\)/.test(e.message)) continue; throw e; }
    }
  }
  const g = nuevas.reduce((s, f) => s + f[8], 0);
  return `Gasto de Meta guardado: ${desde} → ${hasta} · ${nuevas.length} filas · ${g.toFixed(2)} € · ${meses.length} meses · ${llamadas} llamadas a Meta`;
}
function msgFalloGasto(m) {
  const q = /OAuth|access token|session has expired|permission|grant/i.test(m) ? 'La <b>llave de Meta</b> ya no puede leer las cuentas publicitarias (¿se quitó el acceso «Ver rendimiento»?).'
    : /Meta/.test(m) ? 'Meta no contesta bien.' : /\((401|403)\)/.test(m) ? 'La <b>llave de GitHub</b> de TELEOPERADORAS no vale (¿caducada?).' : /\(5\d\d\)|fetch failed|network/i.test(m) ? 'GitHub o la red fallan ahora mismo.' : 'Fallo sin clasificar.';
  return `⚠️ <b>Datos de campañas de Meta: hoy no se han guardado</b>\n${q}\n<b>No se pierde nada:</b> cada mañana se repasan los últimos 28 días, así que mañana se recupera solo si se arregla.\nSi vuelve a salir mañana, díselo a Claude.\n<i>Detalle: ${h(m).slice(0, 200)}</i>`;
}

export default {
  async scheduled(ev, env, ctx) {
    const aviso = txt => telegram({ ...env, TG_CHAT: env.TG_AVISO || '' }, txt);
    const aMano = ev.cron === '*/5 * * * *' && env.ESTADO && await env.ESTADO.get('probarGasto').catch(() => null);
    if (aMano) await env.ESTADO.delete('probarGasto').catch(() => {});
    if (ev.cron === GASTO_CRON || aMano) {   // histórico de las campañas: aparte de los leads, con su propio aviso
      const fg = env.ESTADO ? await env.ESTADO.get('falloGasto', 'json').catch(() => null) : null;
      try {
        console.log(await guardaGasto(env));
        if (fg) { await aviso(`✅ <b>Datos de campañas de Meta: vuelven a guardarse</b>\nFallaron desde el ${horaES(fg.desde)}. Recuperados los últimos 28 días: no se ha perdido nada.`); await env.ESTADO.delete('falloGasto'); }
      } catch (e) {
        console.log('Fallo (gasto): ' + e.message);
        await aviso(msgFalloGasto(e.message));
        if (env.ESTADO) await env.ESTADO.put('falloGasto', JSON.stringify({ desde: (fg && fg.desde) || new Date().toISOString(), msg: e.message })).catch(() => {});
        throw e;
      }
      return;
    }
    const est = env.ESTADO ? await env.ESTADO.get('fallo', 'json').catch(() => null) : null;
    try {
      pasada.n = 0; console.log(await pasada(env, ev.cron !== '*/5 * * * *'));
      if (est) {   // vuelve a funcionar
        await aviso(`✅ <b>Leads de Meta: vuelve a funcionar</b>\nEstuvo parado desde las ${horaES(est.desde)} (${est.n} pasadas con fallo).\n${pasada.n ? `Han entrado ${pasada.n} leads que estaban esperando.` : 'No había leads esperando.'} No se ha perdido ninguno.`);
        await env.ESTADO.delete('fallo');
      }
    } catch (e) {
      console.log('Fallo: ' + e.message);
      const ahora = new Date().toISOString(), f = est || { desde: ahora, ult: null, n: 0 };
      f.n++; f.msg = e.message;
      const toca = !f.ult || Date.now() - new Date(f.ult) >= 3600e3 - 60e3;   // al primer fallo y luego cada hora
      if (toca) { f.ult = ahora; await aviso(msgFallo(e.message, f)); }
      if (env.ESTADO) await env.ESTADO.put('fallo', JSON.stringify(f)).catch(() => {});
      throw e;
    }
  },
  // Sin página pública: cualquier visita recibe «nada que ver»
  async fetch() { return new Response('Nada que ver aquí.', { status: 404 }); }
};
