// META · histórico de las campañas (11/12/2026): lo que comparten el programa del Mac (meta-gasto-historico.mjs)
// y el de Cloudflare (meta-leads-worker/index.js, que lleva una copia de estas funciones porque se sube como un solo archivo).
export const CUENTAS = [{ nombre: 'BIOFY', id: 'act_2023428868099937' }, { nombre: 'Aquasimply', id: 'act_1837203023713578' }];
// Una fila por día y anuncio. «leads» = acción «lead» de Meta (comprobado el 11/12: igual que «onsite_conversion.lead_grouped»).
export const COLS = ['dia', 'cuenta', 'camp_id', 'camp', 'conj_id', 'conj', 'ad_id', 'ad', 'gasto', 'impr', 'clics', 'clics_enlace', 'leads'];
const n = v => Number(v || 0);
export const fila = (c, x) => [x.date_start, c, x.campaign_id || '', x.campaign_name || '', x.adset_id || '', x.adset_name || '', x.ad_id || '', x.ad_name || '',
  Math.round(n(x.spend) * 100) / 100, n(x.impressions), n(x.clicks), n(x.inline_link_clicks), n(((x.actions || []).find(a => a.action_type === 'lead') || {}).value)];
export async function bajaGasto(token, cuenta, desde, hasta, get = fetch) {
  const q = new URLSearchParams({ level: 'ad', time_increment: '1', limit: '500', access_token: token,
    fields: 'date_start,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,inline_link_clicks,actions',
    time_range: JSON.stringify({ since: desde, until: hasta }) });
  let u = `https://graph.facebook.com/v26.0/${cuenta.id}/insights?${q}`; const out = [];
  while (u) {
    // Meta a veces contesta «Service temporarily unavailable» o «reduce the amount of data» (11/12): se reintenta con espera
    let j, err;
    for (let i = 0; i < 4; i++) {
      const r = await get(u); j = await r.json().catch(() => ({ error: { message: 'respuesta no válida (' + r.status + ')' } }));
      if (r.ok && !j.error) { err = null; break; }
      err = (j.error && j.error.message) || r.status;
      if (!/temporarily|unknown error|try again|reduce the amount|rate|limit|5\d\d|no válida/i.test(String(err)) || i === 3) break;
      await new Promise(ok => setTimeout(ok, [3e3, 10e3, 25e3][i]));
    }
    if (err) throw new Error('Meta (gasto ' + cuenta.nombre + '): ' + err);
    out.push(...(j.data || []).map(x => fila(cuenta.nombre, x))); u = j.paging && j.paging.next;
  }
  return out;
}
// Mete las filas nuevas en el archivo del mes: quita las de esas cuentas entre «desde» y «hasta» y pone las nuevas (Meta corrige cifras unos días)
export function mezcla(viejo, nuevas, desde, hasta, cuentas) {
  const quedan = ((viejo && viejo.filas) || []).filter(f => !(f[0] >= desde && f[0] <= hasta && cuentas.includes(f[1])));
  const filas = [...quedan, ...nuevas].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[6].localeCompare(b[6]));
  return { v: 1, que: 'Meta · gasto, impresiones, clics y leads por día y anuncio', t: new Date().toISOString(), cols: COLS, filas };
}
