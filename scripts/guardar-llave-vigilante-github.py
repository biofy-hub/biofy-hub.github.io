#!/usr/bin/env python3
"""VIGILANTE DEL HUB en la nube: guarda la llave de GitHub de SOLO LECTURA (Juan, 21/12/2026), sin enseñarla en pantalla.
La llave (fine-grained, «vigilante lectura») solo lee: Actions de quinielas-datos y Contents de teleoperadoras-datos.
Uso (en la Terminal):  python3 /Users/diseno/biofy-hub/scripts/guardar-llave-vigilante-github.py
Después se le dice a Claude «ya está la llave del vigilante» (la pone como secreto GH_LECTURA en Juan-biofy/vigilante-hub)
y se vuelve a crear la caja fuerte."""
import getpass, json, os, urllib.error, urllib.request

F = '/Users/diseno/claves-biofy/vigilante-github-secretos.json'

t = getpass.getpass('Pega la llave de GitHub «vigilante lectura» (no se verá al pegar) y pulsa Intro: ').strip()
if not t.startswith('github_pat_') or ' ' in t:
    raise SystemExit('Eso no parece una llave fine-grained de GitHub (empieza por github_pat_). No se ha guardado nada.')
try:
    q = urllib.request.Request('https://api.github.com/repos/Juan-biofy/quinielas-datos/actions/runs?per_page=1',
                               headers={'Authorization': 'Bearer ' + t, 'Accept': 'application/vnd.github+json', 'User-Agent': 'vigilante'})
    urllib.request.urlopen(q, timeout=20)
except urllib.error.HTTPError as e:
    raise SystemExit(f'GitHub no deja leer las Actions de quinielas-datos con esta llave ({e.code}). Revisa sus permisos. No se ha guardado nada.')
# Solo la llave (aprendizaje del 10/12: otros valores en los archivos de llaves confunden al candado 2)
json.dump({'token': t}, open(F, 'w'), indent=1)
os.chmod(F, 0o600)
print('Llave guardada en el Mac y comprobada. Dile a Claude: «ya está la llave del vigilante». Y vuelve a crear la caja fuerte.')
