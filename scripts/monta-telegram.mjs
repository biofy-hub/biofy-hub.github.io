// Escribe .github/workflows/instaladores.yml en el repositorio de datos, con el programa del resumen dentro.
// Uso: node scripts/monta-telegram.mjs <carpeta de quinielas-datos>
import { readFileSync, writeFileSync } from 'node:fs';
const prog = readFileSync(new URL('./resumen-instaladores.mjs', import.meta.url), 'utf8');
if (prog.includes('${{') || /^FIN_PROGRAMA$/m.test(prog)) throw new Error('El programa lleva algo que GitHub interpretaría');
const yml = `# Resumen de instaladores por Telegram (Juan, 30/11/2026): todos los días a las 21:00 de Madrid.
# Generado por scripts/monta-telegram.mjs del Biofy Hub: no editar aquí.
name: Resumen de instaladores
on:
  schedule:
    - cron: '0 19 * * *'
    - cron: '0 20 * * *'
  workflow_dispatch:
    inputs:
      modo:
        description: 'Qué hacer'
        type: choice
        default: quien
        options: [quien, prueba, enviar]
permissions:
  contents: read
concurrency: instaladores
jobs:
  resumen:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Resumen
        env:
          RESUMEN: si
          CRON: \${{ github.event.schedule }}
          MODO: \${{ inputs.modo }}
          TELEGRAM_TOKEN: \${{ secrets.TELEGRAM_TOKEN }}
          TELEGRAM_CHAT: \${{ secrets.TELEGRAM_CHAT }}
          INST_PRIV: \${{ secrets.INST_PRIV }}
          INST_LISTA: \${{ secrets.INST_LISTA }}
        run: |
          cat > "$RUNNER_TEMP/resumen.mjs" <<'FIN_PROGRAMA'
${prog.trimEnd().split('\n').map(l => l ? '          ' + l : '').join('\n')}
          FIN_PROGRAMA
          node "$RUNNER_TEMP/resumen.mjs"
`;
writeFileSync(process.argv[2] + '/.github/workflows/instaladores.yml', yml);
console.log('Escrito');
