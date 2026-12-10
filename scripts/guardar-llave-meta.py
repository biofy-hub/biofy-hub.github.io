#!/usr/bin/env python3
"""Biofy Hub: guarda la llave de Meta para los leads de marketing en TELEOPERADORAS, sin enseñarla en pantalla (Juan, 10/12/2026).
Uso (en la Terminal):  python3 /Users/diseno/biofy-hub/scripts/guardar-llave-meta.py
Comprueba que la llave ve las páginas y sus formularios (solo dice nombres y cuántos formularios hay: ningún dato de cliente).
Después se le dice a Claude «ya está la llave de Meta» y se vuelve a crear la caja fuerte."""
import getpass, json, os, urllib.error, urllib.parse, urllib.request

F = '/Users/diseno/claves-biofy/meta-leads-secretos.json'
G = 'https://graph.facebook.com/v26.0/'

def pide(ruta, **q):
    url = G + ruta + '?' + urllib.parse.urlencode(q)
    try:
        return json.load(urllib.request.urlopen(url, timeout=20))
    except urllib.error.HTTPError as e:
        try: m = json.load(e).get('error', {}).get('message', '')
        except Exception: m = ''
        raise SystemExit(f'Meta no acepta la llave ({e.code}): {m}\nNo se ha guardado nada.')

t = getpass.getpass('Pega la llave de Meta del usuario del sistema (no se verá al pegar) y pulsa Intro: ').strip()
if len(t) < 50 or ' ' in t:
    raise SystemExit('Eso no parece una llave de Meta. No se ha guardado nada.')
yo = pide('me', fields='id,name', access_token=t)
pags = pide('me/accounts', fields='id,name,access_token', limit=50, access_token=t).get('data', [])
if not pags:
    raise SystemExit('La llave funciona, pero no ve ninguna página. Revisa que el usuario del sistema tenga asignadas las páginas de BIOFY y Aquasimply. No se ha guardado nada.')
print(f"Llave de «{yo.get('name', '?')}». Páginas que ve:")
ok = 0
for p in pags:
    try:
        n = len(pide(p['id'] + '/leadgen_forms', fields='id', limit=100, access_token=p.get('access_token', t)).get('data', []))
        print(f"  · {p['name']}: {n} formularios"); ok += 1
    except SystemExit as e:
        print(f"  · {p['name']}: no deja ver los formularios ({str(e).splitlines()[0]})")
if not ok:
    raise SystemExit('Ninguna página deja ver sus formularios: falta el permiso de clientes potenciales (leads). No se ha guardado nada.')
# Solo la llave: cualquier otro valor del archivo (una fecha, un número) el candado 2 lo trataría como secreto (error del 10/12)
json.dump({'token': t}, open(F, 'w'), indent=1)
os.chmod(F, 0o600)
print('Llave guardada en el Mac. Dile a Claude: «ya está la llave de Meta». Después vuelve a crear la caja fuerte.')
