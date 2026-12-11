// META · histórico de las campañas para el DASHBOARD (Juan, 11/12/2026: «para no perder datos»).
// Baja de Meta, por día y por anuncio, el gasto, las impresiones, los clics y los leads de las dos cuentas
// (BIOFY y Aquasimply) y los guarda, cifrados con la llave de administrar de TELEOPERADORAS, en el almacén privado
// Juan-biofy/teleoperadoras-datos, un archivo por mes: meta/gasto-AAAA-MM.json. Meta solo guarda 37 meses; aquí no se pierde.
// Solo cifras de campañas: ningún dato de clientes. Lo de cada día lo hace el programa de Cloudflare (meta-leads-worker).
//   cd ~/biofy-hub/scripts && PATH="$HOME/bin:$PATH" node meta-gasto-historico.mjs [AAAA-MM-DD desde] [AAAA-MM-DD hasta] [--prueba]
// Con --prueba no guarda nada: solo cuenta.
import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import { CUENTAS, COLS, bajaGasto, mezcla } from './meta-gasto-comun.mjs';
const REPO = 'Juan-biofy/teleoperadoras-datos', HOME = process.env.HOME, prueba = process.argv.includes('--prueba');
const [desde = '2025-01-01', hasta = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const TOK = JSON.parse(readFileSync(HOME + '/claves-biofy/meta-leads-secretos.json')).token;
const T = JSON.parse(readFileSync(HOME + '/claves-biofy/teleoperadoras-secretos.json'));
const k = await crypto.subtle.importKey('raw', Buffer.from(T.ak, 'base64'), 'AES-GCM', false, ['encrypt', 'decrypt']);
const flujo = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
const cierra = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), z = await flujo(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('gzip')), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, z)), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return r; };
const abre = async raw => { const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, k, raw.subarray(12)); return JSON.parse(new TextDecoder().decode(await flujo(new Uint8Array(z), new DecompressionStream('gzip')))); };
const gh = (a, input) => execFileSync('gh', ['api', ...a], { input, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
async function lee(p) {
  let sha; try { sha = JSON.parse(gh([`repos/${REPO}/contents/${p}?ref=main`])).sha; } catch (e) { if (/404|Not Found/.test(String(e.stderr || e.message))) return { sha: null, dato: null }; throw e; }
  return { sha, dato: await abre(new Uint8Array(gh(['-H', 'Accept: application/vnd.github.raw+json', `repos/${REPO}/git/blobs/${sha}`]))) };
}
async function escribe(p, dato, sha) {
  const body = JSON.stringify({ message: '·', branch: 'main', content: Buffer.from(await cierra(dato)).toString('base64'), ...(sha ? { sha } : {}) });
  gh(['-X', 'PUT', `repos/${REPO}/contents/${p}`, '--input', '-'], body);
}

// Mes a mes, para que cada petición a Meta sea pequeña
const meses = []; for (let d = new Date(desde.slice(0, 7) + '-01T00:00:00Z'); d.toISOString().slice(0, 10) <= hasta; d.setUTCMonth(d.getUTCMonth() + 1)) meses.push(d.toISOString().slice(0, 7));
let total = { filas: 0, gasto: 0, leads: 0 };
for (const mes of meses) {
  const ini = mes + '-01' < desde ? desde : mes + '-01';
  const fin = (() => { const f = new Date(mes + '-01T00:00:00Z'); f.setUTCMonth(f.getUTCMonth() + 1); f.setUTCDate(0); const s = f.toISOString().slice(0, 10); return s > hasta ? hasta : s; })();
  const nuevas = [];
  for (const c of CUENTAS) nuevas.push(...await bajaGasto(TOK, c, ini, fin));
  const g = nuevas.reduce((s, f) => s + f[COLS.indexOf('gasto')], 0), l = nuevas.reduce((s, f) => s + f[COLS.indexOf('leads')], 0);
  total.filas += nuevas.length; total.gasto += g; total.leads += l;
  const p = `meta/gasto-${mes}.json`;
  if (prueba) { console.log(`${mes}: ${nuevas.length} filas · ${g.toFixed(2)} € · ${l} leads (prueba, sin guardar)`); continue; }
  // Si el programa de los leads escribe a la vez, GitHub da «is at … but expected …» (11/12): se vuelve a leer y se reintenta
  for (let i = 0; ; i++) {
    const x = await lee(p);
    try { await escribe(p, mezcla(x.dato, nuevas, ini, fin, CUENTAS.map(c => c.nombre)), x.sha); break; }
    catch (e) { const m = String(e.stderr || e.message); if (i < 4 && /but expected|409|422|sha/i.test(m)) { await new Promise(ok => setTimeout(ok, 2e3 * (i + 1))); continue; } throw new Error('No se pudo guardar ' + p + ': ' + m.slice(0, 200)); }
  }
  console.log(`${mes}: ${nuevas.length} filas · ${g.toFixed(2)} € · ${l} leads · guardado`);
}
console.log(`TOTAL ${desde} → ${hasta}: ${total.filas} filas · ${total.gasto.toFixed(2)} € · ${total.leads} leads`);
