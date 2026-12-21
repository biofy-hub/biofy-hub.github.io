// Prueba por dentro de TELEOPERADORAS PUBLICADA, con DATOS INVENTADOS (Juan, 14/12/2026: «blindarnos contra estos errores»).
// Nace del fallo del Hub 7.1 (arreglado en la 7.4): la página abría, pero al marcar un resultado se rompía y no subía nada.
// La revisión general solo miraba que las páginas cargaran; esta hace lo que hace una teleoperadora:
//   1. entra con una sesión de prueba (no es nadie real) y un «GitHub falso» dentro del navegador de prueba:
//      ni lee ni escribe el almacén de verdad (cualquier petición a GitHub de verdad hace fallar la prueba);
//   2. tiene 3 fichas inventadas entregadas hoy y su día ya creado (el caso que se rompía);
//   3. marca dos resultados y comprueba que se suben, que el día guardado los lleva y que no hay errores;
//   4. envía su día y comprueba que queda «enviada» con los resultados.
// Uso: node scripts/prueba-teleoperadoras.cjs   (con PATH="$HOME/bin:$PATH"). La lanza también revision-general.cjs.
const { chromium } = require('/Users/diseno/.claude/skills/playwright-skill/node_modules/playwright');
const { webcrypto: c, createHash, randomBytes } = require('crypto'), { gzipSync, gunzipSync } = require('zlib');
const WEB = 'https://biofy-hub.github.io/';

async function prueba() {
  const fallos = [], paso = (ok, t) => { console.log(`${ok ? 'OK ' : 'MAL'} TELEOPERADORAS por dentro · ${t}`); if (!ok) fallos.push(t); };
  const build = (await (await fetch(WEB + 'comun/llaveros.json?t=' + Date.now())).json()).build;
  const tk = randomBytes(32).toString('base64'), uid = 'prueba' + randomBytes(3).toString('hex');
  const carpeta = createHash('sha256').update('biofy-teleoperadoras/' + uid).digest('hex').slice(0, 16);
  const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), ahora = new Date().toISOString();
  const key = await c.subtle.importKey('raw', Buffer.from(tk, 'base64'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const cierra = async o => { const iv = randomBytes(12); return Buffer.concat([iv, Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, gzipSync(JSON.stringify(o))))]); };
  const abre = async b => JSON.parse(gunzipSync(Buffer.from(await c.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)))).toString());
  const fichas = [1, 2, 3].map(n => ({ id: 'prueba-' + n, nombre: 'Cliente Inventado ' + n, tels: ['60000000' + n], poblacion: 'Pueblo de Prueba', cp: '14000', o: 'Proveedor 1', tipo: 'Prueba' }));
  // El «GitHub falso»: ruta → { sha, bytes }
  const repo = new Map(), nuevoSha = () => randomBytes(20).toString('hex');
  const pon = async (p, o) => repo.set(p, { sha: nuevoSha(), b: await cierra(o) });
  const rutaDia = `d/${carpeta}/${hoy}.json`;
  await pon(`e/${carpeta}/prueba1.json`, { t: ahora, dia: hoy, fichas, por: 'Prueba', aQuien: 'Prueba', lab: 'c' });
  await pon(rutaDia, { dia: hoy, e: 'abierta', r: {}, n: {}, h: [] });
  // Hub 9.0: una llamada programada para AYER (atrasada) en la ficha 2
  const ayerT = new Date(new Date(hoy + 'T12:00') - 864e5).toISOString().slice(0, 10), manana = new Date(new Date(hoy + 'T12:00').getTime() + 864e5).toISOString().slice(0, 10), rutaLL = `l/${carpeta}.json`;
  await pon(rutaLL, { ll: [{ id: 'llprueba1', f: 'prueba-2', n: 'Cliente Inventado 2', tel: '600000002', cu: ayerT + 'T10:00', nota: 'Nota inventada', t: ahora, v: ahora, p: 'Prueba' }] });   // su día ya existe en GitHub: el caso que fallaba en la 7.1
  let subidas = 0, deVerdad = 0;
  const ses = { uid, nombre: 'PRUEBA', nombreCompleto: 'PRUEBA INVENTADA', perfil: 'Teleoperadora', admin: false, permisos: { teleoperadoras: 'tele' },
    llaves: { teleoperadoras: { t: 'falso', o: 'biofy-prueba', r: 'falso', rol: 'tele', yo: { uid, nombre: 'PRUEBA INVENTADA', tk }, crm: { u: 'https://crm-prueba.invalid/', k: 'clave-de-prueba' } } }, id: '0', llave: 'prueba', k: 'prueba', build, exp: Date.now() + 36e5 };

  const b = await chromium.launch(), ctx = await b.newContext({ locale: 'es-ES' }), p = await ctx.newPage(), err = [];
  await ctx.route('https://api.github.com/**', async r => {
    const q = r.request(), u = new URL(q.url()), m = u.pathname.match(/^\/repos\/biofy-prueba\/falso\/(.*)$/);
    if (!m) { deVerdad++; return r.fulfill({ status: 403, body: '{}' }); }   // nunca al GitHub de verdad
    const ruta = m[1];
    if (ruta.startsWith('git/trees/')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ truncated: false, tree: [...repo].map(([path, x]) => ({ path, type: 'blob', sha: x.sha })) }) });
    if (ruta.startsWith('git/blobs/')) { const x = [...repo.values()].find(x => x.sha === ruta.slice(10)); return x ? r.fulfill({ status: 200, contentType: 'application/octet-stream', body: x.b }) : r.fulfill({ status: 404, body: '{}' }); }
    if (ruta.startsWith('contents/')) {
      const path = decodeURIComponent(ruta.slice(9)), x = repo.get(path);
      if (q.method() === 'GET') return x ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: x.sha, content: x.b.toString('base64') }) }) : r.fulfill({ status: 404, body: '{}' });
      if (q.method() === 'PUT') { const j = q.postDataJSON(); if ((x && j.sha !== x.sha) || (!x && j.sha)) return r.fulfill({ status: 409, body: '{}' });
        const s = nuevoSha(); repo.set(path, { sha: s, b: Buffer.from(j.content, 'base64') }); subidas++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: s } }) }); }
    }
    return r.fulfill({ status: 404, body: '{}' });
  });
  // ANTES DE PUBLICAR: con TELEOP_SRC=<carpeta> se usan el index.html y el almacen.js de esa carpeta (p. ej. ~/biofy-hub/src/teleoperadoras)
  if (process.env.TELEOP_SRC) for (const f of ['almacen.js', 'index.html', 'estilo.css'])
    await ctx.route(new RegExp('/teleoperadoras/' + f.replace('.', '\\.') + '(\\?.*)?$'), r => r.fulfill({ status: 200, contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html', body: require('fs').readFileSync(require('path').join(process.env.TELEOP_SRC, f), 'utf8') }));
  p.on('pageerror', e => err.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) err.push(m.text()); });
  await p.addInitScript(([k, v]) => sessionStorage.setItem(k, v), ['hub_sesion', JSON.stringify(ses)]);
  try {
    await p.goto(WEB + 'teleoperadoras/index.html?rev=' + Date.now(), { timeout: 45000 });
    await p.waitForSelector('[data-r]', { timeout: 30000 });
    // Hub 9.3 (Juan, 21/12): la ficha por llamar se distingue del fondo, en claro y en oscuro
    const fondos = await p.evaluate(() => { const r = {}; for (const tema of ['claro', 'oscuro']) { if (tema === 'oscuro') document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
      const f = document.querySelector('.ficha:not([style])'), cs = f && getComputedStyle(f); const cc = getComputedStyle(document.querySelector('.card') || document.body); r[tema] = !!f && cs.borderTopColor !== cc.borderTopColor && cs.boxShadow !== cc.boxShadow && (cs.boxShadow.match(/rgb/g) || []).length >= 2; }   // anillo y sombra azules (Juan eligió J + E)
      delete document.documentElement.dataset.theme; return r; });
    paso(fondos.claro && fondos.oscuro, `la ficha por llamar se distingue del fondo y de las tarjetas (claro: ${fondos.claro ? 'sí' : 'NO'} · oscuro: ${fondos.oscuro ? 'sí' : 'NO'})`);
    paso(!err.length, 'abre y enseña sus 3 fichas de hoy' + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    const txH = await p.locator('#app').innerText(), rojaH = await p.locator('.llhoy .llf.tarde').count(), chipH = await p.locator('[data-card="prueba-2"] .chip.ll.tarde').count();
    paso(!err.length && /Llamadas programadas para hoy/.test(txH) && rojaH === 1 && chipH === 1, `CALENDARIO: la llamada atrasada sale arriba en «Hoy», en rojo, y en la ficha (arriba: ${/Llamadas programadas para hoy/.test(txH) ? 'sí' : 'NO'} · en rojo: ${rojaH} · etiqueta en la ficha: ${chipH})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    await p.locator('[data-r="prueba-1,nul"]').click(); await p.waitForTimeout(800);
    await p.locator('[data-r="prueba-2,err"]').click();
    for (let i = 0; i < 30 && !subidas; i++) await p.waitForTimeout(500);
    await p.waitForTimeout(1500);
    const dia = await abre(repo.get(rutaDia).b);
    paso(!err.length && subidas > 0 && dia.r['prueba-1']?.k === 'nul' && dia.r['prueba-2']?.k === 'err',
      `marca 2 resultados y se suben (subidas: ${subidas}; en el día guardado: ${Object.keys(dia.r).length})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    // Crear en el CRM (14/12, plan D): el Hub manda los datos al programa «biofy-crm». Aquí el programa es de mentira (se intercepta): no se toca el CRM.
    let pedido = null;
    await ctx.route('https://crm-prueba.invalid/**', r => { pedido = { clave: r.request().headers()['x-hub-clave'], cuerpo: r.request().postDataJSON() };
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, cliente: '99999', ...(pedido.cuerpo.D && pedido.cuerpo.D.centro === 4 ? { tarea: 'VANESA LARA MARTINEZ' } : {}) }) }); });
    await p.locator('[data-card="prueba-3"] summary').click(); await p.locator('[data-crm="prueba-3"]').click();
    await p.locator('#crmVa').click(); for (let i = 0; i < 20 && !/Creado en el CRM/.test(await p.locator('#crmEst').innerText().catch(() => '')); i++) await p.waitForTimeout(250);
    const D = (pedido && pedido.cuerpo && pedido.cuerpo.D) || {}, msj = await p.locator('#crmEst').innerText().catch(() => '');
    paso(!err.length && pedido && pedido.clave === 'clave-de-prueba' && D.nombre === 'Cliente Inventado 3' && D.tels[0] === '600000003' && D.mkt === false && /cliente 99999/.test(msj),
      `«Crear en el CRM» manda la ficha al programa del CRM y enseña el resultado (${D.nombre || 'sin datos'} → «${msj.slice(0, 40)}»)` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    await p.locator('#crmFin').click().catch(() => {});
    // Dirección obligatoria al marcar Concertada (Hub 7.14, Juan 14/12): la ficha 3 no tiene dirección
    await p.locator('[data-r="prueba-3,prod"]').click(); await p.waitForSelector('#dirC', { timeout: 5000 });
    await p.locator('[data-x="1"]').first().click(); await p.waitForTimeout(500);   // Cancelar: no se marca
    const sinMarcar = !(await abre(repo.get(rutaDia).b)).r['prueba-3'] && !(await p.locator('[data-card="prueba-3"]').getAttribute('style') || '').includes('--prod');
    await p.locator('[data-r="prueba-3,prod"]').click(); await p.waitForSelector('#dirC'); await p.locator('#dirOk').click();
    const pideBien = /dirección completa/.test(await p.locator('#dirE').innerText());   // vacía: no deja
    await p.locator('#dirC').fill('Calle Inventada 12, 2.º B'); await p.locator('#dirOk').click();
    await p.waitForTimeout(500);   // la subida va a su ritmo (cada 2 minutos como mucho): aquí se mira la pantalla; el almacén, al enviar el día
    const marcada = ((await p.locator('[data-card="prueba-3"]').getAttribute('style')) || '').includes('--prod');
    paso(!err.length && sinMarcar && pideBien && marcada, `«Concertada» pide la dirección si no la hay: con Cancelar o vacía no se marca; con dirección, sí (cancelar: ${sinMarcar ? 'no marca' : 'MARCA'} · vacía: ${pideBien ? 'avisa' : 'NO AVISA'} · con dirección: ${marcada ? 'marcada' : 'SIN MARCAR'})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    pedido = null; if (!(await p.locator('[data-crm="prueba-3"]').isVisible())) await p.locator('[data-card="prueba-3"] summary').click();
    await p.locator('[data-crm="prueba-3"]').click(); await p.locator('#crmVa').click(); for (let i = 0; i < 20 && !pedido; i++) await p.waitForTimeout(250);
    paso(!err.length && pedido && pedido.cuerpo.D.dom === 'Calle Inventada 12, 2.º B', `«Crear en el CRM» manda esa dirección como domicilio (${(pedido && pedido.cuerpo.D.dom) || 'sin domicilio'})`);
    await p.locator('#crmFin').click().catch(() => {});
    // Hub 9.0 (Juan, 16/12): «Programar llamada» desde la ficha, CALENDARIO y «Hecha»
    if (!(await p.locator('[data-prog="prueba-3"]').isVisible())) await p.locator('[data-card="prueba-3"] summary').click();
    await p.locator('[data-prog="prueba-3"]').click(); await p.waitForSelector('#llSi');
    await p.fill('#llD', ayerT); await p.fill('#llH', '10:00'); await p.locator('#llSi').click(); await p.waitForTimeout(300);
    const noPasado = /ya han pasado/.test(await p.locator('#llE').innerText());   // un día pasado: no deja
    await p.fill('#llD', manana); await p.fill('#llH', '10:30'); await p.fill('#llN', 'Llamar después de comer'); await p.locator('#llSi').click();
    for (let i = 0; i < 20 && (await abre(repo.get(rutaLL).b)).ll.length < 2; i++) await p.waitForTimeout(250);
    const LL1 = (await abre(repo.get(rutaLL).b)).ll, nueva = LL1.find(x => x.f === 'prueba-3') || {};
    const histP = /Llamada programada para el/.test(await p.locator('[data-card="prueba-3"]').innerText());
    paso(!err.length && noPasado && nueva.cu === manana + 'T10:30' && nueva.nota === 'Llamar después de comer' && nueva.p === 'Prueba' && histP,
      `«Programar llamada»: no deja un día pasado, se guarda en su archivo y queda en el historial (pasado: ${noPasado ? 'no deja' : 'DEJA'} · guardada: ${nueva.cu || 'NO'} · por: ${nueva.p || '?'} · historial: ${histP ? 'sí' : 'NO'})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    await p.locator('#nav [data-t="cal"]').click(); await p.waitForSelector('.calg');
    if (manana.slice(0, 7) !== hoy.slice(0, 7)) await p.locator(`[data-cm="${manana.slice(0, 7)}"]`).first().click();
    await p.locator(`[data-cd="${manana}"]`).click(); await p.waitForTimeout(300);
    const txCal = await p.locator('#app').innerText(), marcaM = await p.locator(`[data-cd="${manana}"] i`).innerText().catch(() => '');
    if (process.env.FOTOS) for (const [n, w] of [['ordenador', 1280], ['movil', 390]]) { await p.setViewportSize({ width: w, height: 1100 }); await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.FOTOS}/calendario-${n}.png`, fullPage: true }); }
    await p.setViewportSize({ width: 1280, height: 900 });
    paso(!err.length && /Llamar después de comer/.test(txCal) && /10:30/.test(txCal) && marcaM === '1' && /Atrasada/.test(txCal),
      `CALENDARIO: la llamada sale en su día, con su número en el mes, y la atrasada arriba (día: ${/Llamar después de comer/.test(txCal) ? 'sale' : 'NO SALE'} · número en el mes: ${marcaM || 'ninguno'} · atrasada: ${/Atrasada/.test(txCal) ? 'sí' : 'NO'})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    await p.locator('[data-llh="llprueba1"]').first().click();
    for (let i = 0; i < 20 && !((await abre(repo.get(rutaLL).b)).ll.find(x => x.id === 'llprueba1') || {}).hecha; i++) await p.waitForTimeout(250);
    const LL2 = (await abre(repo.get(rutaLL).b)).ll, h1 = LL2.find(x => x.id === 'llprueba1') || {}, rojaC = await p.locator('.llf.tarde').count();
    paso(!err.length && !!h1.hecha && LL2.length === 2 && rojaC === 0, `«Hecha»: se guarda y deja de salir en rojo (hecha: ${h1.hecha ? 'sí' : 'NO'} · llamadas en el archivo: ${LL2.length} · en rojo: ${rojaC})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));
    await p.locator('#nav [data-t="hoy"]').click(); await p.waitForSelector('[data-enviar]');
    await p.locator('[data-enviar]').first().click(); await p.locator('#env').click();
    for (let i = 0; i < 30; i++) { await p.waitForTimeout(500); if ((await abre(repo.get(rutaDia).b)).e === 'enviada') break; }
    const fin = await abre(repo.get(rutaDia).b);
    const r3 = fin.r['prueba-3'] || {};
    paso(r3.k === 'prod' && r3.dir === 'Calle Inventada 12, 2.º B' && (fin.h || []).some(h => h.f === 'prueba-3' && /Dirección puesta al concertar/.test(h.q)),
      `la dirección queda guardada con la Concertada y en el historial (${r3.k || 'sin resultado'} · ${r3.dir || 'sin dirección'})`);
    paso(!err.length && fin.e === 'enviada' && Object.keys(fin.r).length === 3, `envía su día (estado guardado: ${fin.e}; resultados: ${Object.keys(fin.r).length})` + (err.length ? ' · ERRORES: ' + err.join(' | ') : ''));

    // Crear ficha a mano (Hub 7.15, Juan 11/12 y 15/12): ahora entra una ADMINISTRADORA inventada, con el mismo «GitHub falso»
    const ak = randomBytes(32).toString('base64'), kA = await c.subtle.importKey('raw', Buffer.from(ak, 'base64'), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const abreA = async b => JSON.parse(gunzipSync(Buffer.from(await c.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, kA, b.subarray(12)))).toString());
    const sesA = { ...ses, uid: 'adm' + uid, nombre: 'ADMIN PRUEBA', nombreCompleto: 'ADMIN PRUEBA INVENTADA', permisos: { teleoperadoras: 'admin' }, llaves: { teleoperadoras: { t: 'falso', o: 'biofy-prueba', r: 'falso', rol: 'admin', ak, crm: { u: 'https://crm-prueba.invalid/', k: 'clave-de-prueba' }, gente: [{ uid, nombre: 'PRUEBA INVENTADA', tk, activa: true }] } } };
    // Hub 8.1 (Juan, 16/12): 3 leads de marketing inventados (Las Palmas sin provincia, Córdoba que dice «Sevilla», sin código postal) y el de Córdoba en la bolsa Fuera de zona
    const ponA = async (p, o) => { const iv = randomBytes(12); repo.set(p, { sha: nuevoSha(), b: Buffer.concat([iv, Buffer.from(await c.subtle.encrypt({ name: 'AES-GCM', iv }, kA, gzipSync(JSON.stringify(o))))]) }); };
    await ponA('b/meta-prueba.json', { t: ahora, por: 'Prueba', origen: 'Marketing', tipo: 'BIOFY', archivo: 'Prueba', reps: [], fichas: [
      { id: 'mk-1', nombre: 'Lead Inventado 1', tels: ['600000101'], cp: '35001', poblacion: 'Pueblo de Prueba' },
      { id: 'mk-2', nombre: 'Lead Inventado 2', tels: [], meta: { t: ahora, telMal: '447700900123' },   /* Hub 9.3: como llega de Meta un número extranjero (Reino Unido): sin teléfono y en telMal */ cp: '14001', poblacion: 'Pueblo de Prueba', provincia: 'Sevilla' },
      { id: 'mk-3', nombre: 'Lead Inventado 3', tels: ['5551234'],   /* Hub 9.3: le faltan cifras */ poblacion: 'Pueblo de Prueba' },
      { id: 'mk-4', nombre: 'Lead Inventado 4', tels: ['600000104'], cp: '41001', poblacion: 'Pueblo de Prueba' }] });
    await ponA('g/prueba-fz.json', { t: ahora, por: 'Prueba', fz: true, ids: ['mk-4'] });
    const pA = await ctx.newPage(), errA = []; pA.on('pageerror', e => errA.push(e.message)); pA.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) errA.push(m.text()); });
    await pA.addInitScript(([k, v]) => sessionStorage.setItem(k, v), ['hub_sesion', JSON.stringify(sesA)]);
    await pA.goto(WEB + 'teleoperadoras/index.html?rev=' + Date.now(), { timeout: 45000 });
    await pA.locator('#nav [data-t="reparto"]').click(); await pA.locator('[data-mano]').click(); await pA.waitForSelector('#mSi');
    if (process.env.FOTOS) for (const [n, w] of [['ordenador', 1280], ['movil', 390]]) { await pA.setViewportSize({ width: w, height: 900 }); await pA.waitForTimeout(300); await pA.screenshot({ path: `${process.env.FOTOS}/ficha-a-mano-${n}.png` }); }   // capturas del formulario, si se piden
    const ayer = new Date(new Date(hoy + 'T12:00') - 864e5).toISOString().slice(0, 10), rutaAyer = `d/${carpeta}/${ayer}.json`, nB = () => [...repo.keys()].filter(k => k.startsWith('b/') && k !== 'b/meta-prueba.json');
    await pA.locator('#dlg [data-x]').first().click(); await pA.waitForTimeout(400);   // se cierra el formulario para mirar Repartir
    if (process.env.FOTOS) for (const [n, w] of [['ordenador', 1280], ['movil', 390]]) { await pA.setViewportSize({ width: w, height: 1100 }); await pA.waitForTimeout(400); await pA.screenshot({ path: `${process.env.FOTOS}/repartir-${n}.png` }); }   // Hub 8.1: contador y lector
    const cont = async s => (await pA.locator(`.porrep .${s} [data-v]`).getAttribute('data-v').catch(() => '?'));
    const prm = await cont('m'), prr = await cont('r'), txR = await pA.locator('#app').innerText();
    paso(!errA.length && prm === '3' && prr === '0', `contador «por repartir»: marketing sin la bolsa Fuera de zona y registros aparte (marketing: ${prm}, tiene que ser 3 · registros: ${prr}, tiene que ser 0)`);
    paso(/\(Las Palmas\)/.test(txR) && /Provincia cambiada \(decía Sevilla\)/.test(txR) && /\(Córdoba\)/.test(txR) && /Sin código postal/.test(txR),
      `lector de códigos postales: pone la provincia, avisa si no cuadra y si falta el código postal (Las Palmas: ${/\(Las Palmas\)/.test(txR) ? 'sí' : 'NO'} · cambiada: ${/decía Sevilla/.test(txR) ? 'sí' : 'NO'} · sin código postal: ${/Sin código postal/.test(txR) ? 'sí' : 'NO'})`);
    // Hub 9.3 (Juan, 21/12): los números extranjeros se marcan con su prefijo y su país; los españoles, igual que siempre
    const telsR = { uk: /\+44 7700 900 123\s*Extranjero · Reino Unido/.test(txR), corto: /Revisar número/.test(txR), es: /600 000 101/.test(txR) && !/600 000 101\s*(Extranjero|Revisar|No es)/.test(txR) };
    paso(telsR.uk && telsR.corto && telsR.es, `números extranjeros: +44 con «Extranjero · Reino Unido», el corto con «Revisar número» y el español sin marca (extranjero: ${telsR.uk ? 'sí' : 'NO'} · corto: ${telsR.corto ? 'sí' : 'NO'} · español limpio: ${telsR.es ? 'sí' : 'NO'})`);
    // Hub 8.2 (Juan, 16/12): un lead de Canarias (35001) va al CRM como centro CANARIAS y para Vanesa (el programa del CRM es de mentira)
    pedido = null; await pA.locator('[data-verp="mk-1"]').click(); await pA.locator('#crmF').click(); await pA.waitForSelector('#crmVa');
    const txC = await pA.locator('#dlg').innerText(); await pA.locator('#crmVa').click(); for (let i = 0; i < 20 && !pedido; i++) await pA.waitForTimeout(250);
    paso(!errA.length && /Vanesa Lara \(Canarias\)/.test(txC) && /CANARIAS/.test(txC) && pedido && pedido.cuerpo.D.centro === 4 && pedido.cuerpo.D.mkt === true,
      `Canarias: «Crear en el CRM» dice que va para Vanesa y manda el centro CANARIAS (diálogo: ${/Vanesa/.test(txC) ? 'dice Vanesa' : 'NO DICE VANESA'} · centro: ${pedido ? pedido.cuerpo.D.centro : 'sin pedido'})` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
    // Hub 8.4: pasado a Vanesa → sale de Repartir y va a la bolsa «Canarias · Vanesa»
    for (let i = 0; i < 20 && ![...repo.keys()].some(k => k.startsWith('g/') && k !== 'g/prueba-fz.json'); i++) await pA.waitForTimeout(250);
    const gCan = await Promise.all([...repo.keys()].filter(k => k.startsWith('g/') && k !== 'g/prueba-fz.json').map(async k => abreA(repo.get(k).b)));
    await pA.locator('#crmFin').click().catch(() => {}); await pA.waitForTimeout(300); await pA.locator('#dlg [data-x]').first().click().catch(() => {}); await pA.waitForTimeout(300);
    const prm2 = await cont('m'), nCan = await pA.locator('[data-fo="Canarias · Vanesa (bolsa)"] [data-v]').getAttribute('data-v').catch(() => '?');
    paso(!errA.length && gCan.some(g => g.can === true && g.ids.includes('mk-1')) && prm2 === '2' && nCan === '1',
      `Canarias: tras pasarlo a Vanesa sale de Repartir y va a la bolsa «Canarias · Vanesa» (bolsa: ${nCan}, tiene que ser 1 · marketing por repartir: ${prm2}, tiene que ser 2)` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
    // Hub 9.3 (Juan, 21/12): al intentar entregar la ficha de la bolsa «Canarias · Vanesa» sale un aviso; con Cancelar no se entrega
    const nE0 = [...repo.keys()].filter(k => k.startsWith('e/')).length; let avisoCan = '';
    await pA.locator('[data-fo="Canarias · Vanesa (bolsa)"]').click(); await pA.waitForTimeout(400); await pA.locator('[data-sel="mk-1"]').check(); await pA.locator('#dar').click();
    try { await pA.waitForSelector('#dlg h2', { timeout: 5000 }); avisoCan = await pA.locator('#dlg h2').innerText(); await pA.locator('#dlg [data-x]').first().click(); } catch (e) {}
    await pA.waitForTimeout(500); const nE1 = [...repo.keys()].filter(k => k.startsWith('e/')).length;
    paso(!errA.length && /CRM con Vanesa/.test(avisoCan) && nE1 === nE0, `Canarias: entregar una ficha de su bolsa avisa antes y con Cancelar no se entrega (aviso: ${avisoCan || 'NO SALE'} · entregas nuevas: ${nE1 - nE0}, tiene que ser 0)` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
    await pA.locator('[data-sel="mk-1"]').uncheck().catch(() => {}); await pA.locator('[data-fo=""]').click().catch(() => {}); await pA.waitForTimeout(300);   // vuelve a «Todas», como estaba
    await pA.locator('[data-mano]').click(); await pA.waitForSelector('#mSi');
    await pA.fill('[data-mc="nombre"]', 'Cliente Inventado 9'); await pA.fill('[data-mc="poblacion"]', 'Peñarroya Córdoba'); await pA.fill('[data-mc="tel"]', '600000001'); await pA.locator('#mSi').click();   // Concertada sin dirección: no deja
    const pideDirA = /dirección completa/.test(await pA.locator('#mErr').innerText()) && !nB().length;
    await pA.fill('[data-mc="direccion"]', 'Calle Inventada 9'); await pA.locator('#mSi').click();   // teléfono de la ficha 1: tiene que avisar
    await pA.waitForFunction(() => /ya está/.test(document.querySelector('#mErr').textContent), null, { timeout: 8000 }).catch(() => {});
    const avisaRep = /ya está/.test(await pA.locator('#mErr').innerText()) && (await pA.locator('#mSi').innerText()) === 'Crear igualmente' && !nB().length;
    await pA.fill('[data-mc="tel"]', '600000099'); await pA.selectOption('#mDia', ayer); await pA.locator('#mSi').click();
    for (let i = 0; i < 30 && !repo.has(rutaAyer); i++) await pA.waitForTimeout(300);
    const lote = nB().length ? await abreA(repo.get(nB()[0]).b) : {}, fid = ((lote.fichas || [])[0] || {}).id, dA = repo.has(rutaAyer) ? await abre(repo.get(rutaAyer).b) : { r: {} };
    const ents = await Promise.all([...repo.keys()].filter(k => k.startsWith(`e/${carpeta}/`) && k !== `e/${carpeta}/prueba1.json`).map(async k => abre(repo.get(k).b)));
    const ent = ents.find(e => e.fichas.some(f => f.id === fid)) || {};
    paso(!errA.length && avisaRep && pideDirA, `«Crear ficha a mano»: avisa si el teléfono ya está y pide la dirección para Concertada (repetido: ${avisaRep ? 'avisa' : 'NO AVISA'} · sin dirección: ${pideDirA ? 'no deja' : 'DEJA'})` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
    paso(!errA.length && lote.origen === 'A mano' && lote.tipo === 'Creada a mano' && ent.dia === ayer && ent.fichas[0].o === 'A mano' && dA.r[fid]?.k === 'prod' && (dA.h || []).some(h => h.f === fid && /creada a mano/.test(h.q) && h.cm === 1) && /CLIENTE INVENTADO 9/.test(await pA.locator('#dlg h2').innerText()),
      `«Crear ficha a mano» con Concertada de ayer: crea la ficha, la entrega ese día y guarda el resultado (origen: ${lote.origen || 'NINGUNO'} · entregada el: ${ent.dia || 'NO'} · resultado: ${(dA.r[fid] || {}).k || 'NINGUNO'})` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
    // Hub 8.1 (Juan, 16/12): creada a mano, en mayúsculas y sin acentos (la Ñ se queda), y sin «Ya tratada» por el resultado puesto al crearla
    const fi0 = (lote.fichas || [])[0] || {}, tocA = await pA.locator('#dlg .chip.toc').count();
    paso(!errA.length && fi0.nombre === 'CLIENTE INVENTADO 9' && fi0.poblacion === 'PEÑARROYA CORDOBA' && fi0.direccion === 'CALLE INVENTADA 9' && tocA === 0,
      `«Crear ficha a mano»: en mayúsculas y sin acentos, y sin «Ya tratada» (nombre: ${fi0.nombre} · población: ${fi0.poblacion} · «Ya tratada»: ${tocA ? 'SALE' : 'no sale'})`);
    await pA.locator('#dlg [data-x]').first().click(); await pA.locator('[data-mano]').click(); await pA.waitForSelector('#mSi');
    await pA.fill('[data-mc="nombre"]', 'Cliente Inventado 10'); await pA.fill('[data-mc="tel"]', '600000010'); await pA.selectOption('#mQue', 'sin'); await pA.locator('#mSi').click();
    for (let i = 0; i < 30 && nB().length < 2; i++) await pA.waitForTimeout(300);
    await pA.locator('#dlg [data-x]').first().click().catch(() => {}); await pA.waitForTimeout(300);
    const enRepartir = /CLIENTE INVENTADO 10/.test(await pA.locator('#app').innerText());
    paso(!errA.length && nB().length === 2 && enRepartir, `«Crear ficha a mano» sin repartir: queda en Repartir (${enRepartir ? 'sale' : 'NO SALE'})` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
    // Hub 9.0: la administradora programa una llamada para la teleoperadora (ficha sin repartir) y la ve en el CALENDARIO del equipo
    await pA.locator('#nav [data-t="reparto"]').click(); await pA.locator('[data-verp="mk-2"]').click(); await pA.locator('#progF').click(); await pA.waitForSelector('#llSi');
    const paraA = await pA.locator('#llP option:checked').innerText().catch(() => '');
    await pA.fill('#llD', manana); await pA.fill('#llH', '12:00'); await pA.locator('#llSi').click();
    for (let i = 0; i < 20 && (await abre(repo.get(rutaLL).b)).ll.length < 3; i++) await pA.waitForTimeout(250);
    const LL3 = (await abre(repo.get(rutaLL).b)).ll, deA = LL3.find(x => x.f === 'mk-2') || {}, histA = /Llamada programada para el/.test(await pA.locator('#dlg').innerText().catch(() => ''));
    await pA.locator('#dlg [data-x]').first().click().catch(() => {}); await pA.locator('#nav [data-t="cal"]').click(); await pA.waitForSelector('.calg');
    if (manana.slice(0, 7) !== hoy.slice(0, 7)) await pA.locator(`[data-cm="${manana.slice(0, 7)}"]`).first().click();
    await pA.locator(`[data-cd="${manana}"]`).click(); await pA.waitForTimeout(300);
    const txA = await pA.locator('#app').innerText(), filtroA = await pA.locator('[data-calp]').count();
    paso(!errA.length && /PRUEBA/i.test(paraA) && deA.cu === manana + 'T12:00' && deA.p === 'Admin Prueba' && histA && /Lead Inventado 2/.test(txA) && /Cliente Inventado 3/.test(txA) && /Para Prueba/.test(txA) && filtroA === 1,
      `CALENDARIO del equipo: la administradora programa para la teleoperadora (en el archivo de ella) y ve las de todas con filtro (para: ${paraA || '?'} · guardada: ${deA.cu || 'NO'} · se ven las 2 de mañana: ${/Lead Inventado 2/.test(txA) && /Cliente Inventado 3/.test(txA) ? 'sí' : 'NO'} · filtro: ${filtroA ? 'sí' : 'NO'})` + (errA.length ? ' · ERRORES: ' + errA.join(' | ') : ''));
  } catch (e) { paso(false, 'la prueba no pudo seguir: ' + e.message.split('\n')[0] + (err.length ? ' · ERRORES: ' + err.join(' | ') : '')); }
  paso(deVerdad === 0, deVerdad ? `intentó usar el GitHub de verdad ${deVerdad} veces (bloqueado)` : 'no toca el almacén de verdad');
  await b.close();
  return fallos;
}
module.exports = prueba;
if (require.main === module) prueba().then(f => { console.log(f.length ? `TELEOPERADORAS por dentro: ${f.length} con problemas` : 'TELEOPERADORAS por dentro: todo bien'); process.exit(f.length ? 1 : 0); });
