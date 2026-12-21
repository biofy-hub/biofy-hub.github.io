#!/usr/bin/env python3
"""VIGILANTE DEL HUB: guarda la llave de su bot de Telegram, aparte del de los leads (Juan, 21/12/2026), sin enseñarla en pantalla.
Uso (en la Terminal):  python3 /Users/diseno/biofy-hub/scripts/guardar-llave-telegram-vigilante.py
Comprueba la llave con Telegram (solo dice el nombre del bot) y la guarda en el Mac.
Después: Juan abre el bot nuevo en Telegram, pulsa «Iniciar» y se lo dice a Claude. Y se vuelve a crear la caja fuerte."""
import getpass, json, os, urllib.error, urllib.request

F = '/Users/diseno/claves-biofy/telegram-vigilante-secretos.json'

t = getpass.getpass('Pega la llave del bot nuevo que te dio @BotFather (no se verá al pegar) y pulsa Intro: ').strip()
if ':' not in t or ' ' in t or len(t) < 30:
    raise SystemExit('Eso no parece la llave de un bot de Telegram. No se ha guardado nada.')
try:
    yo = json.load(urllib.request.urlopen(f'https://api.telegram.org/bot{t}/getMe', timeout=20)).get('result', {})
except urllib.error.HTTPError as e:
    raise SystemExit(f'Telegram no acepta la llave ({e.code}). No se ha guardado nada.')
# Solo la llave: cualquier otro valor del archivo el candado 2 lo trataría como secreto (aprendizaje del 10/12)
json.dump({'token': t}, open(F, 'w'), indent=1)
os.chmod(F, 0o600)
print(f"Llave guardada en el Mac (bot @{yo.get('username', '?')}). Ahora abre el bot en Telegram y pulsa «Iniciar».")
print('Después dile a Claude: «ya está el bot del vigilante». Y vuelve a crear la caja fuerte.')
