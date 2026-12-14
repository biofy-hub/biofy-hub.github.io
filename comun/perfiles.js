/* Biofy Hub · perfiles por módulo y qué llaves lleva cada uno.
   Lo usan a la vez el panel de Accesos (en el navegador) y scripts/montar.mjs (en el Mac),
   para que los llaveros salgan siempre iguales. Aquí no va ninguna clave: solo las reglas.
   Un perfil nuevo (una «zona» que capar) se añade aquí y en el módulo que lo use. */
(function (g) {
  // Tipo de cada persona (Juan, 23/11): sirve para filtrar (p. ej., quién hace quiniela) y para administración.
  g.HUB_TIPOS = ['Comercial', 'Comercial VIP', 'Consultor Técnico', 'Instalador', 'Teleoperadora', 'Teleoperadora Mailing', 'Coord. Teleoperadoras', 'Coord. Mailing', 'Jefe de equipo', 'Administración', 'Dirección', 'Marketing', 'Practicante', 'Dispositivo'];
  // Equipo de cada persona (Juan, 24/11): un jefe de equipo solo ve las quinielas de su equipo; la hoja de producción va por equipo.
  g.HUB_EQUIPOS = ['Córdoba', 'Alicante', 'VIP', 'Consultores técnicos', 'Instaladores', 'Teleoperadoras', 'Mailing'];
  // Si no tiene equipo puesto, se deduce del tipo (y del cargo, para Alicante).
  g.HUB_EQUIPO_DE = u => u.equipo || (/VIP/i.test(u.tipo || '') ? 'VIP' : /Instalador/i.test(u.tipo || '') ? 'Instaladores' : /Consultor/i.test(u.tipo || '') ? 'Consultores técnicos'
    : /Mailing/i.test(u.tipo || '') ? 'Mailing' : /Teleoperadora/i.test(u.tipo || '') ? 'Teleoperadoras' : /Alicante/i.test(u.rol || '') ? 'Alicante' : /Comercial/i.test(u.tipo || '') ? 'Córdoba' : '');
  // Hojas de producción que se rellenan a mano (Juan, 24/11): las de las coordinadoras de teleoperadoras y de mailing.
  g.HUB_HOJAS = { tel: 'Teleoperadoras', mail: 'Mailing' };
  // Hojas de producción que puede ver un jefe, elegidas en ACCESOS (Juan, 30/11). Sin elegir ninguna: la de su equipo, como siempre.
  g.HUB_VER_HOJAS = { cor: { nombre: 'Comerciales Córdoba', hoja: 'com', equipo: 'Córdoba' }, ali: { nombre: 'Comerciales Alicante', hoja: 'com', equipo: 'Alicante' }, vip: { nombre: 'VIP', hoja: 'vip', equipo: 'VIP' },
    tec: { nombre: 'Consultores técnicos', hoja: 'tec', equipo: 'Consultores técnicos' }, inst: { nombre: 'Instaladores', hoja: 'inst', equipo: 'Instaladores' }, tel: { nombre: 'Teleoperadoras', hoja: 'tel' }, mail: { nombre: 'Mailing', hoja: 'mail' } };
  // Formularios con acceso elegido (Juan, 09/12): solo los ve quien tenga su casilla marcada en ACCESOS (y los uid de su "siempreVen").
  // Al añadir un formulario así, se pone aquí su id (el nombre de su .json en ~/formularios/forms) y su nombre.
  g.HUB_FORMS_ELEGIDOS = { 'consultor-tecnico': 'Aspirantes a Consultor Técnico' };
  // permiso → perfiles posibles, de menos a más. El primero de cada lista es el más limitado.
  g.HUB_PERFILES = {
    pizarra:     [{ id: 'ver',       nombre: 'Solo ver' },            { id: 'admin', nombre: 'Administrar (subir PDF, fotos, versiones)' }],
    dashboard:   [{ id: 'jefe',      nombre: 'Ver y guardar versiones' }, { id: 'admin', nombre: 'Administrar (además renombrar y borrar)' }],
    formularios: [{ id: 'responder', nombre: 'Solo responder' },      { id: 'panel', nombre: 'Ver las respuestas' }],
    curso:       [{ id: 'alumno',    nombre: 'Alumno' }],
    // Productos (Juan, 23/11): ver las fichas; administrar = además ver las eliminadas y elegir qué fichas se ven
    // (guardarlo pide además ser administrador del Hub, que es quien tiene la llave de publicar).
    fichas:      [{ id: 'ver',       nombre: 'Ver las fichas' },      { id: 'admin', nombre: 'Administrar (eliminadas y qué fichas se ven)' }],
    // Quinielas (Juan, 23/11): Usuario = solo la suya; Jefe = todas y la hoja, sin quiniela propia; Admin = todo
    // (además puede rellenar la de otra persona). Van cifradas: «Usuario» no tiene la llave para leer las de los demás.
    // 24/11: Jefe = solo su equipo; «Ver todas» = administración y dirección (todas las quinielas y todas las hojas);
    // las coordinadoras de teleoperadoras y de mailing solo rellenan su hoja de producción (no ven quinielas).
    quinielas:   [{ id: 'rellenar',  nombre: 'Usuario (solo su quiniela)' }, { id: 'hojatel', nombre: 'Coord. teleoperadoras (rellena su hoja de producción)' },
                  { id: 'hojamail', nombre: 'Coord. mailing (rellena su hoja de producción)' }, { id: 'jefe', nombre: 'Jefe (las de su equipo y su hoja)' },
                  { id: 'ver', nombre: 'Ver todas (quinielas y hojas de producción)' }, { id: 'todas', nombre: 'Admin (todo)' }],
    // Comunidad (Juan, 26/11): novedades para el personal. Editar = textos, imágenes, colores y qué pestañas se ven.
    comunidad:   [{ id: 'ver', nombre: 'Ver' }, { id: 'editar', nombre: 'Editar (contenido y qué pestañas se ven)' }],
    // Teleoperadoras (Juan, 01/12): Usuario = rellena las fichas que le dan; Jefe = sube, reparte, revisa, da el OK y tiene sus fichas (Miriam);
    // Admin = administra y, además, Panel y exportar.
    teleoperadoras: [{ id: 'tele', nombre: 'Usuario (rellena las fichas que le da el jefe)' }, { id: 'coord', nombre: 'Jefe (sube, reparte, revisa y tiene sus fichas)' }, { id: 'admin', nombre: 'Admin (administra, con Panel y exportar; sin fichas propias)' }],
    // Ventas de mantenimiento (Juan, 01/12): un solo permiso. Quien lo tiene ve las ventas y cambia su estado.
    mantenimientos: [{ id: 'gestionar', nombre: 'Con acceso (ver y cambiar el estado)' }],
    // Novedades (Juan, 02/12): ofertas y avisos del trabajo. Ver = las publicaciones de su grupo; Publicar = además publicar y elegir para quién.
    novedades: [{ id: 'ver', nombre: 'Ver (las de su grupo)' }, { id: 'publicar', nombre: 'Publicar (y elegir quién lo ve)' }]
  };
  // Novedades: para quién es cada publicación. Cada grupo tiene su propia llave: quien no es del grupo no puede abrirla.
  g.HUB_NOV_GRUPOS = { com: 'Comerciales', vip: 'Comerciales VIP', tec: 'Consultores técnicos', inst: 'Instaladores', tel: 'Teleoperadoras', mail: 'Mailing', ofi: 'Oficina (administración, dirección y marketing)' };
  g.HUB_NOV_GRUPO = u => { const t = u.tipo || '';
    return /VIP/i.test(t) ? 'vip' : /Consultor/i.test(t) ? 'tec' : /Instalador/i.test(t) ? 'inst' : /Mailing/i.test(t) ? 'mail' : /Teleoperadora/i.test(t) ? 'tel'
      : /^(Comercial|Jefe de equipo)$/i.test(t) ? 'com' : 'ofi'; };

  // Llaves de cada persona según sus permisos. S = secretos de los módulos (solo los tienen el Mac y los administradores del Hub).
  g.HUB_LLAVES = function (w, S) {
    const L = {};
    if (w.pizarra === 'admin') L.pizarra = { read: S.pizarra.write_token, write: S.pizarra.write_token };
    else if (w.pizarra === 'ver') L.pizarra = { read: S.pizarra.read_token };
    if (w.dashboard === 'admin') L.dashboard = { read: S.dashboard.write_token, write: S.dashboard.write_token, role: 'admin' };
    else if (w.dashboard === 'jefe') L.dashboard = { read: S.dashboard.read_token, write: S.dashboard.write_token, role: 'jefe' };
    if (w.formularios === 'panel') L.formularios = { t: S.formularios.token, k: S.formularios.priv };
    else if (w.formularios === 'responder') L.formularios = { t: S.formularios.token };
    if (w.curso) L.curso = { clave: S.curso };
    if (S.fichas && w.fichas === 'admin') L.fichas = { ver: S.fichas.ver, admin: S.fichas.admin };
    else if (S.fichas && w.fichas === 'ver') L.fichas = { ver: S.fichas.ver };
    if (S.quinielas && S.quinielas.token && ['rellenar', 'hojatel', 'hojamail', 'jefe', 'ver', 'todas'].includes(w.quinielas)) {
      const Q = S.quinielas, eq = Q.equipo || [], sinQk = m => ({ uid: m.uid, nombre: m.nombre, rol: m.rol, tipo: m.tipo, equipo: m.equipo });
      L.quinielas = { t: Q.token, o: Q.owner, r: Q.repo, pub: Q.pub, vapid: Q.vapid || null, pubEq: Q.pubEq || {} };
      // Admin: lee todas y lleva la llave de cada usuario (para rellenarle la quiniela y que él pueda releerla).
      if (w.quinielas === 'todas') Object.assign(L.quinielas, { priv: Q.priv, equipo: eq, jefes: Q.jefes || [], bajas: Q.bajas || [], hk: Q.hk, hojas: Q.hojas });
      if (w.quinielas === 'ver') Object.assign(L.quinielas, { priv: Q.priv, equipo: eq.map(sinQk), jefes: (Q.jefes || []).map(sinQk), bajas: (Q.bajas || []).map(m => ({ ...sinQk(m), baja: m.baja, oculta: m.oculta })), hk: Q.hk, hojas: Q.hojas });
      // Coordinadoras: solo su hoja (la llave de las hojas y su lista de chicas), sin llave para leer quinielas
      if (w.quinielas === 'hojatel' || w.quinielas === 'hojamail') { const h = w.quinielas === 'hojatel' ? 'tel' : 'mail'; Object.assign(L.quinielas, { hk: Q.hk, hojas: { [h]: (Q.hojas || {})[h] || [] }, soloHoja: h }); }
      // Jefe: su equipo se pone en HUB_CONTENIDO (hace falta saber quién es)
    }
    // Comunidad: su carpeta va en el almacén privado de las quinielas (c/), cifrada con su propia llave
    if (S.comunidad && S.comunidad.t && ['ver', 'editar'].includes(w.comunidad)) L.comunidad = { t: S.comunidad.t, o: S.comunidad.o, r: S.comunidad.r, k: S.comunidad.k };
    // Teleoperadoras: lo propio de cada persona se añade en HUB_CONTENIDO. La de administrar lleva la llave de todas.
    if (S.teleoperadoras && S.teleoperadoras.token && ['tele', 'coord', 'admin'].includes(w.teleoperadoras)) { const T = S.teleoperadoras;
      L.teleoperadoras = { t: T.token, o: T.owner, r: T.repo, rol: w.teleoperadoras === 'tele' ? 'tele' : 'admin', ...(w.teleoperadoras !== 'tele' ? { ak: T.ak, gente: T.gente || [] } : {}), ...(T.crm ? { crm: T.crm } : {}) }; }   // crm: programa «biofy-crm» (14/12)
    // Ventas de mantenimiento: solo la llave del equipo Instaladores y sus nombres; no abre las quinielas de los demás
    if (S.quinielas && S.quinielas.token && w.mantenimientos === 'gestionar') { const Q = S.quinielas;
      L.mantenimientos = { t: Q.token, o: Q.owner, r: Q.repo, privEq: (Q.privEq || {}).Instaladores || null, gente: Q.instaladores || [] }; }
    // Novedades: todos llevan la llave de «Todos»; la de su grupo se pone en HUB_CONTENIDO. Quien publica lleva todas.
    if (S.novedades && S.novedades.t && ['ver', 'publicar'].includes(w.novedades)) { const N = S.novedades;
      L.novedades = { t: N.t, o: N.o, r: N.r, k: w.novedades === 'publicar' ? { ...N.k } : { todos: N.k.todos } }; }
    if (w.hub === 'admin') L.hub = { clave: S.hub.clave, gh: S.hub.gh || null };
    return L;
  };

  // Lo que va dentro del llavero de cada persona.
  g.HUB_CONTENIDO = function (u, S) {
    const webs = {};
    for (const [k, v] of Object.entries(u.webs || {})) if (v) webs[k] = v;
    if (u.sinAcceso) return null;   // ficha sin acceso al Hub (solo para salir en listas): no lleva llavero
    const dispositivo = /dispositivo/i.test(u.rol || '');
    const llaves = g.HUB_LLAVES(webs, S);
    // Quinielas: cada persona lleva además SU llave (u.qk), con la que relee sus propias quinielas, y su identificador.
    const equipo = g.HUB_EQUIPO_DE(u);
    if (llaves.quinielas && ['rellenar', 'todas', 'jefe'].includes(webs.quinielas)) Object.assign(llaves.quinielas, { propia: u.qk || null, uid: u.uid, nombreCompleto: u.nombre, tipo: u.tipo || '', equipoPropio: equipo, ...(u.quinielaVip ? { vip: true } : {}) });   // tipo: la quiniela cambia según sea (VIP, instalador)
    // Formularios con acceso elegido: va dentro de SU llavero (cifrado con su contraseña), así nadie se la pone a sí mismo
    if (llaves.formularios && Array.isArray(u.formularios)) { const el = u.formularios.filter(id => g.HUB_FORMS_ELEGIDOS[id]); if (el.length) llaves.formularios.elegidos = el; }
    if (llaves.quinielas && webs.quinielas === 'jefe') {   // Jefe: solo su equipo (su llave de equipo y su lista)
      const Q = S.quinielas || {};
      Object.assign(llaves.quinielas, { equipoJefe: equipo, privEq: (Q.privEq || {})[equipo] || null,
        bajas: (Q.bajas || []).filter(m => m.equipo === equipo).map(m => ({ uid: m.uid, nombre: m.nombre, rol: m.rol, tipo: m.tipo, equipo: m.equipo, baja: m.baja, oculta: m.oculta })),
        equipo: (Q.equipo || []).filter(m => m.equipo === equipo).map(m => ({ uid: m.uid, nombre: m.nombre, rol: m.rol, tipo: m.tipo, equipo: m.equipo }))
          .concat((Q.movidos || []).filter(m => m.equipo === equipo && !(Q.equipo || []).some(x => x.uid === m.uid && x.equipo === equipo))) });   // quien se fue a otro equipo: hasta final de ese mes (14/12)
    }
    // Hojas elegidas en ACCESOS para un jefe: la llave de cada equipo elegido (y, en las que van a mano, la de las hojas)
    const vh = (u.verHojas || []).filter(h => g.HUB_VER_HOJAS[h]);
    if (llaves.quinielas && webs.quinielas === 'jefe' && vh.length) {
      const Q = S.quinielas || {}, defs = vh.map(h => g.HUB_VER_HOJAS[h]);
      Object.assign(llaves.quinielas, { verHojas: [...new Set(defs.map(d => d.hoja))], verDelegs: defs.filter(d => d.hoja === 'com').map(d => d.equipo), privVer: defs.map(d => d.equipo && (Q.privEq || {})[d.equipo]).filter(Boolean) });
      const aMano = defs.filter(d => !d.equipo).map(d => d.hoja);
      if (aMano.length) Object.assign(llaves.quinielas, { hk: Q.hk, hojas: Object.fromEntries(aMano.map(h => [h, (Q.hojas || {})[h] || []])) });
    }
    // Compañero de coche (Juan, 30/11): los nombres de su equipo, y nada más, para elegir con quién va
    if (llaves.quinielas && ['rellenar', 'jefe'].includes(webs.quinielas)) { const Q = S.quinielas || {};
      llaves.quinielas.companeros = (Q.equipo || []).concat(Q.jefes || []).filter(m => m.equipo === equipo && m.uid !== u.uid && !m.base).map(m => m.nombre); }
    if (llaves.teleoperadoras) llaves.teleoperadoras.yo = g.HUB_TELE(u) ? { uid: u.uid, nombre: u.nombre, tk: u.tk || null, ...(u.labTel ? { lab: u.labTel } : {}) } : null;   // lab: labor (Hub 7.0)
    // Aviso de leads nuevos de marketing (Juan, 10/12; Hub 6.0): casilla de ACCESOS, solo para quien reparte (Jefe o Admin)
    if (llaves.teleoperadoras && u.avisoLeads && ['coord', 'admin'].includes(webs.teleoperadoras)) llaves.teleoperadoras.avisoMkt = true;
    if (llaves.comunidad) llaves.comunidad.uid = u.uid;
    if (llaves.novedades && webs.novedades === 'ver') { const gr = g.HUB_NOV_GRUPO(u); llaves.novedades.k[gr] = S.novedades.k[gr]; llaves.novedades.grupo = gr; }   // para el voto (un voto por persona; no se guarda quién es)
    if (S.fotos) llaves.fotos = { k: S.fotos };   // fotos de las personas (Juan, 23/11): las ve todo el Hub
    // uid (5.24, seguridad): al refrescar la sesión solo se acepta un llavero de la MISMA persona (ver listo() en nucleo.js)
    return { uid: u.uid, nombre: dispositivo ? u.nombre : u.nombre.split(' ')[0], nombreCompleto: u.nombre, perfil: u.rol || '', admin: webs.hub === 'admin', permisos: webs, llaves };
  };
  // Bajas y cambios hasta final de mes (regla de Juan, 11/12; programada el 14/12). Fechas «AAAA-MM-DD».
  g.HUB_FIN_MES = f => { const [a, m] = String(f).split('-').map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
  // Hoja de producción a mano: false = no sale; '' = sale siempre; 'AAAA-MM-DD' = sale hasta ese día (final del mes de la baja o del cambio)
  g.HUB_HASTA_HOJA = (u, h) => {
    const esta = (u.hojas || []).includes(h), fueAntes = (u.cambios || []).filter(c => c.antes && (c.antes.hojas || []).includes(h)).map(c => g.HUB_FIN_MES(c.f)).sort().pop();
    if (!esta && !fueAntes) return false;
    const tope = [u.baja && g.HUB_FIN_MES(u.baja), !esta && fueAntes].filter(Boolean).sort()[0];
    return tope || '';
  };
  // Teleoperadoras: quién recibe fichas. Las «Teleoperadora» y la «Coordinadora».
  g.HUB_TELE = u => !u.baja && !u.sinAcceso && !!u.webs && ['tele', 'coord'].includes(u.webs.teleoperadoras);
  // Antes de publicar: quien tiene Quinielas y aún no tiene su llave propia, la recibe (al azar, 32 bytes en base64).
  // y quien ve todas recibe la lista de quién tiene que rellenarla (para ver quién la ha enviado y quién no).
  g.HUB_PREPARA = function (usuarios, azar, S) {
    // Novedades (Juan, 02/12: «darle acceso a todos»): cada persona con acceso la recibe una vez, con «Ver». Si en ACCESOS se le quita, no vuelve.
    for (const u of usuarios) if (!u.baja && !u.sinAcceso && u.webs && !/dispositivo/i.test(u.rol || '') && u.webs.novedades === undefined && !u.novDada) { u.webs.novedades = u.webs.hub === 'admin' ? 'publicar' : 'ver'; u.novDada = true; }
    for (const u of usuarios) if (!u.baja && u.webs && ['rellenar', 'todas', 'jefe'].includes(u.webs.quinielas) && !u.qk) u.qk = azar();
    for (const u of usuarios) if (g.HUB_TELE(u) && !u.tk) u.tk = azar();
    // Quien tuvo fichas sigue en la lista (activa: false), para poder ver lo que hizo
    if (S && S.teleoperadoras) S.teleoperadoras.gente = usuarios.filter(u => u.tk).map(u => ({ uid: u.uid, nombre: u.nombre, tk: u.tk, activa: g.HUB_TELE(u), ...(u.labTel ? { lab: u.labTel } : {}), ...(u.baja ? { baja: u.baja, oculta: !!u.oculta } : {}) }));
    if (S && S.quinielas) {
      // quien rellena quiniela (también una ficha sin acceso con «Usuario»: el admin se la rellena)
      const ficha = u => ({ uid: u.uid, nombre: u.nombre, rol: u.rol || '', tipo: u.tipo || '', equipo: g.HUB_EQUIPO_DE(u), qk: u.qk });
      S.quinielas.equipo = usuarios.filter(u => !u.baja && u.webs && u.webs.quinielas === 'rellenar').map(ficha);
      // jefes de equipo: el admin también puede rellenarles la quiniela (Juan, 24/11), aunque no salgan en la lista de quién la debe enviar
      S.quinielas.jefes = usuarios.filter(u => !u.baja && u.webs && u.webs.quinielas === 'jefe').map(ficha);
      // Quiniela VIP además de la suya (Juan, 09/12: José Antonio Cepas). Sale como «Nombre (VIP)», equipo VIP, con su misma llave propia.
      // Va con los jefes: se puede rellenar, pero no sale en la lista de quién la debe enviar cada día.
      for (const u of usuarios) if (!u.baja && u.quinielaVip && u.webs && ['rellenar', 'jefe'].includes(u.webs.quinielas))
        S.quinielas.jefes.push({ uid: u.uid + '#vip', base: u.uid, nombre: u.nombre + ' (VIP)', rol: u.rol || '', tipo: 'VIP', equipo: 'VIP', qk: u.qk });
      // Bajas (Juan, 01/12): lo suyo se sigue viendo, marcado como baja, hasta que en ACCESOS se oculte
      S.quinielas.bajas = usuarios.filter(u => u.baja && u.qk).map(u => ({ ...ficha(u), baja: u.baja, oculta: !!u.oculta }));
      // …y su quiniela VIP, si la tenía (09/12): se marca de baja y se oculta con ella
      for (const u of usuarios) if (u.baja && u.qk && u.quinielaVip) S.quinielas.bajas.push({ uid: u.uid + '#vip', base: u.uid, nombre: u.nombre + ' (VIP)', rol: u.rol || '', tipo: 'VIP', equipo: 'VIP', qk: u.qk, baja: u.baja, oculta: !!u.oculta });
      // Instaladores de ahora y de antes (u.inst: lo ha sido), para VENTAS DE MANTENIMIENTO. Sin llaves personales.
      for (const u of usuarios) if (u.qk && g.HUB_EQUIPO_DE(u) === 'Instaladores') u.inst = true;
      S.quinielas.instaladores = usuarios.filter(u => u.inst).map(u => ({ uid: u.uid, nombre: u.nombre, ...(u.baja ? { baja: u.baja, oculta: !!u.oculta } : {}) }));
      // Quién sale en cada hoja de producción a mano, en el orden del registro (el de la hoja en papel). Con o sin acceso al Hub.
      S.quinielas.hojas = {};
      // orden: el de la hoja en papel si se dio (ordenHojas), y si no, el del registro
      // Regla de Juan (11/12, todo el Hub): la baja y quien deja la hoja (cambio en ACCESOS) siguen saliendo HASTA FINAL DE ESE MES; desde el siguiente, no.
      // «hasta» = último día que sale (la hoja lo usa con sale(p, d)). Sin «hasta», sale siempre.
      for (const h of Object.keys(g.HUB_HOJAS)) S.quinielas.hojas[h] = usuarios.map((u, i) => [u, i, g.HUB_HASTA_HOJA(u, h)]).filter(([u, , t]) => !(u.baja && u.oculta) && t !== false)
        .sort(([a, i], [b, j]) => ((a.ordenHojas || {})[h] ?? 1e3 + i) - ((b.ordenHojas || {})[h] ?? 1e3 + j)).map(([u, , t]) => ({ uid: u.uid, nombre: u.nombre, ...(t ? { hasta: t } : {}), ...(u.baja ? { baja: u.baja } : {}) }));
      // Cambio de equipo (Juan, 14/12: «en los dos sitios»): hasta final de ese mes, su jefe de antes la sigue viendo en su lista
      const mov = new Map();   // una fila por persona y equipo de antes (la última fecha)
      for (const u of usuarios) if (!u.baja && u.qk) for (const c of u.cambios || []) if (c.antes && c.antes.equipo && c.antes.equipo !== g.HUB_EQUIPO_DE(u)) {
        const k = u.uid + '|' + c.antes.equipo, t = g.HUB_FIN_MES(c.f); if (!mov.has(k) || mov.get(k).hasta < t) mov.set(k, { uid: u.uid, nombre: u.nombre, rol: u.rol || '', tipo: u.tipo || '', equipo: c.antes.equipo, hasta: t, movido: true }); }
      S.quinielas.movidos = [...mov.values()];
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
