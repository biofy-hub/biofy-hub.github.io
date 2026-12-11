// Diagnóstico de los leads de Meta → TELEOPERADORAS (aprendido del fallo del 10/12/2026, noche).
// Se lanza desde el Mac cuando llegue un aviso «Leads de Meta: no están entrando»:
//   cd ~/biofy-hub/scripts/meta-leads-worker && PATH="$HOME/bin:$PATH" node diagnostico.mjs [AAAAMMDD]
// Solo lee. Enseña horas y recuentos, nunca nombres ni teléfonos.
//   1. Estado del fallo que guarda el programa en Cloudflare (desde cuándo, cuántas pasadas, el detalle).
//   2. Últimas escrituras del programa en el almacén (GitHub).
//   3. Si los archivos del programa abren con la llave del Mac, leídos crudos y también por la vía «content»
//      (el 10/12 GitHub devolvía el «content» convertido como texto; si esa vía falla y la cruda no, es eso otra vez).
//   4. Leads del día en Meta comparados con los que hay en TELEOPERADORAS.
import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const REPO = 'Juan-biofy/teleoperadoras-datos', HOME = process.env.HOME;
const dia = process.argv[2] || new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).replace(/-/g, '');
const T = JSON.parse(readFileSync(HOME + '/claves-biofy/teleoperadoras-secretos.json')), M = JSON.parse(readFileSync(HOME + '/claves-biofy/meta-leads-secretos.json'));
const k = await crypto.subtle.importKey('raw', Buffer.from(T.ak, 'base64'), 'AES-GCM', false, ['decrypt']);
const gh = a => JSON.parse(execFileSync('gh', ['api', ...a], { stdio: ['ignore', 'pipe', 'ignore'] }));
const hES = t => new Date(t).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const abre = async raw => { const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, k, raw.subarray(12)); return JSON.parse(new TextDecoder().decode(new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))); };

console.log('1) ESTADO DEL FALLO (Cloudflare)');
// wrangler 3 lee el KV de Cloudflare sin «--remote» (esa opción no existe en la 3; comprobado el 11/12)
try { const ks = JSON.parse(execFileSync('npx', ['-y', 'wrangler@3.114.0', 'kv', 'key', 'list', '--binding', 'ESTADO'], { cwd: new URL('.', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  if (!ks.some(k => k.name === 'fallo')) console.log('   Sin fallo: la última pasada fue bien.');
  else { const x = JSON.parse(execFileSync('npx', ['-y', 'wrangler@3.114.0', 'kv', 'key', 'get', 'fallo', '--binding', 'ESTADO'], { cwd: new URL('.', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
    console.log(`   FALLANDO desde ${hES(x.desde)} · ${x.n} pasadas · último aviso ${hES(x.ult)}\n   Detalle: ${x.msg}`); }
} catch { console.log('   No se ha podido leer Cloudflare (¿sesión de wrangler caducada? «npx wrangler@3.114.0 login»).'); }

console.log('\n2) ÚLTIMAS ESCRITURAS EN EL ALMACÉN');
for (const c of gh([`repos/${REPO}/commits?per_page=8`])) { const d = gh([`repos/${REPO}/commits/${c.sha}`]); console.log('   ', hES(c.commit.author.date), '·', d.files.map(f => f.filename).join(', ')); }

console.log('\n3) ¿ABREN LOS ARCHIVOS DEL PROGRAMA?');
const hay = new Set(); let cfg = null;
for (const p of ['cfg/meta.json', `b/meta-biofy-${dia}.json`, `b/meta-aquasimply-${dia}.json`]) {
  let j; try { j = gh([`repos/${REPO}/contents/${p}`]); } catch { console.log('   ', p.padEnd(32), 'no existe'); continue; }
  let crudo, viaContent;
  try { crudo = await abre(Buffer.from(gh([`repos/${REPO}/git/blobs/${j.sha}`]).content, 'base64')); } catch { crudo = null; }
  try { await abre(Buffer.from(j.content, 'base64')); viaContent = 'bien'; } catch { viaContent = 'MAL'; }
  console.log('   ', p.padEnd(32), crudo ? 'abre' : 'NO ABRE (¿llave cambiada o archivo dañado?)', '· vía «content»:', viaContent, crudo && viaContent === 'MAL' ? '← GitHub convierte el archivo (fallo del 10/12)' : '');
  if (p.startsWith('cfg') && crudo) { cfg = crudo; console.log(`      último lead guardado: ${hES(crudo.ult)} · formularios vigilados: ${crudo.forms.length} · repaso de formularios: ${hES(crudo.fRev)}`); }
  if (crudo && crudo.fichas) crudo.fichas.forEach(f => hay.add(String(f.ref || f.id).replace(/^mt/, '')));
}

console.log(`\n4) LEADS DEL ${dia.slice(6)}/${dia.slice(4, 6)} EN META FRENTE A TELEOPERADORAS`);
if (!cfg) console.log('   Sin la lista de formularios (cfg no abre): no se puede comparar.');
else {
  const G = 'https://graph.facebook.com/v26.0/', get = async (r, q) => (await (await fetch(G + r + '?' + new URLSearchParams(q))).json());
  const ac = await get('me/accounts', { fields: 'id,access_token', access_token: M.token });
  if (ac.error) console.log('   META NO CONTESTA:', ac.error.message, '→ probablemente la llave de Meta (META_TOKEN) ha caducado.');
  else {
    const pt = Object.fromEntries(ac.data.map(p => [p.id, p.access_token])), ini = new Date(`${dia.slice(0, 4)}-${dia.slice(4, 6)}-${dia.slice(6)}T00:00:00+01:00`) / 1000;
    const inicio = new Date(cfg.inicio || '2026-12-10T14:20:17.522Z'); let n = 0, faltan = 0;
    for (const f of cfg.forms) {
      const j = await get(f.id + '/leads', { access_token: pt[f.page] || M.token, limit: 100, fields: 'id,created_time', filtering: JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: ini }, { field: 'time_created', operator: 'LESS_THAN', value: ini + 86400 }]) });
      if (j.error) { console.log('   ', f.name, 'ERROR', j.error.message); continue; }
      for (const l of j.data) { const t = new Date(l.created_time.replace('+0000', 'Z')), antes = t < inicio, ok = hay.has(l.id); n++; if (!ok && !antes) faltan++;
        console.log('   ', f.cuenta.padEnd(10), hES(t), ok ? 'en TELEOPERADORAS' : antes ? '(antes del encendido: no entra)' : 'FALTA'); }
    }
    console.log(`   En Meta: ${n} · faltan: ${faltan}${faltan ? ' → entran solos en cuanto el programa funcione (o en el repaso de cada hora, si es de las últimas 48 horas)' : ''}`);
  }
}
