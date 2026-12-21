/* VIGILANTE DEL HUB POR TELEGRAM (Juan, 16/12/2026; hecho el 21/12/2026).
   Corre en este Mac cada 3 horas (1:55, 4:55, 7:55, 10:55, 13:55, 16:55, 19:55 y 22:55; Juan, 21/12: los buenos días a las 8:00), con launchd:
   ~/Library/LaunchAgents/es.biofy.vigilante-hub.plist. Revisa:
     1. Páginas y pruebas por dentro del Biofy Hub publicado (scripts/revision-general.cjs). Si falla, lo repite
        a los 5 minutos y solo avisa si vuelve a fallar (para no avisar por un corte de internet de un momento).
     2. Aviso de la QUINIELA de las 20:00 (laborables): que la última pasada que tocaba se envió de verdad.
     3. Telegram de instaladores de las 21:00 (todos los días): igual.
     4. Leads de META: que los leads de las últimas 48 horas en Meta estén en TELEOPERADORAS, y que el histórico
        del gasto (DASHBOARD) se haya guardado en las últimas 26 horas.
     5. Respaldo del cerebro en GitHub: que no esté frenado y que siga pasando.
   Avisa por Telegram (bot propio del vigilante, aparte del de los leads; Juan, 21/12) SOLO cuando aparece un problema nuevo
   y cuando se arregla, y manda un «todo bien» cada mañana hacia las 8:00 (si no llega, el vigilante o el Mac se han caído).
   Llave del bot: ~/claves-biofy/telegram-vigilante-secretos.json (scripts/guardar-llave-telegram-vigilante.py). Si aún no está,
   usa el bot «Biofy Leads» para no quedarse mudo.
   Si Telegram falla, avisa en la pantalla del Mac. Nunca manda nombres ni teléfonos: solo cifras.
   Uso a mano:  cd ~/biofy-hub && PATH="$HOME/bin:$PATH" node scripts/vigilante.mjs [--seco] [--prueba] [--buenos-dias]
     --seco: revisa y lo enseña en pantalla, sin enviar ni guardar nada.  --prueba: solo envía un mensaje de prueba.
     --buenos-dias: fuerza el mensaje de la mañana.  --rapido: sin la revisión de páginas (para probar lo demás).
   Estado, ajustes y registro en ~/vigilante-hub/ (config.json con el número de chat; estado.json; registro.log). */
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/* Tres modos (Juan, 21/12: «que los bots funcionen en la nube»), en config.json («modo») o en VIG_MODO:
     completo: todo desde el Mac (como se encendió el 21/12).
     nube:     en GitHub (repositorio privado Juan-biofy/vigilante-hub): Hub, QUINIELA, instaladores y META, más los buenos días;
               mira la señal de vida del Mac (variable LATIDO_MAC), que lleva también el estado del respaldo.
     mac:      en el Mac, solo el respaldo del cerebro; deja la señal de vida en GitHub y mira que el vigilante de la nube siga pasando. */
const HOME = process.env.HOME, CASA = process.env.VIG_CASA || HOME + '/vigilante-hub', HUB = process.env.HUB_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_VIG = 'Juan-biofy/vigilante-hub', GHB = existsSync(HOME + '/bin/gh') ? HOME + '/bin/gh' : 'gh';
const ARG = new Set(process.argv.slice(2)), SECO = ARG.has('--seco');
mkdirSync(CASA, { recursive: true });
const lee = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const log = t => { const l = `${new Date().toISOString()} ${t}`; console.log(l); if (!SECO) appendFileSync(CASA + '/registro.log', l + '\n'); };
const CFG = lee(CASA + '/config.json', {}), EST = lee(CASA + '/estado.json', { problemas: {} });
const MODO = process.env.VIG_MODO || CFG.modo || 'completo';
const h = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const espera = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Horas de Madrid ---------- */
const fechaM = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(t));
const minM = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return +p.hour * 60 + +p.minute; };
const enMadrid = (f, hh, mm) => { for (const o of [1, 2]) { const t = Date.parse(`${f}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+0${o}:00`); if (minM(t) === hh * 60 + mm) return t; } return Date.parse(`${f}T${hh}:${mm}:00+01:00`); };
const menosDia = (f, n = 1) => new Date(Date.parse(f + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const diaSem = f => new Date(f + 'T12:00:00Z').getUTCDay();   // 0 domingo … 6 sábado
const corta = f => f.slice(8, 10) + '/' + f.slice(5, 7);
const hES = t => new Date(t).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const AHORA = Date.now(), HOY = fechaM(AHORA);

/* ---------- GitHub (con la sesión de gh del Mac) ---------- */
const gh = (a, crudo) => { const o = execFileSync(GHB, ['api', ...a], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20, timeout: 60000 }); return crudo ? o : JSON.parse(o.toString()); };

/* ---------- 1. Páginas y pruebas por dentro ---------- */
function revision() {
  let out;
  try { out = execFileSync(process.execPath, ['scripts/revision-general.cjs'], { cwd: HUB, env: { ...process.env, PATH: `${HOME}/bin:${process.env.PATH}` }, timeout: 15 * 60000, maxBuffer: 32 << 20 }).toString(); }
  catch (e) { out = String(e.stdout || '') + '\nNO TERMINA: ' + e.message.split('\n')[0]; }
  const mal = out.split('\n').filter(l => /^MAL|NO TERMINA|Error:/.test(l)), fin = out.trim().split('\n').at(-1) || '';
  return { ok: !mal.length && fin.startsWith('Todo carga'), mal, total: (out.match(/^OK /gm) || []).length };
}
async function paginas(P, R) {
  let r = revision();
  if (!r.ok) { log('Revisión con fallos; se repite en 5 minutos'); await espera(5 * 60000); r = revision(); }
  R.paginas = r.ok ? `${r.total} comprobaciones bien` : 'con fallos';
  if (!r.ok) P.push({ k: 'paginas', t: `<b>BIOFY HUB:</b> la revisión de las páginas y las pruebas por dentro falla (dos veces seguidas):\n${h(r.mal.slice(0, 8).map(l => '· ' + l.slice(0, 160)).join('\n') || 'no termina')}${r.mal.length > 8 ? `\n· … y ${r.mal.length - 8} más` : ''}` });
}

/* ---------- 2 y 3. QUINIELA (20:00) y Telegram de instaladores (21:00) ---------- */
// Se mira la última pasada que tocaba (con 45 minutos de margen) y si alguna ejecución de ese día llegó a «Marcar como enviado».
function enviados() {
  const runs = gh(['repos/Juan-biofy/quinielas-datos/actions/runs?per_page=40']).workflow_runs;
  const marca = run => { try { return gh([`repos/Juan-biofy/quinielas-datos/actions/runs/${run.id}/jobs`]).jobs.some(j => (j.steps || []).some(s => s.name === 'Marcar como enviado' && s.conclusion === 'success')); } catch { return false; } };
  return [
    { k: 'quiniela', nombre: 'Aviso de la QUINIELA de las 20:00', wf: 'Avisos de la quiniela', hh: 20, laborable: true, dia: r => fechaM(r.created_at) },
    { k: 'instaladores', nombre: 'Telegram de instaladores de las 21:00', wf: 'Resumen de instaladores', hh: 21, laborable: false, dia: r => fechaM(Date.parse(r.created_at) - 4 * 3600e3) }
  ].map(x => {
    let f = HOY;
    for (let i = 0; i < 6 && (enMadrid(f, x.hh, 45) > AHORA || (x.laborable && [0, 6].includes(diaSem(f)))); i++) f = menosDia(f);
    const deEse = runs.filter(r => r.name === x.wf && x.dia(r) === f && r.status === 'completed');
    return { ...x, f, ok: deEse.some(marca), fallos: deEse.filter(r => r.conclusion === 'failure').length };
  });
}
function automatismos(P, R) {
  for (const x of enviados()) {
    R[x.k] = `${corta(x.f)}: ${x.ok ? 'enviado' : 'NO enviado'}`;
    if (!x.ok) P.push({ k: x.k + ':' + x.f, t: `<b>${x.nombre}:</b> el del ${corta(x.f)} no se ha enviado${x.fallos ? ` (${x.fallos} pasada${x.fallos > 1 ? 's' : ''} con error)` : ''}. Se mira en cron-job.org y en las Actions de <code>quinielas-datos</code>.` });
  }
}

/* ---------- 4. Leads de META y gasto (almacén de TELEOPERADORAS, con la llave del Mac; solo cuenta, no enseña datos) ---------- */
const REPO = 'Juan-biofy/teleoperadoras-datos';
async function meta(P, R) {
  const E = process.env, T = E.TL_AK ? { ak: E.TL_AK } : lee(HOME + '/claves-biofy/teleoperadoras-secretos.json'), M = E.META_TOKEN ? { token: E.META_TOKEN } : lee(HOME + '/claves-biofy/meta-leads-secretos.json');
  if (!T || !M) throw new Error('faltan las llaves de TELEOPERADORAS o de Meta en el Mac');
  const k = await crypto.subtle.importKey('raw', Buffer.from(T.ak, 'base64'), 'AES-GCM', false, ['decrypt']);
  const abre = async raw => { const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, k, raw.subarray(12)); return JSON.parse(new TextDecoder().decode(new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))); };
  const archivo = async p => { let j; try { j = gh([`repos/${REPO}/contents/${p}?ref=main`]); } catch { return null; } return abre(new Uint8Array(gh(['-H', 'Accept: application/vnd.github.raw+json', `repos/${REPO}/git/blobs/${j.sha}`], true))); };
  const cfg = await archivo('cfg/meta.json');
  if (!cfg) { P.push({ k: 'meta-cfg', t: '<b>Leads de META:</b> no se puede abrir la configuración del programa en el almacén.' }); return; }
  const hay = new Set();
  for (let i = 0; i < 3; i++) { const d = menosDia(HOY, i).replace(/-/g, ''); for (const c of ['biofy', 'aquasimply']) { const x = await archivo(`b/meta-${c}-${d}.json`).catch(() => null); (x?.fichas || []).forEach(f => hay.add(String(f.ref || f.id).replace(/^mt/, ''))); } }
  const G = 'https://graph.facebook.com/v26.0/', get = async (r, q) => (await (await fetch(G + r + '?' + new URLSearchParams(q))).json());
  const ac = await get('me/accounts', { fields: 'id,access_token', access_token: M.token });
  if (ac.error) { P.push({ k: 'meta-llave', t: `<b>Leads de META:</b> Meta no contesta (${h(ac.error.message.slice(0, 120))}). Probablemente ha caducado la llave de Meta.` }); return; }
  const pt = Object.fromEntries(ac.data.map(p => [p.id, p.access_token])), inicio = Date.parse(cfg.inicio || '2026-12-10T14:20:17Z');
  const desde = Math.max(inicio, AHORA - 48 * 3600e3), hasta = AHORA - 20 * 60000;
  let n = 0, n24 = 0, faltan = 0, errores = 0;
  for (const f of cfg.forms || []) {
    const j = await get(f.id + '/leads', { access_token: pt[f.page] || M.token, limit: 200, fields: 'id,created_time', filtering: JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: Math.floor(desde / 1000) }]) });
    if (j.error) { errores++; continue; }
    for (const l of j.data || []) { const t = Date.parse(l.created_time.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')); if (t > hasta) continue; n++; if (t > AHORA - 24 * 3600e3) n24++; if (!hay.has(l.id)) faltan++; }
  }
  R.meta = `${n24} leads en 24 h${faltan ? `, ${faltan} sin llegar` : ', todos en TELEOPERADORAS'}`;
  if (faltan) P.push({ k: 'meta-faltan', t: `<b>Leads de META:</b> ${faltan} de los ${n} leads de las últimas 48 horas no han llegado a TELEOPERADORAS. Diagnóstico: <code>meta-leads-worker/diagnostico.mjs</code>.` });
  if (errores) P.push({ k: 'meta-forms', t: `<b>Leads de META:</b> ${errores} formulario${errores > 1 ? 's' : ''} no se ha${errores > 1 ? 'n' : ''} podido leer en Meta.` });
  // Histórico del gasto (se guarda cada mañana a las 6:47)
  const ms = gh([`repos/${REPO}/contents/meta?ref=main`]).filter(f => /^gasto-\d{4}-\d\d\.json$/.test(f.name)).map(f => f.name).sort();
  const g = ms.length ? await archivo('meta/' + ms.at(-1)) : null;
  R.gasto = g ? `guardado ${hES(g.t)}` : 'sin datos';
  if (!g || AHORA - Date.parse(g.t) > 26 * 3600e3) P.push({ k: 'meta-gasto', t: `<b>Gasto de Meta (DASHBOARD):</b> no se guarda desde ${g ? hES(g.t) : '¿?'}. Comprobación: <code>meta-gasto-comprueba.mjs</code>.` });
}

/* ---------- 5. Respaldo del cerebro ---------- */
function respaldo(P, R) {
  const e = lee(HOME + '/respaldo-cerebro/estado.json', null);
  if (!e) { P.push({ k: 'respaldo', t: '<b>Respaldo del cerebro:</b> no se puede leer su estado.' }); return; }
  const pasada = Date.parse((e.ultima_pasada || '').replace(' ', 'T') + ':00');   // hora del Mac (sin zona = hora local)
  R.respaldo = `última subida ${e.ultima_subida || '¿?'}`;
  if (e.ultimo_freno) P.push({ k: 'respaldo-freno', t: `<b>Respaldo del cerebro:</b> frenado desde ${h(e.ultimo_freno)}. ${h(String(e.motivo_freno || '').slice(0, 200))}` });
  if (!(AHORA - pasada < 2 * 3600e3)) P.push({ k: 'respaldo-parado', t: `<b>Respaldo del cerebro:</b> no pasa desde ${h(e.ultima_pasada || '¿?')} (debería pasar cada 10 minutos).` });
}

/* ---------- 6. Vigilancia cruzada entre la nube y el Mac ---------- */
// Nube: la señal de vida del Mac (variable LATIDO_MAC del repositorio, que pone el Mac cada 3 horas con el estado del respaldo).
function latidoMac(P, R) {
  let l = null; try { l = JSON.parse(process.env.LATIDO_MAC || 'null'); } catch {}
  if (!l || !l.t) { R.mac = 'sin señal'; P.push({ k: 'mac', t: '<b>Mac de la oficina:</b> no hay señal de vida. Puede estar apagado o dormido (respaldo del cerebro y teletrabajo parados).' }); return; }
  R.mac = `señal ${hES(l.t)}`; R.respaldo = l.respaldo || '¿?';
  if (AHORA - Date.parse(l.t) > 7 * 3600e3) P.push({ k: 'mac', t: `<b>Mac de la oficina:</b> sin señal de vida desde ${hES(l.t)}. Puede estar apagado o dormido (respaldo del cerebro y teletrabajo parados).` });
  // Los fallos del respaldo los avisa el propio Mac: aquí solo se cuentan en los buenos días (para no avisar dos veces).
}
// Mac: deja su señal de vida en GitHub y mira que el vigilante de la nube haya pasado bien en las últimas 7 horas.
function nubeViva(P, R, problemasMac) {
  try { if (SECO) throw new Error('en seco no se envía'); execFileSync(GHB, ['variable', 'set', 'LATIDO_MAC', '-R', REPO_VIG, '--body', JSON.stringify({ t: new Date().toISOString(), respaldo: R.respaldo, problemas: problemasMac })], { stdio: 'ignore', timeout: 60000 }); R.latido = 'enviado'; }
  catch (e) { R.latido = 'no se pudo'; P.push({ k: 'latido', t: '<b>Vigilante del Mac:</b> no puede dejar su señal de vida en GitHub (¿sesión de gh caducada?).' }); }
  const r = gh([`repos/${REPO_VIG}/actions/runs?per_page=10&status=success`]).workflow_runs || [], ult = r.length ? Date.parse(r[0].updated_at) : 0;
  R.nube = ult ? `última pasada bien ${hES(ult)}` : 'sin pasadas';
  if (AHORA - ult > 7 * 3600e3) P.push({ k: 'nube', t: `<b>Vigilante de la nube:</b> no pasa bien desde ${ult ? hES(ult) : '¿?'}. Se mira en las Actions de <code>${REPO_VIG}</code> y en cron-job.org.` });
}

/* ---------- Telegram ---------- */
async function telegram(txt) {
  if (SECO) { console.log('\n--- MENSAJE (no se envía) ---\n' + txt.replace(/<[^>]+>/g, '') + '\n'); return; }
  const tok = process.env.TG_TOKEN || lee(HOME + '/claves-biofy/telegram-vigilante-secretos.json', {}).token || lee(HOME + '/claves-biofy/telegram-leads-secretos.json', {}).token;
  const chat = process.env.TG_CHAT || CFG.chat;
  try {
    if (!tok || !chat) throw new Error('falta la llave del bot o el número de chat (config.json)');
    const r = await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: txt.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true }) });
    if (!r.ok) throw new Error('Telegram contesta ' + r.status);
    log('Telegram enviado: ' + txt.split('\n')[0].replace(/<[^>]+>/g, ''));
  } catch (e) {
    log('NO SE PUDO ENVIAR EL TELEGRAM: ' + e.message);
    try { execFileSync('/usr/bin/osascript', ['-e', `display notification "No puede enviar el Telegram: ${e.message.replace(/"/g, '')}" with title "Vigilante del Hub"`]); } catch {}
  }
}

/* ---------- Pasada ---------- */
const P = [], R = {};
if (ARG.has('--prueba')) { await telegram('🛡️ <b>Vigilante del Hub</b>: mensaje de prueba. Por aquí te avisaré si algo del Hub deja de funcionar, y cada mañana te diré si todo va bien.'); process.exit(0); }
log(`Pasada del vigilante (modo ${MODO})`);
const hub = [['las páginas del Hub', () => ARG.has('--rapido') ? (R.paginas = 'sin revisar (--rapido)') : paginas(P, R)], ['la QUINIELA y los instaladores', () => automatismos(P, R)], ['los leads de META', () => meta(P, R)]];
const pasos = MODO === 'nube' ? [...hub, ['el Mac', () => latidoMac(P, R)]]
  : MODO === 'mac' ? [['el respaldo del cerebro', () => respaldo(P, R)], ['el vigilante de la nube', () => nubeViva(P, R, P.length)]]
  : [...hub, ['el respaldo del cerebro', () => respaldo(P, R)]];
for (const [nombre, fn] of pasos) {
  try { await fn(); } catch (e) { P.push({ k: 'vig-' + nombre, t: `<b>Vigilante:</b> no he podido revisar ${nombre} (${h(String(e.message).split('\n')[0].slice(0, 160))}).` }); }
}
const antes = EST.problemas || {}, ahora = Object.fromEntries(P.map(p => [p.k, { t: p.t, desde: antes[p.k]?.desde || new Date().toISOString() }]));
const nuevos = P.filter(p => !antes[p.k]), arreglados = Object.keys(antes).filter(k => !ahora[k]);
log(`Problemas: ${P.length} (${nuevos.length} nuevos, ${arreglados.length} arreglados) · ${JSON.stringify(R)}`);

if (nuevos.length) await telegram(`⚠️ <b>Vigilante del Hub: algo no va bien</b>\n\n${P.map(p => (antes[p.k] ? '' : '🆕 ') + p.t).join('\n\n')}\n\nDile a Claude: «el vigilante ha avisado».`);
if (arreglados.length) await telegram(`✅ <b>Vigilante del Hub: ya va bien</b>\n\n${[...new Set(arreglados.map(k => '· ' + ((antes[k].t.match(/<b>(.*?)<\/b>/) || [])[1] || k).replace(/:$/, '')))].join('\n')}`);
const manana = MODO !== 'mac' && minM(AHORA) >= 7 * 60 + 50 && minM(AHORA) < 12 * 60 && EST.buenosDias !== HOY;
if (manana || ARG.has('--buenos-dias')) {
  const linea = [`· Páginas y pruebas: ${R.paginas || '¿?'}`, `· QUINIELA: ${R.quiniela || '¿?'}`, `· Instaladores: ${R.instaladores || '¿?'}`, `· META: ${R.meta || '¿?'}`, `· Gasto de Meta: ${R.gasto || '¿?'}`, `· Respaldo del cerebro: ${R.respaldo || '¿?'}`, ...(MODO === 'nube' ? [`· Mac de la oficina: ${R.mac || '¿?'}`] : [])].join('\n');
  await telegram(P.length ? `🛡️ <b>Buenos días. El vigilante sigue en marcha, pero hay ${P.length} cosa${P.length > 1 ? 's' : ''} que no va${P.length > 1 ? 'n' : ''} bien:</b>\n\n${P.map(p => p.t).join('\n\n')}\n\n${linea}` : `☀️ <b>Buenos días: todo el Hub va bien.</b>\n\n${linea}\n\nSi alguna mañana no llega este mensaje, el vigilante o el Mac se han parado.`);
  if (!SECO) EST.buenosDias = HOY;
}
if (!SECO) writeFileSync(CASA + '/estado.json', JSON.stringify({ ...EST, problemas: ahora, ultima: new Date().toISOString(), resumen: R }, null, 1));
