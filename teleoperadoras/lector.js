/* TELEOPERADORAS · lector de archivos de registros. Reconoce el origen por el CONTENIDO (no por el nombre del archivo)
   y devuelve { origen, tipo, fichas }. Los PDF se leen como texto con pdf.js; los Excel, con SheetJS. No guarda ni envía nada. */
const limpiaTel = t => String(t || '').replace(/\D/g, '').replace(/^(?:00)?34(?=[6789]\d{8}$)/, ''), esTel = t => /^[6789]\d{8}$/.test(t), limpia = t => String(t ?? '').replace(/\s+/g, ' ').trim();
function leeExcel(filas) {
  const h = filas[0].map(x => limpia(x).toLowerCase()), P1 = ['pk', 'sexo', 'nombre', 'apellidos', 'cp', 'telefono'], sin = x => x.normalize('NFD').replace(/[̀-ͯ]/g, ''), H = h.map(sin);
  const col = (...n) => n.map(x => H.indexOf(x)).find(i => i >= 0) ?? -1, p2 = H.includes('userid') && H.includes('all_mobile'), p1 = !p2 && P1.every(x => H.some(y => y.startsWith(x)));
  if (!p1 && !p2) return { origen: null, tipo: 'Excel', fichas: [] };
  const C = p2 ? { id: col('userid'), n: col('all_firstname'), a: col('all_lastname'), s: col('all_gender'), e: col('all_age'), t: col('all_mobile'), cp: col('all_zip'), po: col('all_city'), pr: col('all_prov_name') }
    : { id: col('pk'), n: col('nombre'), a: col('apellidos'), s: col('sexo'), e: col('edad'), t: H.findIndex(x => x.startsWith('telefono')), cp: col('cp'), po: H.findIndex(x => x.startsWith('poblacion')), pr: H.findIndex(x => x.startsWith('provincia')) };
  const fichas = filas.slice(1).filter(f => f.some(x => limpia(x))).map(f => ({ ref: limpia(f[C.id]), nombre: limpia([f[C.n], f[C.a]].map(limpia).join(' ')), sexo: limpia(f[C.s]), edad: limpia(f[C.e]), tels: [limpiaTel(f[C.t])].filter(esTel), cp: limpia(f[C.cp]).padStart(5, '0'), poblacion: limpia(f[C.po]), provincia: limpia(f[C.pr]) }));
  return { origen: p2 ? 'Proveedor 2' : 'Proveedor 1', tipo: 'Excel', fichas };
}
async function leePdf(doc) {
  const P = []; for (let i = 1; i <= doc.numPages; i++) P.push((await (await doc.getPage(i)).getTextContent()).items.filter(x => x.str.trim()).map(x => ({ p: i, y: x.transform[5], x: x.transform[4], w: x.width, t: limpia(x.str) })).sort((a, b) => b.y - a.y || a.x - b.x));
  const L = P.flat(), hay = r => L.some(x => r.test(x.t)), tv = hay(/^FICHA DE CLIENTE TELEVENTA/), ls = L.map(x => x.t.match(/^LISTADO DE CLIENTES (GUIA|MOVIL)/)).find(Boolean);
  if (!tv && !ls) return { origen: null, tipo: 'PDF', fichas: [] };
  const fichas = [];
  if (tv) {
    const R = /^(NOMBRE|CÓDIGO CLIENTE|TELÉFONO|TITULARES|GUIA|NIF|FECHA NACIMIENTO|PRIORIDAD|DIRECCIÓN|LOCALIDAD|CÓDIGO POSTAL|PUNTOS):?$/; let b = [];
    const cierra = () => { if (!b.some(x => x.t === 'NOMBRE:')) { b = []; return; } const et = b.filter(x => R.test(x.t) && !(x.t === 'GUIA' && !/:$/.test(x.t) && !b.some(y => y.t === 'TITULARES:' && Math.abs(y.y - x.y) < 3))), fin = b.find(x => /^ARTÍCULOS DE VENTAS/.test(x.t)), cab = fin ? b.slice(0, b.indexOf(fin)) : b, v = {};
      et.filter(x => cab.includes(x)).forEach(e => { const k = e.t.replace(':', ''), der = et.filter(o => o.p === e.p && Math.abs(o.y - e.y) < 3 && o.x > e.x).map(o => o.x).sort((a, c) => a - c)[0] || 1e4, abajo = Math.max(-1, ...et.filter(o => o.p === e.p && o.y < e.y - 3).map(o => o.y)); v[k] = cab.filter(o => o.p === e.p && !et.includes(o) && o.x >= e.x - 2 && o.x < der - 1 && o.y <= e.y + 3 && o.y > abajo + 3).map(o => o.t).join(' '); });
      const com = fin ? b.slice(b.indexOf(fin)) : [], filasC = {}; com.forEach(o => (filasC[o.p + '|' + Math.round(o.y)] ||= []).push(o));
      fichas.push({ ref: limpia(v['CÓDIGO CLIENTE']), nombre: limpia(v.NOMBRE), titulares: limpia(v.TITULARES), nif: limpia(v.NIF), nacimiento: limpia(v['FECHA NACIMIENTO']), direccion: limpia(v['DIRECCIÓN']), poblacion: limpia(v.LOCALIDAD), cp: limpia(v['CÓDIGO POSTAL']), puntos: limpia(v.PUNTOS), tels: [...new Set((v['TELÉFONO'] || '').split(/\s+/).map(limpiaTel).filter(esTel))], compras: Object.values(filasC).filter(f => f.some(o => /^\d{2}\/\d{2}\/\d{4}$/.test(o.t)) && f.some(o => /€$/.test(o.t))).map(f => f.map(o => o.t)) }); b = []; };
    L.forEach(x => { if (/^FICHA DE CLIENTE TELEVENTA/.test(x.t)) cierra(); b.push(x); }); cierra();
  } else P.forEach(pg => { const tit = pg.find(x => x.t === 'Nombre'), q = pg.filter(x => !tit || x.y < tit.y - 3), T = q.filter(x => esTel(limpiaTel(x.t)) && q.some(o => /^\d{5}$/.test(o.t) && Math.abs(o.y - x.y) < 3 && o.x < x.x && o.x > x.x - 110) );
    T.forEach((t, i) => { const bajo = T[i + 1] ? T[i + 1].y + 6 : -1, r = q.filter(o => o.y <= t.y + 4 && o.y > Math.max(bajo, t.y - 50)), l = r.filter(o => Math.abs(o.y - t.y) < 3), f = l.find(o => /\(\d*\)$/.test(o.t)), cp = l.filter(o => /^\d{5}$/.test(o.t) && o.x < t.x).pop(), loc = l.filter(o => o.x < cp.x - 4 && (!f || o.x > f.x + 4)).pop(), xf = f ? f.x : 185, xl = loc ? loc.x : cp.x, en = (a, b) => r.filter(o => o.x >= a - 3 && o.x < b - 3 && o !== f && !/^\d{5,7}$/.test(o.t)).map(o => o.t).join(' '), ref = r.find(o => /^\d{4,7}$/.test(o.t) && o.x < 60) || null, m = f ? f.t.match(/^(\d{2}\/\d{2}\/\d{4})?.*\((\d*)\)$/) : null;
      fichas.push({ ref: ref ? ref.t : '', nombre: limpia(en(40, xf)), nacimiento: m && m[1] || '', edad: m && m[2] || '', direccion: limpia(en(xf + 6, xl)), poblacion: limpia(en(xl, cp.x)), cp: cp.t, tels: [limpiaTel(t.t)] }); }); });
  return { origen: 'Engloba', tipo: tv ? 'Televenta' : ls[1] === 'GUIA' ? 'Guía' : 'Móvil', fichas };
}
