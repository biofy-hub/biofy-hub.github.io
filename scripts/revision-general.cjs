// Revisión general del Biofy Hub PUBLICADO (Juan, 10/12/2026: después de cada versión, comprobar que todo lo demás sigue funcionando).
// Abre la portada y cada módulo en un navegador automático (ordenador y móvil) y avisa de:
//   · errores de programa en la página;  · archivos del Hub que no cargan (404, 500…);  · páginas que se salen de ancho en el móvil.
// Sin contraseña: cada módulo debe cargar sin errores y llevar a la entrada. No lee ni toca datos.
// Desde el 14/12, al final lanza scripts/prueba-teleoperadoras.cjs (TELEOPERADORAS por dentro, con datos inventados).
// Uso: node scripts/revision-general.cjs   (con PATH="$HOME/bin:$PATH")
const { chromium } = require('/Users/diseno/.claude/skills/playwright-skill/node_modules/playwright');
const fs = require('fs'), path = require('path');
const WEB = 'https://biofy-hub.github.io/';
const cfg = fs.readFileSync(path.join(__dirname, '..', 'src', 'comun', 'config.js'), 'utf8');
const rutas = [...new Set([...cfg.matchAll(/ruta:\s*'([^']+)'/g)].map(m => m[1]).filter(r => !/^https?:/.test(r)))];
(async () => {
  const b = await chromium.launch(); let mal = 0;
  for (const [w, h, nombre] of [[1280, 860, 'ordenador'], [390, 844, 'móvil']]) {
    for (const r of ['', ...rutas]) {
      const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'es-ES' }), p = await c.newPage(), err = [], rotos = [];
      p.on('pageerror', e => err.push(e.message));
      p.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) err.push(m.text()); });
      p.on('response', x => { if (x.url().startsWith(WEB) && x.status() >= 400) rotos.push(x.status() + ' ' + x.url().replace(WEB, '')); });
      let ok = true;
      try { await p.goto(WEB + r + '?rev=' + Date.now(), { waitUntil: 'networkidle', timeout: 45000 }); await p.waitForTimeout(800); } catch (e) { ok = false; err.push('no abre: ' + e.message.split('\n')[0]); }
      const ancho = ok ? await p.evaluate(() => document.documentElement.scrollWidth) : 0, fin = ok ? p.url().replace(WEB, '').split('?')[0] || '(portada)' : '-';
      const bien = !err.length && !rotos.length && (w > 400 || ancho <= w);
      if (!bien) mal++;
      console.log(`${bien ? 'OK ' : 'MAL'} ${nombre.padEnd(9)} ${(r || '(portada)').padEnd(22)} → ${fin.padEnd(18)}${ancho > w ? ` ancho ${ancho}` : ''}${err.length ? ' · ERRORES: ' + err.join(' | ') : ''}${rotos.length ? ' · NO CARGAN: ' + rotos.join(', ') : ''}`);
      await c.close();
    }
  }
  await b.close();
  // 14/12 (Juan, tras el fallo de la 7.1): además de cargar, TELEOPERADORAS se prueba por dentro con datos inventados (marcar, subir y enviar el día)
  mal += (await require('./prueba-teleoperadoras.cjs')()).length;
  // Hub 8.0 (15/12): la ESTADÍSTICA, también por dentro con datos inventados
  mal += (await require('./prueba-estadistica.cjs')()).length;
  // Hub 9.1 (18/12): COMUNIDAD, el regalo del belén (Triquilote), también por dentro con datos inventados
  mal += (await require('./prueba-comunidad.cjs')()).length;
  console.log(mal ? `${mal} con problemas` : 'Todo carga sin errores y TELEOPERADORAS, ESTADÍSTICA y COMUNIDAD funcionan por dentro');
})();
