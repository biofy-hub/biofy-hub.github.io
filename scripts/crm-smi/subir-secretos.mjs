// Sube a Cloudflare («biofy-crm») las llaves del CRM sin enseñarlas en pantalla (Juan, 14/12/2026).
// Lee ~/claves-biofy/crm-secretos.json (usuario técnico, guardado por Juan con guardar-llave-crm.py). Si no hay «hubClave», la crea
// (la llave que el Hub enseña al programa en cada petición) y la guarda en el mismo archivo. Uso: node subir-secretos.mjs
import { readFileSync, writeFileSync, chmodSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { randomBytes } from 'node:crypto';
const F = '/Users/diseno/claves-biofy/crm-secretos.json', s = JSON.parse(readFileSync(F, 'utf8'));
if (!s.login || !s.password) { console.log('Falta el usuario técnico del CRM: lanza antes guardar-llave-crm.py.'); process.exit(1); }
if (!s.hubClave) { s.hubClave = randomBytes(32).toString('base64url'); writeFileSync(F, JSON.stringify(s, null, 1)); chmodSync(F, 0o600); console.log('Llave del Hub creada y guardada en el Mac.'); }
for (const [n, v] of [['CRM_LOGIN', s.login], ['CRM_PASSWORD', s.password], ['HUB_CLAVE', s.hubClave]]) {
  execFileSync('npx', ['-y', 'wrangler@3.114.0', 'secret', 'put', n], { cwd: new URL('.', import.meta.url).pathname, input: v, stdio: ['pipe', 'ignore', 'pipe'] });
  console.log('Secreto subido:', n);
}
