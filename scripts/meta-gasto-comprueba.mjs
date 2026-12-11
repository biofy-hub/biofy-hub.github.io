// META · histórico de las campañas: comprobación y diagnóstico (11/12/2026). Solo lee.
// Abre cada meta/gasto-AAAA-MM.json del almacén con la llave del Mac y enseña, por mes: filas, gasto, leads,
// último día guardado y cuándo se actualizó. Si un mes no abre o falta, lo dice.
//   cd ~/biofy-hub/scripts && PATH="$HOME/bin:$PATH" node meta-gasto-comprueba.mjs
import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const REPO = 'Juan-biofy/teleoperadoras-datos', T = JSON.parse(readFileSync(process.env.HOME + '/claves-biofy/teleoperadoras-secretos.json'));
const k = await crypto.subtle.importKey('raw', Buffer.from(T.ak, 'base64'), 'AES-GCM', false, ['decrypt']);
const gh = a => execFileSync('gh', ['api', ...a], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
const abre = async raw => { const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, k, raw.subarray(12)); return JSON.parse(new TextDecoder().decode(new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))); };
const hES = t => new Date(t).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fs = JSON.parse(gh([`repos/${REPO}/contents/meta?ref=main`])).filter(f => /^gasto-\d{4}-\d\d\.json$/.test(f.name));
let G = 0, L = 0, N = 0; const porCuenta = {};
for (const f of fs) {
  try {
    const d = await abre(new Uint8Array(gh(['-H', 'Accept: application/vnd.github.raw+json', `repos/${REPO}/git/blobs/${f.sha}`])));
    const ig = d.cols.indexOf('gasto'), il = d.cols.indexOf('leads');
    const g = d.filas.reduce((s, x) => s + x[ig], 0), l = d.filas.reduce((s, x) => s + x[il], 0);
    for (const x of d.filas) porCuenta[x[1]] = (porCuenta[x[1]] || 0) + x[ig];
    G += g; L += l; N += d.filas.length;
    console.log(`${f.name.slice(6, 13)}  ${String(d.filas.length).padStart(5)} filas  ${g.toFixed(2).padStart(9)} €  ${String(l).padStart(5)} leads  último día ${d.filas.at(-1)?.[0] || '-'}  · actualizado ${hES(d.t)}`);
  } catch (e) { console.log(`${f.name}: ⚠️ NO ABRE (${e.message})`); }
}
console.log(`TOTAL ${fs.length} meses · ${N} filas · ${G.toFixed(2)} € · ${L} leads · ${Object.entries(porCuenta).map(([c, g]) => `${c} ${g.toFixed(0)} €`).join(' · ')}`);
