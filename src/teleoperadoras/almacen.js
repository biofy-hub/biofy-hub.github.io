/* TELEOPERADORAS · almacén privado (Juan, 30/11/2026). Todo va comprimido y CIFRADO; en GitHub solo se ven códigos.
   b/<lote>.json            archivo de registros subido          llave de administrar (K.ak)
   cfg/ruta.json            rutas y por dónde vamos              llave de administrar
   e/<carpeta>/<t>.json     fichas entregadas a una persona      llave de esa persona (no se reescribe)
   m/<carpeta>.json         fichas que se le han pasado a otra   llave de esa persona (la escribe quien administra)
   d/<carpeta>/<día>.json   sus resultados de un día y su envío  llave de esa persona
   l/<carpeta>.json         sus llamadas programadas (Hub 9.0)   llave de esa persona (la escribe ella, o quien administra)
   Una teleoperadora solo lleva su llave: no puede abrir las fichas de las demás. Quien administra las lleva todas. */
window.TLAlmacen = async function (K) {
  const API = `https://api.github.com/repos/${K.o}/${K.r}`, H = { Authorization: 'Bearer ' + K.t, Accept: 'application/vnd.github+json' };
  const u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), b64 = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t); };
  const pausa = ms => new Promise(ok => setTimeout(ok, ms));
  const flujo = async (b, T) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(T)).arrayBuffer());
  const llaves = {}, aes = k => llaves[k] ||= crypto.subtle.importKey('raw', u8(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function cierra(k, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)), z = await flujo(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip')), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(k), z)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
  async function abre(k, b) { const z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, await aes(k), b.subarray(12)); return JSON.parse(new TextDecoder().decode(await flujo(new Uint8Array(z), new DecompressionStream('gzip')))); }
  const carpeta = async uid => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('biofy-teleoperadoras/' + uid)))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');

  const gente = K.rol === 'admin' ? K.gente : [K.yo];
  for (const g of gente) g.c = await carpeta(g.uid);
  const deCarpeta = Object.fromEntries(gente.map(g => [g.c, g]));
  // Con qué llave se abre cada ruta (null: no es para esta persona y ni se descarga)
  const llaveDe = p => { const m = p.match(/^(?:e|d)\/([0-9a-f]{16})\/[\w-]+\.json$|^[ml]\/([0-9a-f]{16})\.json$/); if (m) { const g = deCarpeta[m[1] || m[2]]; return g ? g.tk : null; } return K.ak && /^((?:b|g)\/[\w-]+|cfg\/\w+)\.json$/.test(p) ? K.ak : null; };

  /* Copia local de lo descargado (cifrado, tal cual está en GitHub), para no bajarlo cada vez */
  let db = null;
  try { db = await new Promise((ok, mal) => { const r = indexedDB.open('biofy_teleop', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); setTimeout(() => ok(null), 3000); }); } catch (e) {}
  const idb = (modo, fn) => db ? new Promise(ok => { try { const r = fn(db.transaction('b', modo).objectStore('b')); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch (e) { ok(null); } }) : Promise.resolve(null);

  const A = { gente, datos: {}, sha: {}, viejos: {}, error: '', carpeta };
  async function baja(sha) {
    const g = await idb('readonly', s => s.get(sha)); if (g) return g;
    const r = await fetch(`${API}/git/blobs/${sha}`, { headers: { ...H, Accept: 'application/vnd.github.raw+json' } });
    if (!r.ok) throw new Error('No se puede leer el almacén (' + r.status + ').');
    const b = new Uint8Array(await r.arrayBuffer()); idb('readwrite', s => s.put(b, sha)); return b;
  }
  let etag = null, enCurso = null;
  // Trae lo que haya cambiado. Devuelve true si hay algo nuevo. (Con etag: si nada cambia, GitHub no lo cuenta.)
  A.trae = () => enCurso ||= (async () => {
    const r = await fetch(`${API}/git/trees/main?recursive=1`, { headers: { ...H, ...(etag ? { 'If-None-Match': etag } : {}) }, cache: 'no-store' });
    if (r.status === 304) { A.error = ''; return false; }
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 || r.status === 404 ? 'El almacén no responde (' + r.status + '). Avisa a Juan: puede haber caducado su llave o haber demasiadas peticiones.' : 'No se puede leer el almacén (' + r.status + ').');
    const T = (await r.json()).tree.filter(x => x.type === 'blob' && llaveDe(x.path)), hay = new Set(T.map(x => x.path)), cola = T.filter(x => A.sha[x.path] !== x.sha && !(A.viejos[x.path] || new Set()).has(x.sha));
    let cambios = 0, fallo = null;
    await Promise.all([...Array(6)].map(async () => { for (let x; (x = cola.shift());) { try { const antes = A.sha[x.path], b = await baja(x.sha); if (A.sha[x.path] !== antes) continue; const dato = await abre(llaveDe(x.path), b); pon(x.path, x.sha, dato); cambios++; } catch (e) { fallo = e; } } }));
    // Borrados (un archivo de registros quitado): se olvidan, salvo lo recién escrito aquí, que puede tardar en salir
    for (const p of Object.keys(A.sha)) if (!hay.has(p) && Date.now() - (A.escrito[p] || 0) > 60e3) { delete A.sha[p]; delete A.datos[p]; cambios++; }
    if (fallo) throw fallo;
    etag = r.headers.get('etag'); A.error = ''; return cambios > 0;
  })().catch(e => { A.error = e instanceof TypeError ? 'Sin conexión. Lo que marques se guarda en este ordenador y se sube al volver.' : e.message; return false; }).finally(() => { enCurso = null; });
  A.escrito = {};
  function pon(p, sha, dato) { if (A.sha[p]) (A.viejos[p] ||= new Set()).add(A.sha[p]); (A.viejos[p] || new Set()).delete(sha); A.sha[p] = sha; A.datos[p] = dato; }
  async function remoto(p) {
    const r = await fetch(`${API}/contents/${p}?t=${Date.now()}`, { headers: H, cache: 'no-store' });
    if (r.status === 404) return { sha: null, dato: null };
    if (!r.ok) throw new Error('No se puede leer el almacén (' + r.status + ').');
    const sha = (await r.json()).sha; return { sha, dato: sha === A.sha[p] ? A.datos[p] : await abre(llaveDe(p), await baja(sha)) };
  }
  // Escribe. «une(remoto, mío)» decide qué queda si otra persona lo cambió mientras tanto.
  A.escribe = async (p, dato, une) => {
    let mio = dato;
    for (let n = 0; n < 8; n++) {
      const b = await cierra(llaveDe(p), mio), r = await fetch(`${API}/contents/${p}`, { method: 'PUT', headers: H, body: JSON.stringify({ message: '·', content: b64(b), branch: 'main', ...(A.sha[p] ? { sha: A.sha[p] } : {}) }) });
      if (r.ok) { const s = (await r.json()).content.sha; A.escrito[p] = Date.now(); pon(p, s, mio); idb('readwrite', x => x.put(b, s)); return mio; }
      if (![409, 422, 429, 403, 502, 503].includes(r.status)) throw new Error('No se ha podido guardar (' + r.status + ').');
      if (r.status === 403 || r.status === 429) { if (n > 2) throw new Error('GitHub pide esperar un poco. Se reintenta solo.'); await pausa(4000 * (n + 1)); continue; }
      await pausa(300 + Math.random() * 900 * (n + 1));
      const x = await remoto(p);
      if (x.sha !== (A.sha[p] || null)) { if (x.dato && une) mio = une(x.dato, mio); if (x.sha) pon(p, x.sha, x.dato); else delete A.sha[p]; }
    }
    throw new Error('No se ha podido guardar: hay mucho movimiento a la vez. Se reintenta solo.');
  };
  A.quita = async p => { const r = await fetch(`${API}/contents/${p}`, { method: 'DELETE', headers: H, body: JSON.stringify({ message: '·', sha: A.sha[p], branch: 'main' }) }); if (!r.ok) throw new Error('No se ha podido quitar (' + r.status + ').'); (A.viejos[p] ||= new Set()).add(A.sha[p]); delete A.sha[p]; delete A.datos[p]; };
  // Borrador en el aparato (también cifrado): lo marcado que aún no se ha subido
  A.borrador = { pon: async (p, obj) => Hub.guarda('tl_' + p, b64(await cierra(llaveDe(p), obj))), lee: async p => { const t = Hub.lee('tl_' + p); if (!t) return null; try { return await abre(llaveDe(p), u8(t)); } catch (e) { return null; } }, quita: p => Hub.guarda('tl_' + p, null) };

  /* Unir dos versiones del mismo día: gana lo último de cada ficha. Lo que su dueña marcara DESPUÉS de cerrado no entra. */
  A.uneDia = duena => (rem, mio) => {
    const o = JSON.parse(JSON.stringify(rem)), cerrado = rem.e !== 'abierta', tope = rem.env || '';
    for (const c of ['r', 'n']) for (const [id, x] of Object.entries(mio[c] || {})) { const y = (o[c] ||= {})[id]; if ((!y || x.t > y.t) && !(duena && cerrado && x.t > tope)) o[c][id] = x; }
    const k = h => h.t + h.f + h.q, ya = new Set((o.h || []).map(k)); o.h = (o.h || []).concat((mio.h || []).filter(h => !ya.has(k(h)) && !(duena && cerrado && h.t > tope))).sort((a, b) => a.t.localeCompare(b.t));
    if (duena ? (mio.e === 'enviada' || (mio.e === 'aceptada' && mio.auto)) && !cerrado : mio.v && mio.v !== rem.v) for (const c of ['e', 'env', 'ok', 'okPor', 'cerro', 'v', 'auto']) { if (mio[c] === undefined) delete o[c]; else o[c] = mio[c]; }   // auto: OK automático de mailing (Hub 7.1). Hub 7.4: este comentario estaba delante de las llaves y se comía el código (uneDia devolvía vacío)
    return o;
  };

  /* ---- Hoja de producción de QUINIELAS (Registros móviles y, desde el Hub 6.0, MKT): se rellena sola al dar el OK y sigue siendo editable ----
     Si alguien la cambió a mano, no se pisa: se avisa. «auto» recuerda lo último que se puso solo. */
  A.hoja = async (lunes, cambios, hoja = 'tel') => {   // hoja: 'tel' (concertación) o 'mail' (mailing, Hub 7.0)
    const Q = Hub.llave('quinielas'); if (!Q || !Q.hk || !Q.t) return { ok: false, motivo: 'sin llave' };
    const url = `https://api.github.com/repos/${Q.o}/${Q.r}/contents/h/${hoja}/${lunes}.json`, HQ = { Authorization: 'Bearer ' + Q.t, Accept: 'application/vnd.github+json' }, k = await aes(Q.hk), aMano = [];
    for (let n = 0; n < 5; n++) {
      const r = await fetch(url + '?t=' + Date.now(), { headers: HQ, cache: 'no-store' }); if (!r.ok && r.status !== 404) throw new Error('No se puede leer la hoja de QUINIELAS (' + r.status + ').');
      let sha = null, x = { v: 1, hoja, semana: lunes, datos: {} };
      if (r.ok) { const j = await r.json(), e = JSON.parse(new TextDecoder().decode(u8(j.content.replace(/\n/g, '')))); sha = j.sha; x = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(e.i) }, k, u8(e.c)))); }
      aMano.length = 0; let toca = false; const igual = (a, b) => a.every((z, i) => (z || 0) === (b[i] || 0));
      // Dos tramos de la fila: «Registros móviles» (casillas 0-4, «auto») y, desde el Hub 6.0, «MKT» (5-9 y F. ZONA en la 10, «autoM») con los leads de marketing.
      // Las demás casillas de la fila no se tocan.
      // Hoja de Mailing (Hub 7.0, Juan, 11/12): solo «MKT» (casillas 0-5: CED, NUL, ERR, NO LOC, DEMO, VENT). «Demos com» (6-11) no se toca nunca: se rellena a mano.
      const tramos = (v, vm) => hoja === 'mail' ? [[[0, 1, 2, 3, 4, 5], 'auto', v, true]] : [[[0, 1, 2, 3, 4], 'auto', v, false], [[5, 6, 7, 8, 9, 10], 'autoM', vm, true]];
      for (const { uid, dia, v, vm } of cambios) for (const [pos, ak, val, mkt] of tramos(v, vm)) {
        const fila = (x.datos[uid] || {})[dia], act = pos.map(n => (fila || [])[n] || 0), aut = ((x[ak] ||= {})[uid] || {})[dia], nue = val || pos.map(() => 0);
        if (mkt && !val && !aut) continue;   // MKT que nunca se puso sola: no se toca (puede estar a mano)
        if (igual(act, nue) && (aut ? igual(aut, nue) : !val)) continue;
        if (!igual(act, nue) && !(aut ? igual(act, aut) : act.every(z => !z))) { if (!aMano.includes(uid)) aMano.push(uid); continue; }
        const nf = (fila || []).slice(); while (nf.length < Math.max(10, pos[pos.length - 1] + 1)) nf.push(0); pos.forEach((n, i) => { nf[n] = nue[i] || 0; });
        (x.datos[uid] ||= {})[dia] = nf; (x[ak][uid] ||= {})[dia] = nue; toca = true;
      }
      if (!toca) return { ok: true, aMano };
      x.guardada = new Date().toISOString(); x.quien = 'TELEOPERADORAS'; x.disp = 'teleop';
      const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(x))));
      const w = await fetch(url, { method: 'PUT', headers: HQ, body: JSON.stringify({ message: `Hoja ${hoja} ${lunes}`, content: b64(new TextEncoder().encode(JSON.stringify({ v: 1, i: b64(iv), c: b64(c) }))), ...(sha ? { sha } : {}) }) });
      if (w.ok) return { ok: true, aMano }; if (![409, 422].includes(w.status)) throw new Error('No se ha podido rellenar la hoja de QUINIELAS (' + w.status + ').'); await pausa(500 + Math.random() * 1200);
    }
    throw new Error('No se ha podido rellenar la hoja de QUINIELAS. Se reintenta solo.');
  };
  return A;
};
