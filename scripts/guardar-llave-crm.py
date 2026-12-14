#!/usr/bin/env python3
"""Biofy Hub: guarda el usuario y la contraseña del usuario técnico del SMI CRM, sin enseñarlos en pantalla (Juan, 14/12/2026; plan D).
Uso (en la Terminal):  python3 /Users/diseno/biofy-hub/scripts/guardar-llave-crm.py
Comprueba que el CRM acepta la entrada (sin crear nada) y lo guarda en el Mac. Claude no ve la contraseña.
Después: se le dice a Claude «ya está la llave del CRM» y se vuelve a crear la caja fuerte."""
import getpass, http.cookiejar, json, os, urllib.parse, urllib.request

F = '/Users/diseno/claves-biofy/crm-secretos.json'
B = 'https://engloba.crmsmi.com/SM/'

u = input('Usuario técnico del CRM (el que creaste para el Hub): ').strip()
p = getpass.getpass('Su contraseña (no se verá al escribirla) y pulsa Intro: ')
if not u or not p:
    raise SystemExit('Falta el usuario o la contraseña. No se ha guardado nada.')
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.open(B, timeout=30).read()
datos = urllib.parse.urlencode({'oferta': '', 'id': '', 'tarea': '', 'contact': '', 'reunion': '', 'id_reunion': '', 's': '', 'ss': '', 'login': u, 'password': p}, encoding='latin-1').encode()
r = op.open(B + 'acceso/validar.asp', datos, timeout=30); r.read()
# Si entra, la ficha de alta de clientes abre (sin sesión da error 500)
try:
    ok = op.open(B + 'clientes2/alta/falta.asp', timeout=30).status == 200
except Exception:
    ok = False
if not ok:
    raise SystemExit('El CRM no acepta ese usuario y contraseña. No se ha guardado nada. Vuelve a probar.')
json.dump({'login': u, 'password': p}, open(F, 'w'), indent=1)
os.chmod(F, 0o600)
print('Llave del CRM comprobada y guardada en el Mac. Dile a Claude: «ya está la llave del CRM». Después vuelve a crear la caja fuerte.')
