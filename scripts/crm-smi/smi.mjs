// SMI CRM (engloba.crmsmi.com): entrar, buscar un teléfono, crear un cliente y crear su tarea LEAD DIGITAL (Juan, 14/12/2026; plan D).
// Lo usan el programa de Cloudflare (crm-worker.js) y las pruebas del Mac. Habla con el CRM como lo haría el navegador:
// pide cada pantalla, toma TODOS sus campos con su valor por defecto y cambia solo los nuestros (así no se pierde ningún campo oculto).
// El CRM es una web antigua (ASP, ISO-8859-1): los textos se envían en esa codificación.
const B = 'https://engloba.crmsmi.com/SM/';

// ---------- utilidades ----------
const latin1 = s => String(s ?? '').normalize('NFC').replace(/[^\x00-\xff]/g, c => ({ '«': '"', '»': '"', '€': 'EUR', '–': '-', '—': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '…': '...' }[c] || '?'));
const enc = s => [...latin1(s)].map(c => { const n = c.charCodeAt(0); return /[A-Za-z0-9\-_.*]/.test(c) ? c : n === 32 ? '+' : '%' + n.toString(16).toUpperCase().padStart(2, '0'); }).join('');
const cuerpo = pares => pares.map(([k, v]) => enc(k) + '=' + enc(v)).join('&');
const deLatin1 = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const attr = (tag, a) => { const m = tag.match(new RegExp('\\b' + a + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[1] ?? m[2] ?? m[3]) : null; };
const ent = s => String(s ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

// Los campos de un formulario (el que envía a «accion»), como los mandaría el navegador sin tocar nada
export function camposDe(html, accion) {
  const i = html.search(new RegExp('<form[^>]*action\\s*=\\s*"?[^">]*' + accion.replace(/[.?]/g, '\\$&'), 'i'));
  if (i < 0) throw new Error('No encuentro el formulario «' + accion + '» en el CRM (¿ha cambiado la pantalla?).');
  // En estas páginas el <form> se cierra pronto y los campos van detrás: se toma hasta el siguiente <form
  const resto = html.slice(i + 5), fin = resto.search(/<form[\s>]/i), trozo = fin < 0 ? resto : resto.slice(0, fin);
  const out = [];
  for (const m of trozo.matchAll(/<(input|select|textarea)\b([^>]*)>([\s\S]*?)(?=<(?:input|select|textarea)\b|<\/form|$)/gi)) {
    const tag = '<' + m[1] + m[2] + '>', nombre = attr(tag, 'name'); if (!nombre) continue;
    const tipo = (attr(tag, 'type') || '').toLowerCase(), t = m[1].toLowerCase();
    if (t === 'input') {
      if (['submit', 'button', 'image', 'reset', 'file'].includes(tipo)) continue;
      if ((tipo === 'checkbox' || tipo === 'radio') && !/\bchecked\b/i.test(tag)) continue;
      out.push([nombre, ent(attr(tag, 'value') ?? (tipo === 'checkbox' ? 'on' : ''))]);
    } else if (t === 'textarea') {
      out.push([nombre, ent((m[3].split(/<\/textarea>/i)[0]) || '')]);
    } else {
      const opciones = [...m[3].split(/<\/select>/i)[0].matchAll(/<option\b([^>]*)>([^<]*)/gi)].map(o => ({ v: attr('<o ' + o[1] + '>', 'value') ?? o[2].trim(), sel: /\bselected\b/i.test(o[1]) }));
      const multi = /\bmultiple\b/i.test(tag), elegidas = opciones.filter(o => o.sel);
      if (multi) elegidas.forEach(o => out.push([nombre, ent(o.v)]));
      else if (opciones.length) out.push([nombre, ent((elegidas[0] || opciones[0]).v)]);
    }
  }
  return out;
}
const pon = (pares, nombre, valor) => { const i = pares.findIndex(p => p[0] === nombre); if (i < 0) pares.push([nombre, valor]); else pares[i] = [nombre, valor]; return pares; };

// ---------- sesión ----------
export async function entra(login, password, f = fetch) {
  const galletas = new Map();
  const guarda = r => { const l = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : (r.headers.get('set-cookie') || '').split(/,(?=\s*\w+=)/); for (const c of l) { const [kv] = c.split(';'); const k = kv.split('=')[0].trim(); if (k) galletas.set(k, kv.trim()); } };
  const pide = async (ruta, datos) => {
    let url = B + ruta, r;
    for (let saltos = 0; saltos < 5; saltos++) {
      r = await f(url, { method: datos ? 'POST' : 'GET', redirect: 'manual', headers: { Cookie: [...galletas.values()].join('; '), ...(datos ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), 'User-Agent': 'Mozilla/5.0 (Biofy Hub)' }, ...(datos ? { body: datos } : {}) });
      guarda(r);
      const a = r.headers.get('location'); if (r.status >= 300 && r.status < 400 && a) { url = new URL(a, url).href; datos = null; continue; }
      break;
    }
    return { status: r.status, url, html: deLatin1(await r.arrayBuffer()) };
  };
  await pide('');
  await pide('acceso/validar.asp', cuerpo([['oferta', ''], ['id', ''], ['tarea', ''], ['contact', ''], ['reunion', ''], ['id_reunion', ''], ['s', ''], ['ss', ''], ['login', login], ['password', password]]));
  const prueba = await pide('clientes2/alta/falta.asp');
  if (prueba.status !== 200 || !/name\s*=\s*"?nombre/i.test(prueba.html)) throw new Error('El CRM no acepta el usuario técnico (¿ha cambiado la contraseña?).');
  return { pide, altaHtml: prueba.html };
}

// ---------- buscar por teléfono: códigos de cliente que lo tienen ----------
export async function buscaTelefono(S, tel) {
  const t = String(tel || '').replace(/\D/g, ''); if (t.length < 6) return [];
  const pares = pon(camposDe(S.altaHtml, 'lmodificar.asp?b=1'), 'todos_cli', t);
  const r = await S.pide('clientes2/mod/lmodificar.asp?b=1', cuerpo(pares));
  // Cada resultado es una fila con ffichacon('código') (comprobado el 14/12; «fichacon.asp?b=1» es el formulario de la página, no un resultado)
  return [...new Set([...r.html.matchAll(/ffichacon\s*\(\s*'?(\d+)'?/g)].map(m => m[1]))];
}

// ---------- crear cliente ----------
// D: { nombre, tels, dom, loc, prov, cp, centro, origenCli }. Devuelve el código del cliente nuevo.
export async function creaCliente(S, D) {
  const p = camposDe(S.altaHtml, 'alta.asp');
  const v = { nombre: D.nombre, 'nif/cif': D.nif ?? '', telefono_fijo: (D.tels || [])[0] || '', telefono_movil: (D.tels || [])[1] || '', domicilio: D.dom || '', localidad: D.loc || '', provincia: D.prov || '', codigo_postal: D.cp || '',
    observaciones: D.obs || '', zonas_prov: '1', centro_trabajo: String(D.centro || 1), origen: String(D.origenCli || 1), tipo_cliente: '1' };
  for (const [k, x] of Object.entries(v)) pon(p, k, x);
  pon(p, 'Alta', 'Grabar');
  const r = await S.pide('clientes2/alta/alta.asp', cuerpo(p));
  const id = (r.url.match(/fichacon\.asp\?(?:b|id)=(\d+)/i) || r.html.match(/fichacon\.asp\?(?:b|id)=(\d+)/i) || [])[1];
  if (!id) throw new Error('El CRM no ha devuelto el código del cliente nuevo. Respuesta: ' + r.status + ' ' + r.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200));
  return id;
}

// ---------- crear tarea LEAD DIGITAL ----------
// T: { usuario (nombre de la chica, como en el Hub), titulo, cuerpo, estado (1-7), fecha AAAA-MM-DD }
export async function creaTarea(S, cliente, T) {
  // Como el botón «Nueva Tarea» de la ficha: n_tarea.asp (pone el cliente) → envía a tareas/alta/falta.asp.
  // Abrir tareas/alta/falta.asp directamente deja cliente=-1 (error del 14/12: la tarea se grababa sin cliente)
  let r = await S.pide('clientes2/mod/n_tarea.asp?clave=' + encodeURIComponent(new Date().toLocaleString('es-ES')) + '&cliente=' + encodeURIComponent(cliente));
  r = await S.pide('tareas/alta/falta.asp', cuerpo(camposDe(r.html, 'tareas/alta/falta.asp')));
  if (camposDe(r.html, 'alta.asp').find(x => x[0] === 'cliente')?.[1] !== String(cliente)) throw new Error('La tarea del CRM no recoge el cliente ' + cliente + ': no se graba nada.');
  // «Comer» (Juan: antes de todo): la pantalla se vuelve a cargar con cal_com=1, como hace su botón
  let p = pon(pon(camposDe(r.html, 'alta.asp'), 'cal_com', '1'), 'cal_tec', '');
  r = await S.pide('tareas/alta/falta.asp', cuerpo(p));
  if (!/value\s*=\s*"?12"?[^>]*>\s*LEAD DIGITAL/i.test(r.html)) throw new Error('El CRM no enseña «LEAD DIGITAL» tras pasar a «Comer».');
  p = camposDe(r.html, 'alta.asp');
  if (p.find(x => x[0] === 'cliente')?.[1] !== String(cliente)) throw new Error('Al pasar a «Comer» se pierde el cliente ' + cliente + ': no se graba nada.');
  // Usuario: el de la chica (Miriam, siempre «MIRIAM CEPAS TO»). Se busca en la lista por nombre y primer apellido.
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const lista = [...(r.html.match(/<select[^>]*name\s*=\s*"?usuario"?[^>]*>([\s\S]*?)<\/select>/i) || ['', ''])[1].matchAll(/<option[^>]*value\s*=\s*"?(-?\d+)"?[^>]*>([^<]*)/gi)].map(m => ({ v: m[1], n: norm(ent(m[2])) }));
  const quien = norm(T.usuario).split(' ').slice(0, 2).join(' '), mios = lista.filter(o => o.v !== '-1' && o.n.startsWith(quien)), op = mios.find(o => / TO$/.test(o.n)) || mios[0];
  if (!op) throw new Error(`No encuentro a «${T.usuario}» en la lista de usuarios de la tarea del CRM.`);
  const v = { usuario: op.v, tipo: '12', titulo: T.titulo || 'Lead digital', cuerpo: T.cuerpo || '', estado: String(T.estado || 1), origen: '1', ...(T.fecha ? { fdesde: T.fecha } : {}) };
  for (const [k, x] of Object.entries(v)) pon(p, k, x);
  r = await S.pide('tareas/alta/alta.asp', cuerpo(p));
  if (r.status !== 200) throw new Error('El CRM no ha grabado la tarea (' + r.status + ').');
  return { usuario: op.n, respuesta: r.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 160) };
}

// ---------- pasar la tarea más nueva de un cliente a otra persona (Hub 8.2, Canarias → Vanesa; Juan, 16/12/2026) ----------
// La pantalla de tarea NUEVA solo enseña al usuario técnico las 9 teleoperadoras; la de MODIFICAR una tarea ya creada enseña a todos
// (159 usuarios, comprobado el 16/12). Así que: se crea la tarea como siempre y luego se abre y se le cambia el usuario.
const normU = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const usuarioDe = html => (html.match(/<form[^>]*modificar_2\.asp[\s\S]*?<select[^>]*name\s*=\s*"?usuario"?[^>]*>[\s\S]*?<option[^>]*selected[^>]*>([^<]*)/i) || [])[1];
export async function tareasDe(S, cliente) {
  const r = await S.pide('tareas/mod/almodificar.asp?frame=1&gempresa=&ccliente=1&cliente=' + encodeURIComponent(cliente));
  // Hay que enviar a «lmodificar.asp?b=1&frame=1» con esa parte: sin ella el CRM da un error 500 (16/12)
  const l = await S.pide('tareas/mod/lmodificar.asp?b=1&frame=1', cuerpo(camposDe(r.html, 'lmodificar.asp')));
  return [...new Set([...l.html.matchAll(/ffichacon\s*\(\s*'?(\d+)'?\s*,/g)].map(m => m[1]))].sort((a, b) => b - a);   // la más nueva, primero
}
export async function pasaTarea(S, cliente, quien, id) {
  const tarea = id || (await tareasDe(S, cliente))[0]; if (!tarea) throw new Error('No encuentro la tarea del cliente ' + cliente + ' para pasársela a ' + quien + '.');
  const ver = () => S.pide('tareas/mod/fichacon.asp?open=1&id=' + encodeURIComponent(tarea) + '&inicio=&perfil=&idbusq=');
  let r = await ver(), p = camposDe(r.html, 'modificar_2.asp');
  if (p.find(x => x[0] === 'cliente')?.[1] !== String(cliente)) throw new Error('La tarea ' + tarea + ' no es del cliente ' + cliente + ': no se cambia nada.');
  const lista = [...((r.html.match(/<form[^>]*modificar_2\.asp[\s\S]*?<select[^>]*name\s*=\s*"?usuario"?[^>]*>([\s\S]*?)<\/select>/i) || ['', ''])[1]).matchAll(/<option[^>]*value\s*=\s*"?(-?\d+)"?[^>]*>([^<]*)/gi)].map(m => ({ v: m[1], n: normU(ent(m[2])) }));
  const q = normU(quien), op = lista.find(o => o.v !== '-1' && o.n.startsWith(q));
  if (!op) throw new Error(`No encuentro a «${quien}» en la lista de usuarios de la tarea del CRM.`);
  pon(p, 'usuario', op.v);
  r = await S.pide('tareas/mod/modificar_2.asp', cuerpo(p));
  if (r.status !== 200) throw new Error('El CRM no ha grabado el cambio de usuario de la tarea (' + r.status + ').');
  const ahora = normU(ent(usuarioDe((await ver()).html) || ''));   // se comprueba volviendo a abrirla
  if (ahora !== op.n) throw new Error(`La tarea ${tarea} no ha quedado para ${op.n} (sigue en «${ahora || '?'}»).`);
  return { tarea, usuario: op.n };
}
