/* TELEOPERADORAS → SMI CRM: marcador «Rellenar desde el Hub» (Juan, 14/12/2026). Se instala una vez en la barra de marcadores de Chrome.
   Corre DENTRO de la web del CRM (engloba.crmsmi.com), con la sesión que la chica ya tiene abierta: no lleva ni guarda contraseñas.
   NUNCA graba: rellena y la chica revisa y pulsa «Grabar», como siempre.
   · En «Nuevo cliente» (clientes2/alta/falta.asp): antes de nada busca el teléfono en el CRM y, si ya existe, avisa. Si no, rellena la ficha.
   · En «Nueva Tarea» (tareas/alta/falta.asp; solo leads de marketing): pasa a «Comer» y rellena la tarea LEAD DIGITAL.
   Los datos llegan del Hub por la dirección (#biofyhub=…) y se quedan en el CRM (localStorage) para la tarea. Si no hay, se piden pegados. */
(async () => {
  const CLAVE = 'biofyhub_crm';
  const aviso = (t, mal) => { let d = document.getElementById('biofyhub-aviso'); if (!d) { d = document.createElement('div'); d.id = 'biofyhub-aviso'; document.body.appendChild(d); }
    d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;max-width:560px;padding:12px 16px;border-radius:12px;font:600 14px/1.4 Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);white-space:pre-line;' + (mal ? 'background:#fde8e8;color:#9b1c1c' : 'background:#e7efff;color:#1a3f9c');
    d.textContent = t; clearTimeout(aviso.t); aviso.t = setTimeout(() => d.remove(), 15000); };
  aviso('Rellenar desde el Hub: un momento…');   /* nada más pulsarlo, para que se vea que funciona (14/12) */
  const lee = s => { try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return null; } };
  /* 1. Los datos: de la dirección, de la última vez o pegados */
  let D = null; const h = location.hash.match(/biofyhub=([\w-]+)/);
  if (h) { D = lee(h[1]); history.replaceState(null, '', location.pathname + location.search); }
  if (!D) { try { D = JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) {} }
  if (!D || D.v !== 1) { const p = prompt('No encuentro los datos del Hub. Pega aquí el código que copió el botón «Clonar al CRM»:'); D = p ? lee(p.trim().replace(/^.*biofyhub=/, '')) : null; }
  if (!D || D.v !== 1) return aviso('No hay datos del Hub. Pulsa «Clonar al CRM» en la ficha del Hub y vuelve a probar.', true);
  try { localStorage.setItem(CLAVE, JSON.stringify(D)); } catch (e) {}
  /* 2. ¿En qué pantalla estamos? (puede estar dentro de un marco de la ficha) */
  const docs = []; const busca = w => { try { docs.push(w.document); for (let i = 0; i < w.frames.length; i++) busca(w.frames[i]); } catch (e) {} }; busca(window);
  const enPag = re => docs.find(d => re.test(d.location.pathname));
  const pon = (doc, nombre, valor) => { const e = doc.querySelector(`[name="${nombre}"]`); if (!e || valor === undefined || valor === null) return false; e.value = valor; e.dispatchEvent(new Event('change', { bubbles: true })); e.style.background = '#fff6c8'; return true; };
  const alta = enPag(/\/clientes2\/alta\/falta\.asp/i), tarea = enPag(/\/tareas\/alta\/falta\.asp/i);
  if (alta) {
    /* Repetidos (Juan, 14/12): avisar antes de crear. Se busca cada teléfono con el buscador de clientes del propio CRM */
    for (const t of (D.tels || []).filter(Boolean)) {
      try { const fd = new FormData(alta.forms.form_menu2 || undefined); fd.set('todos_cli', t); aviso(`Comprobando si el teléfono ${t} ya está en el CRM…`);
        const corta = new AbortController(), reloj = setTimeout(() => corta.abort(), 8000);   /* como mucho 8 segundos */
        const r = await fetch(new URL('../mod/lmodificar.asp?b=1', alta.location.href), { method: 'POST', body: fd, credentials: 'include', signal: corta.signal }); clearTimeout(reloj);
        const html = await r.text(), ids = [...new Set([...html.matchAll(/fichacon\.asp\?(?:b|id)=(\d+)/gi)].map(m => m[1]))];
        const abrir = ids.length > 0 && confirm(`⚠️ Ya hay ${ids.length} cliente(s) en el CRM con el teléfono ${t}.\n\nAceptar: abrir el que ya existe (no se crea nada).\nCancelar: rellenar la ficha nueva igualmente.`);
        if (abrir) { alta.defaultView.location.href = new URL('../mod/fichacon.asp?id=' + ids[0], alta.location.href).href; return; }
      } catch (e) { aviso('No he podido comprobar si el teléfono ya existe. Búscalo arriba antes de grabar.', true); }
    }
    pon(alta, 'nombre', D.nombre); pon(alta, 'nif/cif', '00000000K'); pon(alta, 'telefono_fijo', (D.tels || [])[0] || ''); if ((D.tels || [])[1]) pon(alta, 'telefono_movil', D.tels[1]);
    pon(alta, 'domicilio', D.dom || ''); pon(alta, 'localidad', D.loc || ''); pon(alta, 'provincia', D.prov || ''); pon(alta, 'codigo_postal', D.cp || '');
    pon(alta, 'zonas_prov', '1'); pon(alta, 'centro_trabajo', String(D.centro || 1)); pon(alta, 'origen', String(D.origenCli || 1));
    return aviso(`Ficha de ${D.nombre} rellenada (en amarillo).\nRevisa y pulsa «Grabar». Después borra el DNI provisional y vuelve a grabar.${D.mkt ? '\nLuego pulsa «Nueva Tarea» y otra vez «Rellenar desde el Hub».' : ''}`);
  }
  if (tarea) {
    if (!D.mkt) return aviso('La tarea solo se rellena con los leads de marketing. Esta ficha es de registros.', true);
    const w = tarea.defaultView; if (typeof w.cal_com === 'function' && !tarea.querySelector('select[name="tipo"] option[value="12"]')) w.cal_com();   /* «Comer» (Juan: antes de todo) */
    for (let i = 0; i < 30 && !tarea.querySelector('select[name="tipo"] option[value="12"]'); i++) await new Promise(r => setTimeout(r, 150));
    const t = w.document; if (!t.querySelector('select[name="tipo"] option[value="12"]')) return aviso('No aparece «LEAD DIGITAL». Pulsa «Comer» arriba a la derecha y vuelve a pulsar el marcador.', true);
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
    const u = [...t.querySelectorAll('select[name="usuario"] option')].filter(o => o.value !== '-1'), quien = norm(D.usuario).split(' ').slice(0, 2).join(' ');
    const mio = u.filter(o => norm(o.text).startsWith(quien)), op = mio.find(o => / TO$/.test(norm(o.text))) || mio[0];   /* Miriam: siempre su perfil «MIRIAM CEPAS TO» (Juan) */
    if (op) pon(t, 'usuario', op.value);
    pon(t, 'tipo', '12'); pon(t, 'titulo', D.camp || 'Lead digital'); pon(t, 'cuerpo', D.nota || ''); pon(t, 'estado', String(D.estado || 1)); pon(t, 'origen', '1'); if (D.fecha) pon(t, 'fdesde', D.fecha);
    return aviso(`Tarea de ${D.nombre} rellenada (en amarillo).${op ? '' : '\n⚠️ No encuentro tu usuario en la lista: elígelo tú.'}\nRevisa y pulsa «Grabar».`, !op);
  }
  aviso('Este botón funciona en «Nuevo cliente» y en «Nueva Tarea» del CRM. Abre una de esas pantallas y vuelve a pulsarlo.', true);
})();
