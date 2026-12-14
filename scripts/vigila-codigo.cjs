// Vigilante del código del Biofy Hub (Juan, 14/12/2026: «que estos problemas no vuelvan a suceder»).
// Nace del fallo del Hub 7.1 (arreglado en la 7.4) y del parecido del 03/12: una nota «//» puesta en mitad de una línea
// convirtió en comentario el código que iba detrás. El programa seguía siendo «válido», así que «node --check» no lo veía,
// pero hacía otra cosa (en la 7.1, las teleoperadoras no podían subir sus resultados).
// Qué mira, en todos los .js y en los <script> de dentro de los .html de src/ (sin las librerías de fuera, en lib/):
//   1. Que cada archivo se lea entero como JavaScript (también los guiones de las páginas, que «node --check» no revisa).
//   2. LA FORMA DEL FALLO: un if / for / while / else sin llaves con una nota «//» entre la condición y lo que ejecuta.
//      Ejemplo de la 7.1:  if (x) for (const c of L)   // nota { o[c] = mio[c]; }   ← la nota se come las llaves
//   3. Notas «//» cuyo texto parece código (llaves con «;» o «=» dentro): casi siempre, código que se ha quedado comentado.
// Si encuentra algo, sale con error y montar.mjs no monta. Uso: node scripts/vigila-codigo.cjs [carpeta]   (por defecto, src/)
const fs = require('fs'), path = require('path'), acorn = require('./lib/acorn.cjs');
const RAIZ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'src'));

function archivos(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => { const p = path.join(d, e.name);
  if (e.isDirectory()) return e.name === 'lib' || e.name === 'node_modules' || e.name.startsWith('.') ? [] : archivos(p);
  return /\.(js|html)$/.test(e.name) && !/\.min\.js$/.test(e.name) ? [p] : []; }); }

// Trozos de JavaScript de un archivo: el .js entero, o cada <script> sin «src» de un .html (con su línea de inicio)
function trozos(f, txt) {
  if (f.endsWith('.js')) return [{ codigo: txt, linea0: 0 }];
  const out = [], re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(txt))) { const at = m[1] || ''; if (/\bsrc\s*=/.test(at) || /type\s*=\s*["']?(application\/ld\+json|text\/template|application\/json)/i.test(at)) continue;
    if (!m[2].trim()) continue; out.push({ codigo: m[2], linea0: txt.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1, modulo: /type\s*=\s*["']?module/i.test(at) }); }
  return out;
}

function recorre(n, fn) { if (!n || typeof n.type !== 'string') return; fn(n);
  for (const k of Object.keys(n)) { if (k === 'loc') continue; const v = n[k]; if (Array.isArray(v)) v.forEach(x => recorre(x, fn)); else if (v && typeof v.type === 'string') recorre(v, fn); } }

const problemas = [];
let revisados = 0;
for (const f of archivos(RAIZ)) {
  const txt = fs.readFileSync(f, 'utf8'), rel = path.relative(path.join(RAIZ, '..'), f);
  for (const { codigo, linea0, modulo } of trozos(f, txt)) {
    revisados++;
    const notas = [], opc = { ecmaVersion: 'latest', locations: true, onComment: notas, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowHashBang: true };
    let ast;
    try { ast = acorn.parse(codigo, { ...opc, sourceType: modulo ? 'module' : 'script' }); }
    catch (e1) { try { notas.length = 0; ast = acorn.parse(codigo, { ...opc, sourceType: 'module' }); } catch (e) { problemas.push(`${rel}:${(e.loc ? e.loc.line : 0) + linea0} · no se puede leer como JavaScript: ${e.message}`); continue; } }
    const lineas = notas.filter(c => c.type === 'Line');
    // 2. La forma del fallo
    recorre(ast, n => {
      // [cuerpo, dónde acaba la condición]: la nota peligrosa está DESPUÉS de la condición y ANTES del cuerpo (no dentro de la condición)
      const finFor = Math.max(n.start, ...[n.init, n.test, n.update].filter(Boolean).map(x => x.end));
      const cuerpos = n.type === 'IfStatement' ? [[n.consequent, n.test.end], [n.alternate, n.consequent.end]] : n.type === 'ForStatement' ? [[n.body, finFor]]
        : /^For(In|Of)Statement$/.test(n.type) ? [[n.body, n.right.end]] : n.type === 'WhileStatement' ? [[n.body, n.test.end]] : [];
      for (const [b, desde] of cuerpos) { if (!b || b.type === 'BlockStatement' || b.type === 'IfStatement' && b === n.alternate) continue;
        const c = lineas.find(c => c.start >= desde && c.end <= b.start);
        if (c) problemas.push(`${rel}:${c.loc.start.line + linea0} · NOTA QUE SE COME CÓDIGO: «${n.type.replace('Statement', '').toLowerCase()}» sin llaves con una nota «//» antes de lo que ejecuta (se ejecuta la línea de abajo). Nota: «${c.value.trim().slice(0, 90)}»`); }
    });
    // 3. Notas que parecen código
    for (const c of lineas) if (/\{[^{}]*[;=][^{}]*\}/.test(c.value) && /[;=]/.test(c.value.replace(/\{[^{}]*\}/g, '')) === false && /\b(delete|return|const|let|var|if|for|else)\b|\w+\s*\(|\w\s*=[^=]/.test(c.value))
      problemas.push(`${rel}:${c.loc.start.line + linea0} · nota «//» que parece código: «${c.value.trim().slice(0, 90)}»`);
  }
}
if (problemas.length) { console.log(`VIGILANTE DEL CÓDIGO: ${problemas.length} problema(s). No se monta hasta arreglarlo:`); problemas.forEach(p => console.log('  ✗ ' + p)); process.exit(1); }
console.log(`Vigilante del código: ${revisados} trozos de código revisados, sin problemas.`);
