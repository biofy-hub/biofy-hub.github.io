/* Resumen diario de los instaladores (Juan, 30/11/2026), para mandarlo a Telegram.
   POR AHORA SOLO ENSEÑA EL TEXTO: no envía nada. El envío se añade cuando Juan decida el bot, quién lo recibe y la hora.
   El resumen no lleva nombre ni población de los clientes, y tapa teléfonos, DNI, IBAN y correos que haya en las observaciones.
   Uso: node scripts/resumen-instaladores.mjs --quinielas <secretos.json> [--fecha AAAA-MM-DD] */
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const u8 = s => new Uint8Array(Buffer.from(s, 'base64'));
export const esInst = q => q.equipo === 'Instaladores' || /Instalador/i.test(q.tipo || '');

// Abre una quiniela con la llave privada (la misma que usan los administradores en el Hub)
export async function abre(env, jwkPriv) {
  const ec = { name: 'ECDH', namedCurve: 'P-256' };
  const priv = await crypto.subtle.importKey('jwk', jwkPriv, ec, false, ['deriveKey']);
  const pub = await crypto.subtle.importKey('jwk', env.j.epk, ec, false, []);
  const kj = await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const k = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(env.j.i) }, kj, u8(env.j.c));
  const aes = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(env.i) }, aes, u8(env.c))));
}

const sinTildes = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const palabra = p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Las observaciones son texto libre: se tapa lo que parezca un dato de cliente y las palabras de su nombre y población
export function tapa(obs, v = {}) {
  let t = String(obs || '').replace(/\s+/g, ' ').trim()
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]')
    .replace(/\bES\d{2}(?:[ -]?\d{4}){5}\b/gi, '[IBAN]')
    .replace(/\b(?:\d{8}|[XYZ]\d{7})[ -]?[A-Z]\b/gi, '[DNI]')
    .replace(/(?:\+?34[ .-]?)?\b[6789](?:[ .-]?\d){8}\b/g, '[teléfono]');
  const datos = new Set(`${v.cliente || ''} ${v.poblacion || ''}`.split(/\s+/).map(sinTildes).filter(x => x.length > 2).map(x => x.toLowerCase()));
  return t.split(/(\s+|[.,;:()/]+)/).map(x => datos.has(sinTildes(x).toLowerCase()) ? '[cliente]' : x).join('');
}

export function resume(quinielas, fecha) {
  const dia = new Date(fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const qs = quinielas.filter(q => q && esInst(q) && q.fecha === fecha).sort((a, b) => a.comercial.localeCompare(b.comercial, 'es'));
  const L = ['🔧 Instaladores · ' + dia, ''];
  if (!qs.length) return L.concat('Ningún instalador ha registrado su quiniela.').join('\n');
  const n = (vs, f) => vs.filter(f).length;
  const cuenta = vs => {
    const mant = ['15,95', '24,95'].map(i => [i, n(vs, v => v.ventaMant && v.mantImporte === i)]).filter(x => x[1]).map(([i, c]) => `${c} de ${i} €`);
    return `${vs.length} visitas · ${n(vs, v => v.resultado === 'hecha')} realizadas · ${n(vs, v => v.resultado === 'nulo')} nulas · ${n(vs, v => v.resultado === 'pte')} pendientes · ${n(vs, v => v.demo)} demos · ${n(vs, v => v.ventaMant)} ventas de mantenimiento${mant.length ? ' (' + mant.join(', ') + ')' : ''}`;
  };
  for (const q of qs) {
    L.push(q.comercial + (q.firmada ? '' : ' (sin firmar)'), cuenta(q.visitas));
    const ap = {}; q.visitas.forEach(v => (v.articulos || []).forEach(a => { if (a.nombre) ap[a.nombre] = (ap[a.nombre] || 0) + 1; }));
    if (Object.keys(ap).length) L.push('Dispositivos: ' + Object.entries(ap).map(([k, c]) => k + (c > 1 ? ' ×' + c : '')).join(', '));
    q.visitas.forEach((v, i) => { if (v.obs) L.push(`– Visita ${i + 1} (${v.trabajo || 'sin tipo'}): ${tapa(v.obs, v)}`); });
    L.push('');
  }
  L.push('TOTAL: ' + cuenta(qs.flatMap(q => q.visitas)));
  return L.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
  const S = JSON.parse(readFileSync(arg('quinielas'), 'utf8'));
  const fecha = arg('fecha') || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
  const H = { Authorization: 'Bearer ' + S.token, Accept: 'application/vnd.github+json' }, API = `https://api.github.com/repos/${S.owner}/${S.repo}`;
  const lee = async u => { const r = await fetch(API + u, { headers: H }); if (!r.ok) throw new Error('GitHub no deja leer (' + r.status + ')'); return r.json(); };
  const rutas = (await lee('/git/trees/HEAD?recursive=1')).tree.map(x => x.path).filter(p => new RegExp(`^q/[0-9a-f]+/${palabra(fecha)}\\.json$`).test(p));
  const qs = [];
  for (const p of rutas) qs.push(await abre(JSON.parse(Buffer.from((await lee('/contents/' + p)).content, 'base64').toString()), S.priv));
  console.log(resume(qs, fecha));
}
