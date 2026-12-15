// Prueba por dentro de la ESTADÍSTICA PUBLICADA (Hub 8.0, Juan 15/12/2026), con DATOS INVENTADOS.
// La primera versión no está conectada con nada y guarda solo en el navegador, así que la prueba no toca ningún almacén.
//   1. Una sesión de prueba SIN ser administrador no puede entrar (vuelve a la portada).
//   2. Un administrador inventado la abre: resumen, por día, ventas por comercial, análisis e incidencias, sin errores.
//   3. Crea una venta, la encuentra en la hoja de su comercial y sigue ahí al recargar; añade un nulo a la lista.
// Uso: node scripts/prueba-estadistica.cjs   (con PATH="$HOME/bin:$PATH"). La lanza también revision-general.cjs.
// ANTES DE PUBLICAR: ESTAD_SRC=<carpeta src del Hub> usa la página y el config.js de esa carpeta. FOTOS=<carpeta> saca capturas.
const { chromium } = require('/Users/diseno/.claude/skills/playwright-skill/node_modules/playwright');
const fs = require('fs'), path = require('path');
const WEB = 'https://biofy-hub.github.io/';

async function prueba() {
  const fallos = [], paso = (ok, t) => { console.log(`${ok ? 'OK ' : 'MAL'} ESTADÍSTICA por dentro · ${t}`); if (!ok) fallos.push(t); };
  const build = (await (await fetch(WEB + 'comun/llaveros.json?t=' + Date.now())).json()).build;
  const ses = admin => ({ uid: 'prueba-est', nombre: 'PRUEBA', nombreCompleto: 'PRUEBA INVENTADA', perfil: admin ? 'Administración' : 'Comercial', admin, permisos: admin ? {} : { quinielas: 'usuario' }, llaves: {}, id: '0', llave: 'prueba', k: 'prueba', build, exp: Date.now() + 36e5 });
  const b = await chromium.launch();
  const ctx = async (admin, w = 1280) => {
    const c = await b.newContext({ locale: 'es-ES', viewport: { width: w, height: 900 } });
    if (process.env.ESTAD_SRC) {
      await c.route(/\/estadistica\/(index\.html)?(\?.*)?$/, r => r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(process.env.ESTAD_SRC, 'estadistica/index.html')) }));
      await c.route(/\/comun\/config\.js(\?.*)?$/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(process.env.ESTAD_SRC, 'comun/config.js')) }));
    }
    await c.route(/^https:\/\/api\.github\.com\//, r => { c.deVerdad = (c.deVerdad || 0) + 1; return r.fulfill({ status: 403, body: '{}' }); });   // nunca al GitHub de verdad
    await c.addInitScript(([k, v]) => sessionStorage.setItem(k, v), ['hub_sesion', JSON.stringify(ses(admin))]);
    const p = await c.newPage(), err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) err.push(m.text()); });
    return { c, p, err };
  };
  const E = err => err.length ? ' · ERRORES: ' + err.join(' | ') : '';
  try {
    // 1. Sin ser administrador
    const n = await ctx(false); await n.p.goto(WEB + 'estadistica/index.html?rev=' + Date.now(), { timeout: 45000 }); await n.p.waitForTimeout(2500);
    paso(!/estadistica/.test(n.p.url()), `quien no es administrador no entra (acaba en: ${n.p.url().replace(WEB, '').split('?')[0] || 'portada'})`); await n.c.close();
    // 2. Administrador
    const { c, p, err } = await ctx(true); await p.goto(WEB + 'estadistica/index.html?rev=' + Date.now(), { timeout: 45000 }); await p.waitForSelector('.kpis', { timeout: 30000 });
    const filas = await p.locator('section tbody tr').count();
    if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/estadistica-resumen.png', fullPage: true });
    paso(!err.length && filas >= 7, `abre como administrador con el resumen por comercial (${filas} filas)` + E(err));
    // Los importes, bien leídos (fallo visto antes de publicar el 8.0: salían por 100). Ventas de ejemplo: entre 1.826,95 € y 4.876,95 €
    await p.locator('[data-tab="ventas"]').click(); const imps = (await p.locator('section tbody td').allInnerTexts()).filter(t => /€$/.test(t)).map(t => parseFloat(t.replace(/[^\d,]/g, '').replace(',', '.')));
    paso(imps.length > 0 && imps.every(x => x >= 1000 && x <= 5000), `los importes se leen bien (${imps.slice(0, 3).join(' · ')} €…)`);
    for (const [t, s] of [['dias', 'Por día'], ['analisis', 'Análisis'], ['listas', 'Incidencias'], ['ventas', 'Ventas']]) { await p.locator(`[data-tab="${t}"]`).click(); await p.waitForTimeout(250); }
    paso(!err.length, 'las 5 pestañas abren sin errores' + E(err));
    // 3. Crear una venta
    await p.locator('[data-hoja="c3"]').click(); const antes = await p.locator('section tbody tr.clic').count();
    await p.locator('[data-nueva]').click(); await p.fill('[data-k="cliente"]', 'Cliente de la prueba'); await p.fill('[data-k="importe"]', '3046,95'); await p.selectOption('[data-k="oferta"]', 'bio');
    await p.selectOption('[data-art="0"]', 'Vitaqua'); await p.selectOption('[data-art="1"]', 'Descalcificador 20 L'); await p.selectOption('[data-k="conf"]', 'Confirmado');
    const calc = await p.locator('#calc').innerText();
    if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/estadistica-venta.png' });
    await p.locator('#si').click(); await p.waitForTimeout(300);
    const despues = await p.locator('section tbody tr.clic').count(), sale = /Cliente de la prueba/.test(await p.locator('section').innerText());
    await p.reload(); await p.waitForSelector('.kpis'); await p.locator('[data-tab="ventas"]').click(); await p.locator('[data-hoja="c3"]').click();
    const sigue = /Cliente de la prueba/.test(await p.locator('section').innerText());
    paso(!err.length && despues === antes + 1 && sale && sigue && /Multiproducto/.test(calc), `crea una venta, sale en su hoja y sigue al recargar; calcula la categoría (${antes} → ${despues} · al recargar: ${sigue ? 'sigue' : 'NO ESTÁ'} · «${calc.slice(0, 40)}»)` + E(err));
    // Lista de nulos
    await p.locator('[data-tab="listas"]').click(); await p.locator('[data-lista="nulos"]').click(); await p.locator('[data-nueval]').click();
    await p.fill('#lc', 'Cliente nulo de la prueba'); await p.fill('#lm', 'Motivo de prueba'); await p.locator('#si').click(); await p.waitForTimeout(300);
    paso(!err.length && /Cliente nulo de la prueba/.test(await p.locator('section').innerText()), 'añade un nulo a su lista' + E(err));
    if (process.env.FOTOS) { await p.setViewportSize({ width: 390, height: 844 }); await p.locator('[data-tab="resumen"]').click(); await p.waitForTimeout(300); await p.screenshot({ path: process.env.FOTOS + '/estadistica-movil.png' }); }
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
    if (process.env.FOTOS) paso(ancho <= 390, `en el móvil no se sale de ancho (${ancho})`);   // sin FOTOS, el ancho en el móvil lo mira la revisión general
    paso(!c.deVerdad, 'no toca ningún almacén'); await c.close();
  } catch (e) { paso(false, 'la prueba no pudo seguir: ' + e.message.split('\n')[0]); }
  await b.close();
  return fallos;
}
module.exports = prueba;
if (require.main === module) prueba().then(f => { console.log(f.length ? `ESTADÍSTICA por dentro: ${f.length} con problemas` : 'ESTADÍSTICA por dentro: todo bien'); process.exit(f.length ? 1 : 0); });
