/* Resumen diario de los instaladores por Telegram (Juan, 30/11/2026): todos los días a las 21:00, para José Luis.
   Este archivo es el original. Se ejecuta en GitHub (Juan-biofy/quinielas-datos) copiado DENTRO de .github/workflows/instaladores.yml:
   va ahí, y no en un archivo suelto, porque la llave del almacén (que lleva cada persona de QUINIELAS) no puede cambiar los workflows.
   Se copia con scripts/monta-telegram.mjs. Lee las quinielas con la llave del equipo Instaladores: no puede abrir las de otros equipos.
   No escribe en el registro de GitHub ningún dato de las quinielas. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const u8 = s => new Uint8Array(Buffer.from(s, 'base64'));
export const esInst = q => q.equipo === 'Instaladores' || /Instalador/i.test(q.tipo || '');
export async function abre(env, jwk) {
  if (!env.e) return null;
  try {
    const ec = { name: 'ECDH', namedCurve: 'P-256' };
    const priv = await crypto.subtle.importKey('jwk', jwk, ec, false, ['deriveKey']), pub = await crypto.subtle.importKey('jwk', env.e.epk, ec, false, []);
    const ke = await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const k = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(env.e.i) }, ke, u8(env.e.c));
    const aes = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(env.i) }, aes, u8(env.c))));
  } catch (e) { return null; }
}

const sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
// Observaciones (texto libre): se tapan teléfonos, DNI, IBAN, correos y el nombre del cliente. El pueblo sí va, como en el mensaje de WhatsApp.
export function tapa(obs, v = {}) {
  const t = String(obs || '').replace(/\s+/g, ' ').trim()
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]')
    .replace(/\bES\d{2}(?:[ -]?\d{4}){5}\b/gi, '[IBAN]')
    .replace(/\b(?:\d{8}|[XYZ]\d{7})[ -]?[A-Z]\b/gi, '[DNI]')
    .replace(/(?:\+?34[ .-]?)?\b[6789](?:[ .-]?\d){8}\b/g, '[teléfono]');
  const datos = new Set(String(v.cliente || '').split(/\s+/).map(x => sinTildes(x).toLowerCase()).filter(x => x.length > 3));
  return t.split(/([^\p{L}]+)/u).map(x => datos.has(sinTildes(x).toLowerCase()) ? '[cliente]' : x).join('');
}

const titulo = s => String(s || '').toLocaleLowerCase('es').replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('es'));
const RES = { hecha: { 'Instalación': 'realizada', Mantenimiento: 'realizado', Incidencia: 'resuelta', Recogida: 'hecha' }, nulo: { Mantenimiento: 'nulo' }, pte: {} };
// Resumen completo (Juan, 30/11: «pon todo»): un bloque por instalador, con la base del mensaje de WhatsApp
const num = x => { const n = parseFloat(String(x || '').replace(/\./g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const euros = n => { const [e, d] = n.toFixed(2).split('.'); return e.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d + ' €'; };
const mant = m => ({ 9: 'Ozono ', '15,95': 'Ósmosis ', '24,95': 'Combo ' }[m] || '') + m + ' €';
const ESTM = { act: 'activado', int: 'interrumpido', nulo: 'nulo' };
function numeros(vs) {
  const n = fn => vs.filter(fn).length, L = [], imp = {}, ap = {};
  const tipo = (t, e, r) => `${e} ${t}: [${n(v => v.trabajo === r && v.resultado === 'hecha')}]`;
  vs.forEach(v => { if (v.ventaMant && v.mantImporte && v.mantEstado === 'act') imp[v.mantImporte] = (imp[v.mantImporte] || 0) + 1; (v.articulos || []).forEach(a => { if (a.nombre) ap[a.nombre] = (ap[a.nombre] || 0) + 1; }); });
  L.push(`📋 Visitas: [${vs.length}]`, tipo('Instalaciones realizadas', '🏠', 'Instalación'), tipo('Mantenimientos realizados', '🧰', 'Mantenimiento'), tipo('Incidencias resueltas', '🛠️', 'Incidencia'), tipo('Recogidas', '📥', 'Recogida'));
  L.push(`❌ Nulas: [${n(v => v.resultado === 'nulo')}]`, `⏳ Pendientes: [${n(v => v.resultado === 'pte')}]`);
  L.push(`🔧 Mantenimientos vendidos (activados): [${n(v => v.ventaMant && v.mantEstado === 'act')}]` + (Object.keys(imp).length ? ' ' + Object.entries(imp).map(([k, c]) => `${c} de ${mant(k)}`).join(', ') : ''));
  const pc = n(v => v.ventaMant && !ESTM[v.mantEstado]), no = n(v => v.ventaMant && ['int', 'nulo'].includes(v.mantEstado));   // solo suman los activados (Juan, 01/12 y 02/12)
  if (pc) L.push(`🕓 Por confirmar: [${pc}]`); if (no) L.push(`🚫 Nulos o interrumpidos: [${no}]`);
  if (Object.keys(ap).length) L.push('📦 Dispositivos: ' + Object.entries(ap).map(([k, c]) => k + (c > 1 ? ' ×' + c : '')).join(', '));
  const total = vs.reduce((t, v) => t + num(v.importe), 0), cuota = vs.reduce((t, v) => t + num(v.cuota1), 0);
  if (total) L.push('💶 Importe total: ' + euros(total)); if (cuota) L.push('💶 1.ª cuota: ' + euros(cuota));
  return L;
}
export function bloques(qs, fecha, lista) {
  const f = fecha.slice(8) + '/' + fecha.slice(5, 7), finde = [0, 6].includes(new Date(fecha + 'T12:00:00Z').getUTCDay());
  qs = qs.filter(q => q && esInst(q) && q.fecha === fecha && (q.visitas.length || q.firmada)).sort((a, b) => a.comercial.localeCompare(b.comercial, 'es'));
  const out = qs.map(q => {
    const L = ['👷 ' + titulo(q.comercial) + (q.delegacion ? ` (${q.delegacion})` : '') + (q.firmada ? '' : ' · SIN FIRMAR'), '📅 Fecha: ' + f];
    if (q.ruta) L.push('🚐 Ruta: ' + titulo(q.ruta));
    if (!q.visitas.length) return L.concat('Sin visitas').join('\n');
    L.push(...numeros(q.visitas), '📝 Observaciones:');
    for (const v of q.visitas) {
      const arts = (v.articulos || []).filter(a => a.nombre).map(a => a.nombre + (a.entrega ? ' (entregado)' : '')), r = (RES[v.resultado] || {})[v.trabajo] || { hecha: 'realizada', nulo: 'nula', pte: 'pendiente' }[v.resultado] || '';
      const extra = [v.ventaMant && 'vende mantenimiento' + (v.mantImporte ? ` ${mant(v.mantImporte)}` : '') + ` (${ESTM[v.mantEstado] || 'por confirmar'})`, num(v.importe) && 'importe ' + euros(num(v.importe)), num(v.cuota1) && '1.ª cuota ' + euros(num(v.cuota1)), v.cobro && 'cobro: ' + v.cobro, v.obs && tapa(v.obs, v)].filter(Boolean);
      L.push(`1 ${v.trabajo || 'visita'} ${r}${v.trabajo === 'Recogida' && v.recogido ? ' (recoge ' + v.recogido + ')' : ''}${arts.length ? ': ' + arts.join(', ') : ''}${v.poblacion ? ` (${titulo(v.poblacion)})` : ''}${extra.length ? ' · ' + extra.join(' · ') : ''}`);
    }
    return L.join('\n');
  });
  if (qs.length > 1) out.push(['📊 TOTAL DEL DÍA', ...numeros(qs.flatMap(q => q.visitas))].join('\n'));
  const faltan = lista.filter(x => !qs.some(q => q.carpeta === x.carpeta));
  if (faltan.length && !(finde && !qs.length)) out.push('⚠️ No han rellenado hoy su quiniela:\n' + faltan.map(x => '• ' + titulo(x.nombre)).join('\n'));
  if (!out.length) out.push(`📅 ${f}: hoy no hay quinielas de instaladores.`);
  return out;
}
// Telegram admite 4096 letras por mensaje
export function mensajes(bs) { const m = []; for (const b of bs) { const u = m[m.length - 1]; if (u && u.length + b.length + 2 < 3900) m[m.length - 1] = u + '\n\n' + b; else for (let i = 0; i < b.length; i += 3900) m.push(b.slice(i, i + 3900)); } return m; }
// GitHub va en hora UTC y puede retrasarse: se lanza a las 19 y a las 20 UTC y solo sirve la pasada que corresponde a las 21:00 de Madrid.
// Se mira qué pasada es, no la hora a la que arranca: así un retraso no la pierde ni la repite.
export function toca(cron, ahora) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ahora)).map(x => [x.type, x.value]));
  const dif = (+p.hour - new Date(ahora).getUTCHours() + 24) % 24;
  return +cron.split(' ')[1] + dif === 21;
}
// Día de la pasada: el de su hora prevista (la última vez que tocaba), aunque GitHub la lance muchas horas tarde (el 01/12 llegó 13 h después)
export function prevista(cron, ahora) { const d = new Date(ahora); d.setUTCHours(+cron.split(' ')[1], 0, 0, 0); if (+d > ahora) d.setUTCDate(d.getUTCDate() - 1); return +d; }
export const diaDe = ahora => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(ahora - 4 * 3600e3));   // aunque arranque pasada la medianoche

export async function main(E) {
  const tg = async (metodo, cuerpo) => {
    const r = await fetch(`https://api.telegram.org/bot${E.TELEGRAM_TOKEN}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}) }).catch(() => null);
    if (!r || !r.ok) throw new Error('Telegram no responde bien: ' + (r ? r.status : 'sin conexión'));
    return (await r.json()).result;
  };
  if (!E.TELEGRAM_TOKEN) return console.log('Falta el bot: todavía no se envía nada.');
  if (E.MODO === 'quien') {
    const l = await tg('getUpdates'); const vistos = new Map(l.map(x => x.message && x.message.chat).filter(Boolean).map(c => [c.id, c]));
    if (!vistos.size) console.log('Nadie ha escrito todavía al bot (o hace más de 24 horas).');
    for (const c of vistos.values()) console.log('Número:', c.id, '· Nombre:', c.first_name || c.title || '');
    return;
  }
  if (!E.TELEGRAM_CHAT) return console.log('Falta el número de chat de José Luis: todavía no se envía nada.');
  const chats = E.TELEGRAM_CHAT.split(',').map(x => x.trim()).filter(Boolean);   // una o varias personas
  const envia = async text => { let mal = 0; for (const chat_id of chats) await tg('sendMessage', { chat_id, text }).catch(() => mal++); if (mal) throw new Error(`No ha llegado a ${mal} de ${chats.length}`); };
  if (E.MODO === 'prueba') { await envia( '✅ Prueba del Biofy Hub: aquí llegará cada día a las 21:00 el resumen de los instaladores.'); return console.log('Prueba enviada.'); }
  if (!E.MODO && !toca(E.CRON || '', prevista(E.CRON || '0 20', Date.now()))) return console.log('Esta pasada no es la de las 21:00 de Madrid.');
  const fecha = E.MODO ? diaDe(Date.now()) : diaDe(prevista(E.CRON, Date.now())), qs = [];
  for (const c of existsSync('q') ? readdirSync('q') : []) {
    const r = `q/${c}/${fecha}.json`; if (!existsSync(r)) continue;
    const q = await abre(JSON.parse(readFileSync(r, 'utf8')), JSON.parse(E.INST_PRIV)); if (q) qs.push({ ...q, carpeta: c });
  }
  const ms = mensajes(bloques(qs, fecha, JSON.parse(E.INST_LISTA)));
  let fallo = null;
  for (const text of ms) await envia(text).catch(e => { fallo = e; });
  if (fallo) throw fallo;
  console.log('Resumen enviado.');
}
if (process.env.RESUMEN === 'si') main(process.env).catch(e => { console.log(e.message); process.exit(1); });
