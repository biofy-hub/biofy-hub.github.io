// TELEOPERADORAS: carga las rutas (del Excel de rutas comerciales) en su almacén, cifradas. Uso: node scripts/teleop-rutas.mjs rutas.json
// Si ya hay rutas, no las pisa (Miriam puede haber avanzado), salvo con --pisar.
import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { gzipSync } from 'node:zlib'; import { webcrypto as c, randomBytes } from 'node:crypto';
const T = JSON.parse(readFileSync('/Users/diseno/claves-biofy/teleoperadoras-secretos.json')), R = JSON.parse(readFileSync(process.argv[2])), P = `repos/${T.owner}/${T.repo}/contents/cfg/ruta.json`;
const rutas = R.map(r => ({ n: r.n, c: r.c, p: r.p.map(([cp, n, e, p1, p2, ced, tra, obs]) => ({ cp, n: n.replace('Cordoba', 'Córdoba'), e, p1, p2, ced, tra, obs, ok: /COMPLETADA/.test(obs) })) }));
let u = ['', 0, 0]; rutas.forEach((r, i) => r.p.forEach((p, j) => { if (p.tra && p.tra >= u[0]) u = [p.tra, i, j]; }));
let sha = null; try { sha = JSON.parse(execFileSync('gh', ['api', P], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).sha; } catch (e) {}
if (sha && !process.argv.includes('--pisar')) { console.log('Ya hay rutas cargadas: no se pisan.'); process.exit(0); }
const iv = randomBytes(12), k = await c.subtle.importKey('raw', Buffer.from(T.ak, 'base64'), 'AES-GCM', false, ['encrypt']), x = Buffer.concat([iv, Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv }, k, gzipSync(JSON.stringify({ rutas, aq: { r: u[1], p: u[2] } }))))]);
execFileSync('gh', ['api', '-X', 'PUT', P, '--input', '-'], { input: JSON.stringify({ message: '·', content: x.toString('base64'), ...(sha ? { sha } : {}) }), stdio: ['pipe', 'ignore', 'inherit'] });
console.log(`Rutas cargadas: ${rutas.length}. Estamos en ${rutas[u[1]].n}, ${rutas[u[1]].p[u[2]].n}.`);
