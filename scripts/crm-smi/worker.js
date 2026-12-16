/* Biofy Hub → SMI CRM (Juan, 14/12/2026; plan D, automático). Programa de Cloudflare «biofy-crm».
   El botón «Crear en el CRM» de TELEOPERADORAS le manda los datos de una ficha; él entra en el CRM con el usuario técnico y:
     1. busca cada teléfono: si ya existe, NO crea el cliente y devuelve sus códigos (el Hub ofrece abrirlo y, en marketing, crear solo la tarea);
     2. si no existe, crea el cliente (Zona 1, centro, origen MKT o REGISTROS MOVILES; sin DNI provisional: el CRM lo acepta, comprobado el 14/12);
     3. en marketing, crea la tarea LEAD DIGITAL (Comer, usuario de la chica, campaña, observaciones, estado, MKT y fecha de entrada del lead).
   Secretos (en Cloudflare, nunca en el código): CRM_LOGIN, CRM_PASSWORD (usuario técnico del CRM) y HUB_CLAVE (la que lleva el Hub en la llave de TELEOPERADORAS).
   Si falla, contesta con un mensaje en español claro que el Hub enseña a quien pulsó el botón (y queda en los registros de Cloudflare). */
import { entra, buscaTelefono, creaCliente, creaTarea, pasaTarea } from './smi.mjs';
// Hub 8.2 (Juan, 16/12): las fichas de Canarias (código postal 35 o 38) van directas a Vanesa Lara. La tarea se crea como siempre y luego se le pasa a ella
// (la pantalla de tarea nueva no la enseña al usuario técnico; la de modificar, sí). Si ese paso falla, el cliente y la tarea quedan creados y se avisa.
const CANARIAS = 'VANESA LARA';
const aVanesa = async (S, cliente) => { try { return { tarea: (await pasaTarea(S, cliente, CANARIAS)).usuario }; } catch (e) { console.log('Fallo al pasar a Vanesa:', e.message); return { aviso: 'La tarea se ha creado, pero no se ha podido pasar a Vanesa (' + e.message + '). Pásasela a mano en el CRM y avisa a Juan.' }; } };

const ORIGEN = 'https://biofy-hub.github.io';
const cabeceras = { 'Access-Control-Allow-Origin': ORIGEN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Hub-Clave', 'Access-Control-Max-Age': '86400', 'Content-Type': 'application/json; charset=utf-8' };
const responde = (x, s = 200) => new Response(JSON.stringify(x), { status: s, headers: cabeceras });
const igual = (a, b) => { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const texto = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
    if (req.method !== 'POST') return responde({ error: 'Solo se aceptan peticiones del Hub.' }, 405);
    if (!igual(req.headers.get('X-Hub-Clave'), env.HUB_CLAVE)) return responde({ error: 'Sin permiso (la llave del Hub no coincide). Vuelve a entrar en el Hub.' }, 403);
    let q; try { q = await req.json(); } catch (e) { return responde({ error: 'Petición mal formada.' }, 400); }
    const D = q.D || {}, tels = (Array.isArray(D.tels) ? D.tels : []).map(t => String(t).replace(/\D/g, '')).filter(t => t.length >= 6).slice(0, 3);
    const datos = { nombre: texto(D.nombre, 120), tels, dom: texto(D.dom, 150), loc: texto(D.loc, 80), prov: texto(D.prov, 60), cp: texto(D.cp, 10), centro: [1, 2, 3, 4, 5].includes(+D.centro) ? +D.centro : 1, origenCli: D.mkt ? 6 : 1, nif: '' };
    const tarea = { usuario: texto(D.usuario, 80), titulo: texto(D.camp, 120) || 'Lead digital', cuerpo: texto(D.nota, 1500), estado: [1, 2, 3, 4, 5, 6, 7].includes(+D.estado) ? +D.estado : 1, fecha: /^\d{4}-\d\d-\d\d$/.test(D.fecha || '') ? D.fecha : '' };
    if (!datos.nombre || !tels.length) return responde({ error: 'La ficha no tiene nombre o teléfono: no se puede crear en el CRM.' }, 400);
    try {
      // Canarias: código postal 35 (Las Palmas) o 38 (Santa Cruz de Tenerife), o el Hub lo manda ya como centro 4 (sin código postal, por el nombre)
      const S = await entra(env.CRM_LOGIN, env.CRM_PASSWORD), canarias = /^(35|38)\d{3}$/.test(datos.cp) || datos.centro === 4;
      if (canarias) datos.centro = 4;   // centro 4 = CANARIAS en el CRM
      // Arreglo (16/12, fallo que vio Juan: «No encuentro a JUAN GIRALDO…»): la pantalla de tarea NUEVA solo deja elegir a las 9 teleoperadoras,
      // así que la de Canarias se crea a nombre de Miriam y enseguida se pasa a Vanesa (la de modificar sí la enseña)
      if (canarias) tarea.usuario = 'MIRIAM CEPAS';
      // Solo la tarea sobre un cliente que ya existe (marketing, Juan 14/12: «crear una nueva tarea»)
      if (q.accion === 'tarea') {
        if (!D.mkt) return responde({ error: 'La tarea solo se crea con los leads de marketing.' }, 400);
        const id = String(q.cliente || '').replace(/\D/g, ''); if (!id) return responde({ error: 'Falta el cliente del CRM.' }, 400);
        const t = await creaTarea(S, id, tarea); return responde({ ok: true, cliente: id, tarea: t.usuario, ...(canarias ? await aVanesa(S, id) : {}) });
      }
      // Repetidos (Juan): antes de crear nada, se busca cada teléfono
      const existen = [...new Set((await Promise.all(tels.map(t => buscaTelefono(S, t)))).flat())];
      if (existen.length) return responde({ existe: existen });
      const id = await creaCliente(S, datos);
      let t = null; if (D.mkt) t = await creaTarea(S, id, tarea);
      return responde({ ok: true, cliente: id, ...(t ? { tarea: t.usuario } : {}), ...(t && canarias ? await aVanesa(S, id) : {}) });
    } catch (e) {
      console.log('Fallo CRM:', e.message);
      return responde({ error: 'El CRM no ha podido completar la operación: ' + e.message + ' Avisa a Juan.' }, 502);
    }
  }
};
