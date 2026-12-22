// Prueba por dentro de COMUNIDAD con DATOS INVENTADOS (Hub 9.1, 18/12/2026: regalo del belén, TRIQUILOTE).
// Comprueba lo que se hará en la comida del 19/12:
//   1. una persona con «Ver» abre Belenes el día del regalo: el hielo está derretido y NO tiene el botón de abrir;
//   2. la cuenta que abre (la de «regaloAbre») sí lo tiene; lo pulsa, se guarda «regaloAbierto» y ve la animación;
//   3. la primera persona, que tenía la página abierta, ve la animación sola a los pocos segundos (sin recargar)
//      y su página mira si hay cambios con If-None-Match (no gasta peticiones de GitHub).
// Todo con un «GitHub falso» dentro del navegador de prueba: nunca lee ni escribe el almacén de verdad.
// Uso: node scripts/prueba-comunidad.cjs   ·   ANTES DE PUBLICAR: COMU_SRC=<carpeta src del Hub>   ·   FOTOS=<carpeta> saca capturas.
const { chromium } = require('/Users/diseno/.claude/skills/playwright-skill/node_modules/playwright');
const { webcrypto: c, randomBytes } = require('crypto'), fs = require('fs'), path = require('path');
const WEB = 'https://biofy-hub.github.io/';

async function prueba() {
  const fallos = [], paso = (ok, t) => { console.log(`${ok ? 'OK ' : 'MAL'} COMUNIDAD por dentro · ${t}`); if (!ok) fallos.push(t); };
  const build = (await (await fetch(WEB + 'comun/llaveros.json?t=' + Date.now())).json()).build;
  const kB64 = randomBytes(32).toString('base64'), key = await c.subtle.importKey('raw', Buffer.from(kB64, 'base64'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const cierra = async o => { const iv = randomBytes(12); return Buffer.from(JSON.stringify({ i: iv.toString('base64'), c: Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(JSON.stringify(o)))).toString('base64') })); };
  const abre = async b => { const j = JSON.parse(b.toString()); return JSON.parse(Buffer.from(await c.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(j.i, 'base64') }, key, Buffer.from(j.c, 'base64'))).toString()); };
  const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const uidAbre = 'pruebaabre1', uidVer = 'pruebaver01';
  const datos = { v: 1, destacada: null, tarjeta: 'Prueba', publicaciones: [], pestanas: [
    { id: 'belenes', tipo: 'concurso', titulo: 'Belenes', color: 'rojo', decor: 'nieve', k: 'Navidad', cab: 'Concurso de prueba', votacion: 'cerrada',
      participantes: [{ id: 'a', nombre: 'Uno' }, { id: 'b', nombre: 'Dos' }], revelaFecha: hoy, revelaHora: '00:01', hieloDesde: '2026-11-26', regaloAbre: [uidAbre], regaloImagen: 'c/img/prueba.bin' },
    // Hub 9.2 (19/12): pestaña libre con un vídeo cifrado (como la del VÍDEO DE NAVIDAD)
    { id: 'video-prueba', tipo: 'libre', titulo: 'Vídeo', color: 'azul', decor: 'nieve', oculta: false, k: 'Navidad', cab: 'Vídeo de prueba', sub: 'Sub', texto: 'Texto de prueba', imagen: null,
      video: 'c/vid/prueba.bin', poster: 'c/img/prueba.bin', dur: '0:01' }] };
  const repo = new Map(), nuevoSha = () => randomBytes(20).toString('hex');
  repo.set('c/datos.json', { sha: nuevoSha(), b: await cierra(datos) });
  // Imagen inventada (un JPEG de 1×1), cifrada como las de la página: 12 bytes de iv + el cifrado
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64'), ivI = randomBytes(12);
  repo.set('c/img/prueba.bin', { sha: nuevoSha(), b: Buffer.concat([ivI, Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv: ivI }, key, jpg))]) });
  const ivV = randomBytes(12);   // «vídeo» inventado: unos bytes cualesquiera, cifrados igual (la prueba mira que se descifra y se pone en el reproductor)
  repo.set('c/vid/prueba.bin', { sha: nuevoSha(), b: Buffer.concat([ivV, Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv: ivV }, key, randomBytes(2048)))]) });
  let deVerdad = 0, conEtag = 0, r304 = 0, lento = 0;   // lento: retraso (ms) al servir los datos, para probar la carga lenta (22/12)
  const ses = (uid, perm) => ({ uid, nombre: 'PRUEBA', nombreCompleto: 'PRUEBA ' + uid, perfil: '', admin: false, permisos: { comunidad: perm },
    llaves: { comunidad: { t: 'falso', o: 'biofy-prueba', r: 'falso', k: kB64, uid } }, id: '0', llave: 'prueba', k: 'prueba', build, exp: Date.now() + 36e5 });
  const b = await chromium.launch();
  async function abrePagina(s, vista, hash = '#/belenes') {
    const ctx = await b.newContext({ locale: 'es-ES', viewport: vista }), p = await ctx.newPage(), err = [];
    await ctx.route('https://api.github.com/**', async r => {
      const q = r.request(), m = new URL(q.url()).pathname.match(/^\/repos\/biofy-prueba\/falso\/contents\/(.*)$/);
      if (!m) { deVerdad += /api\.github\.com\/repos\/biofy-prueba\//.test(q.url()) ? 0 : 1; return r.fulfill({ status: 404, body: '{}' }); }   // nunca al GitHub de verdad
      const ruta = decodeURIComponent(m[1]), x = repo.get(ruta), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'ETag' };
      if (q.method() === 'GET') {
        if (!x) return r.fulfill({ status: 404, headers: cors, body: '{}' });
        if (lento && ruta === 'c/datos.json') await new Promise(z => setTimeout(z, lento));
        const inm = q.headers()['if-none-match']; if (inm) conEtag++;
        if (inm && inm === '"' + x.sha + '"') { r304++; return r.fulfill({ status: 304, headers: cors, body: '' }); }
        if (/raw/.test(q.headers()['accept'] || '')) return r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: cors, body: x.b });
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { ...cors, ETag: '"' + x.sha + '"' }, body: JSON.stringify({ sha: x.sha, content: x.b.toString('base64') }) });
      }
      if (q.method() === 'PUT') { const j = q.postDataJSON(); if ((x && j.sha !== x.sha) || (!x && j.sha)) return r.fulfill({ status: 409, headers: cors, body: '{}' });
        const sh = nuevoSha(); repo.set(ruta, { sha: sh, b: Buffer.from(j.content, 'base64') }); return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ content: { sha: sh } }) }); }
      return r.fulfill({ status: 404, headers: cors, body: '{}' });
    });
    if (process.env.COMU_SRC) await ctx.route(/\/comunidad\/(index\.html)?(\?.*)?$/, r => r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(process.env.COMU_SRC, 'comunidad/index.html')) }));
    p.on('pageerror', e => err.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g|404/.test(m.text())) err.push(m.text()); });
    p.on('dialog', d => d.accept());
    await p.addInitScript(([k, v]) => sessionStorage.setItem(k, v), ['hub_sesion', JSON.stringify(s)]);
    await p.goto(WEB + 'comunidad/index.html?rev=' + Date.now() + hash, { timeout: 45000 });
    return { p, err };
  }
  const foto = async (p, n) => { if (process.env.FOTOS) await p.screenshot({ path: path.join(process.env.FOTOS, n + '.png') }); };
  try {
    const V = await abrePagina(ses(uidVer, 'ver'), { width: 1280, height: 800 });
    await V.p.waitForSelector('.hielo-sec', { timeout: 30000 }); await V.p.waitForTimeout(1500);
    const txV = await V.p.locator('.hielo-sec').innerText(), botonV = await V.p.locator('[data-a="rg-abre"]').count();
    paso(!V.err.length && /derretido/i.test(txV) && botonV === 0, `quien tiene «Ver» ve el hielo derretido y no tiene el botón (botón: ${botonV})` + (V.err.length ? ' · ERRORES: ' + V.err.join(' | ') : ''));
    await foto(V.p, '1-ver-antes');
    for (let i = 0; i < 70 && !r304; i++) await V.p.waitForTimeout(500);   // espera a que la pantalla pregunte dos veces (la segunda, con If-None-Match y sin cambios)
    const A = await abrePagina(ses(uidAbre, 'editar'), { width: 390, height: 844 });
    await A.p.waitForSelector('[data-a="rg-abre"]', { timeout: 30000 });
    await foto(A.p, '2-juan-boton-movil');
    await A.p.evaluate(() => document.querySelector('[data-a="rg-abre"]').scrollIntoView({ block: 'center' })); await A.p.waitForTimeout(400); await foto(A.p, '2b-juan-boton-movil');
    await A.p.locator('[data-a="rg-abre"]').click({ force: true });   // el botón «late» sin parar: se pulsa sin esperar a que se quede quieto
    await A.p.waitForSelector('.rg.ve', { timeout: 15000 }); await A.p.waitForTimeout(2500);
    const guardado = await abre(repo.get('c/datos.json').b), q = guardado.pestanas[0];
    paso(!A.err.length && !!q.regaloAbierto && (q.regaloAbre || []).includes(uidAbre) && q.participantes.length === 2, `la cuenta que abre pulsa «Abrir el regalo para todos», se guarda y ve la animación (abierto: ${q.regaloAbierto ? 'sí' : 'NO'})` + (A.err.length ? ' · ERRORES: ' + A.err.join(' | ') : ''));
    await foto(A.p, '3-juan-animacion-movil');
    const imgA = await A.p.locator('.rg .rg-img img').count(), logoA = await A.p.locator('.rg .rg-logo').count();
    paso(imgA === 1 && logoA === 0, `con imagen propia, la animación la enseña y no repite el logo fuera de ella (imagen: ${imgA}; logo repetido: ${logoA})`);
    let llego = false; for (let i = 0; i < 40 && !llego; i++) { await V.p.waitForTimeout(500); llego = await V.p.locator('.rg').count() > 0; }
    await V.p.waitForTimeout(1200); await foto(V.p, '4-ver-animacion-a-medias');
    await V.p.waitForSelector('.rg.ve', { timeout: 10000 }).catch(() => {}); await V.p.waitForTimeout(2600);
    await foto(V.p, '5-ver-animacion-final');
    paso(!V.err.length && llego && conEtag > 0, `la otra pantalla, ya abierta, ve la animación sola, sin recargar (llegó: ${llego ? 'sí' : 'NO'}; preguntas con If-None-Match: ${conEtag}, sin cambios: ${r304})` + (V.err.length ? ' · ERRORES: ' + V.err.join(' | ') : ''));
    await V.p.locator('.rg-cerrar').click(); await V.p.waitForTimeout(600);
    const fin = await V.p.locator('.rg-fin').count(), nom = await V.p.locator('.rg-fin .rg-nom').innerText().catch(() => '');
    await foto(V.p, '6-ver-tarjeta-final');
    await V.p.reload(); await V.p.waitForSelector('.rg-fin', { timeout: 30000 }); await V.p.waitForTimeout(1500);
    const otraVez = await V.p.locator('.rg').count();
    paso(fin === 1 && /Triquilote/.test(nom) && otraVez === 0, `al cerrarla queda la tarjeta de Triquilote y, al volver a entrar, la animación no se repite sola (tarjeta: ${fin}; repite: ${otraVez})`);
    // Hub 9.2: la pestaña con el vídeo (quien tiene «Ver», en el móvil): portada, play, se descifra y sale el reproductor
    // Se abre directamente en su pestaña: cambiarla nada más cargar, sin los datos todavía, daba una falsa alarma en el vigilante (21/12)
    const M = await abrePagina(ses(uidVer, 'ver'), { width: 390, height: 844 }, '#/video-prueba');
    await M.p.waitForSelector('.pub-media [data-a="pub-play"]', { timeout: 30000 }); await M.p.waitForSelector('.pub-media img.ok', { timeout: 15000 }).catch(() => {});
    const portadaV = await M.p.locator('.pub-media img.ok').count(), duracV = await M.p.locator('.pub-media .durac').innerText().catch(() => '');
    await foto(M.p, '7-video-portada-movil');
    await M.p.locator('.pub-media [data-a="pub-play"]').click();
    await M.p.waitForSelector('.pub-media video', { timeout: 15000 }).catch(() => {});
    const srcV = await M.p.locator('.pub-media video').getAttribute('src').catch(() => '');
    const txtV = await M.p.locator('.texto').innerText().catch(() => '');
    paso(!M.err.filter(x => !/media|video|decode|format|source/i.test(x)).length && portadaV === 1 && duracV === '0:01' && /^blob:/.test(srcV || '') && /Texto de prueba/.test(txtV),
      `pestaña con vídeo: portada, duración, play con el vídeo descifrado y el texto debajo (portada: ${portadaV}; vídeo: ${srcV ? 'sí' : 'NO'})` + (M.err.length ? ' · avisos: ' + M.err.join(' | ') : ''));
    // Hub 9.4 (22/12): cambiar de pestaña mientras los datos aún no han llegado ya no da error y, al llegar, abre esa pestaña
    lento = 3000;
    const L = await abrePagina(ses(uidVer, 'ver'), { width: 1280, height: 800 }, '');
    await L.p.waitForTimeout(300); await L.p.evaluate(() => { location.hash = '#/video-prueba'; });
    await L.p.waitForSelector('.pub-media [data-a="pub-play"]', { timeout: 30000 }).catch(() => {});
    lento = 0;
    const enVideo = await L.p.locator('.pub-media [data-a="pub-play"]').count();
    paso(!L.err.length && enVideo === 1, `cambiar de pestaña antes de que lleguen los datos no da error y, al llegar, abre esa pestaña (pestaña: ${enVideo ? 'sí' : 'NO'})` + (L.err.length ? ' · ERRORES: ' + L.err.join(' | ') : ''));
  } catch (e) { paso(false, 'la prueba no pudo seguir: ' + e.message.split('\n')[0]); }
  paso(deVerdad === 0, deVerdad ? `intentó usar el GitHub de verdad ${deVerdad} veces (bloqueado)` : 'no toca el almacén de verdad');
  await b.close();
  return fallos;
}
module.exports = prueba;
if (require.main === module) prueba().then(f => { console.log(f.length ? `COMUNIDAD por dentro: ${f.length} con problemas` : 'COMUNIDAD por dentro: todo bien'); process.exit(f.length ? 1 : 0); });
