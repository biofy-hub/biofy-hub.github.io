#!/bin/bash
# Copia la web montada (publicar/) a la carpeta de la rama gh-pages (~/biofy-hub-web) para publicarla (Hub 7.3, 11/12/2026).
#  · Todo se copia SIN borrar nada, como siempre…
#  · …salvo productos/a/: cada montaje cifra las fotos y fichas con nombres nuevos, así que los archivos viejos
#    (que ya no nombra productos/datos.json) se quitan para que no se acumulen (Juan, 11/12: «borrar y automatizar»).
# Después: revisar «git status» en ~/biofy-hub-web, commit, etiquetas y push (el candado 5 pide el sí).
set -euo pipefail
ORIGEN="$HOME/biofy-hub/publicar"
WEB="$HOME/biofy-hub-web"
[ -f "$ORIGEN/productos/datos.json" ] || { echo "ERROR: no hay web montada en $ORIGEN (lanza antes scripts/montar.mjs)."; exit 1; }
[ -d "$WEB/.git" ] || [ -f "$WEB/.git" ] || { echo "ERROR: $WEB no es la carpeta de gh-pages. Créala con: cd ~/biofy-hub && git worktree add ~/biofy-hub-web gh-pages"; exit 1; }
cd "$WEB"
git fetch -q origin && git merge --ff-only -q origin/gh-pages
rsync -a --exclude .git "$ORIGEN/" "$WEB/"
# El catálogo va cifrado (los nombres no se ven en datos.json): la lista buena es la de la carpeta recién montada,
# que se monta entera en cada publicación junto con su datos.json
NUEVOS=$(ls "$ORIGEN/productos/a" | wc -l | tr -d ' ')
[ "$NUEVOS" -gt 0 ] || { echo "ERROR: la web montada no tiene archivos de PRODUCTOS; no quito nada."; exit 1; }
rsync -a --delete "$ORIGEN/productos/a/" "$WEB/productos/a/"
git add -A
echo "Copiada. PRODUCTOS: $NUEVOS archivos en uso. Cambios:"
git status --short | awk '{print $1}' | sort | uniq -c
