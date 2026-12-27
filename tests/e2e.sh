#!/usr/bin/env bash
# Todas las pruebas de navegador en dos carriles a la vez: la tienda por un lado; compartir, enlaces, rastreador y parpadeo por el otro.
# Uso:  NODE_PATH=<node_modules con playwright> AMEH_BASE=<url> tests/e2e.sh
cd "$(dirname "$0")/.." || exit 1
salidas=$(mktemp -d)
trap 'rm -rf "$salidas"' EXIT
export AMEH_BASE="${AMEH_BASE:-http://localhost:8766}"
correr() { "${@:2}" > "$salidas/$1" 2>&1; echo $? > "$salidas/$1.codigo"; }
correr verificar node tests/verificar.cjs &
{
  for prueba in p-compartir enlaces; do correr "$prueba" node "tests/$prueba.cjs"; done
  correr rastreador bash tests/rastreador.sh "$AMEH_BASE"
  correr parpadeo node tests/parpadeo.cjs
} &
wait
malas=0
for prueba in verificar p-compartir enlaces rastreador parpadeo; do
  if [ "$(cat "$salidas/$prueba.codigo")" = 0 ]; then echo "== $prueba: verde"; else echo "== $prueba: ROJO"; malas=$((malas + 1)); fi
  cat "$salidas/$prueba"
done
exit "$malas"
