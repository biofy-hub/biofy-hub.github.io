// Hace src/teleoperadoras/mapa.js (Juan, 01/12/2026): el mapa de la ruta, sin servicios externos. Solo geografía pública, sin rutas ni clientes.
// Uso: node scripts/mapa-teleop.mjs <municipalities.json de es-atlas> <ES.txt de GeoNames> <carpeta de topojson-client> <ES.txt del dump de GeoNames>
// Fuentes: límites del Instituto Geográfico Nacional (es-atlas, CC BY 4.0) y códigos postales de GeoNames (CC BY 4.0).
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const [, , M, G, N, D] = process.argv, { feature, mesh, merge } = createRequire(N + '/x.js')('topojson-client');
const PROV = ['14', '18', '23', '03'], T = JSON.parse(readFileSync(M, 'utf8')), O = T.objects.municipalities;
const X = l => (l + 10) * 100, Y = l => (45 - 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)) + 8) * 100;   // Mercator; 100 unidades por grado
const n1 = v => Math.round(v * 10) / 10;
// Cada tramo, en pasos relativos: ocupa menos
const tramo = (p, cierra) => { let d = '', a = null; for (const [lo, la] of p) { const x = n1(X(lo)), y = n1(Y(la)); if (!a) d += `M${x} ${y}l`; else { const dx = n1(x - a[0]), dy = n1(y - a[1]); if (!dx && !dy) continue; d += `${dx} ${dy} `; } a = [x, y]; } return d.endsWith('l') ? '' : d.trim() + (cierra ? 'z' : ''); };   // un tramo de un solo punto rompería el dibujo
const area = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates || []).map(p => p.map(a => tramo(a, true)).join('')).join('');
const dentro = g => !['35', '38', '51', '52'].includes(String(g.id).slice(0, 2));   // península y Baleares
const geo = { ...O, geometries: O.geometries.filter(dentro) };
const tierra = area(merge(T, geo.geometries));
const lineas = mesh(T, geo, (a, b) => a !== b && String(a.id).slice(0, 2) !== String(b.id).slice(0, 2)).coordinates.map(c => tramo(c)).join('');
const muni = {}; for (const g of geo.geometries) if (PROV.includes(String(g.id).slice(0, 2))) { const f = feature(T, g); muni[g.id] = [f.properties.name, area(f.geometry)]; }
const cp = {}; for (const l of readFileSync(G, 'utf8').split('\n')) { const c = l.split('\t'); if (c.length < 11 || !PROV.includes(c[1].slice(0, 2))) continue; (cp[c[1]] ||= []).push([c[2], n1(X(+c[10])), n1(Y(+c[9])), c[8]]); }
// Sin código postal en GeoNames: se ponen con las coordenadas de su pueblo (dump de GeoNames)
for (const [k, n, la, lo, m] of [['14015', 'Alcolea', 37.94258, -4.67566, '14021'], ['14248', 'Posadilla', 38.18333, -5.28333, '14029'], ['14889', 'Estacion de Luque', 37.55797, -4.27974, '14039']]) cp[k] ||= [[n, n1(X(lo)), n1(Y(la)), m]];
// La posición y el municipio de la lista de códigos postales fallan a veces (p. ej. Olivares, 18249). Se corrigen:
// 1) posición: la del pueblo con ese nombre en el nomenclátor de GeoNames (si hay varios en la provincia, el más cercano al resto de ese código o de su vecino);
// 2) municipio: en el que cae el punto, según los límites del IGN.
const nom = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[-.,]/g, ' ').replace(/\b(el|la|los|las|de|del)\b/g, '').replace(/\s+/g, ' ').trim();
const P2 = { CO: '14', GR: '18', J: '23', A: '03' }, pueb = {}; for (const l of readFileSync(D, 'utf8').split('\n')) { const c = l.split('\t'); if (c[6] !== 'P' || !P2[c[11]]) continue; (pueb[P2[c[11]] + nom(c[1])] ||= []).push([+c[5], +c[4]]); }
const polis = geo.geometries.filter(g => PROV.includes(String(g.id).slice(0, 2))).map(g => { const f = feature(T, g).geometry; return [g.id, (f.type === 'Polygon' ? [f.coordinates] : f.coordinates).map(p => p.map(a => a.map(([x, y]) => [X(x), Y(y)])))]; });
const en = (a, x, y) => { let d = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > y) !== (a[j][1] > y) && x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) d = !d; return d; };
const muniDe = (x, y) => (polis.find(([, ps]) => ps.some(p => en(p[0], x, y) && !p.slice(1).some(h => en(h, x, y)))) || [null])[0];
const med = l => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)], vecinos = k => { const n = +k; return Object.entries(cp).filter(([q]) => Math.abs(+q - n) <= 9).flatMap(([, l]) => l.map(z => [z[1], z[2]])); };
let mov = 0; const base = JSON.parse(JSON.stringify(cp)); for (const [k, l] of Object.entries(cp)) { const v = Object.entries(base).filter(([q]) => Math.abs(+q - +k) <= 9).flatMap(([, w]) => w), cx = med(v.map(z => z[1])), cy = med(v.map(z => z[2])); for (const z of l) { const c = (pueb[k.slice(0, 2) + nom(z[0])] || []).map(([lo, la]) => [n1(X(lo)), n1(Y(la))]).sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0]; if (c && Math.hypot(c[0] - z[1], c[1] - z[2]) > 0.5) { z[1] = c[0]; z[2] = c[1]; mov++; } z[3] = muniDe(z[1], z[2]) || z[3]; } }
console.log('recolocados:', mov);
const xs = [...tierra.matchAll(/M([\d.-]+) ([\d.-]+)/g)].map(m => [+m[1], +m[2]]), todo = [Math.min(...xs.map(x => x[0])), Math.min(...xs.map(x => x[1])), Math.max(...xs.map(x => x[0])), Math.max(...xs.map(x => x[1]))];
const s = `/* Mapa de la ruta. Lo hace scripts/mapa-teleop.mjs. Límites: IGN (es-atlas), CC BY 4.0. Códigos postales: GeoNames, CC BY 4.0. No editar a mano. */\nwindow.TLMapa = ${JSON.stringify({ tierra, lineas, muni, cp, todo })};\n`;
writeFileSync(new URL('../src/teleoperadoras/mapa.js', import.meta.url), s); console.log('mapa.js', Math.round(s.length / 1024), 'KB ·', Object.keys(muni).length, 'municipios ·', Object.keys(cp).length, 'códigos postales');
