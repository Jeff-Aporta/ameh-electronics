#!/usr/bin/env bash
# Rastreador: las páginas de producto deben responder 200 SIN redirección y con los og:*.
# Uso:  tests/rastreador.sh [base-url]      (por defecto http://localhost:8766)
# Verifica: 3 fichas (p/<id>/) y 1 con el nombre largo de antes (p/<slug>.html) con el agente de WhatsApp y el de Facebook.
set -u
BASE="${1:-http://localhost:8766}"
BASE="${BASE%/}"
fallos=0
cuerpo=$(mktemp "${TMPDIR:-/tmp}/rastreador.XXXXXX")
trap 'rm -f "$cuerpo"' EXIT

ids=$(python3 - "$BASE" <<'PY'
import json, sys, urllib.request
base = sys.argv[1]
datos = json.load(urllib.request.urlopen(f'{base}/data/productos.json'))
con_foto = [p for p in datos['productos'] if p.get('imagenes')]
con_slug = [p for p in datos['productos'] if p.get('slug')]
for p in con_foto[:3]:
    print(f'nuevo {p["id"]}')
if con_slug:
    print(f'viejo {con_slug[-1]["slug"]}')
PY
)

comprobar() {
  local etiqueta="$1" url="$2" agente="$3"
  local salida codigo redireccion cuerpo
  cuerpo=$(mktemp)
  salida=$(curl -sS -A "$agente" -o "$cuerpo" -w '%{http_code} %{redirect_url}' "$url")
  codigo=${salida%% *}
  redireccion=${salida#* }
  local og
  og=$(grep -c 'property="og:' "$cuerpo")
  if [ "$codigo" != "200" ]; then
    echo "FALLO $etiqueta ($agente): estado $codigo"
    fallos=$((fallos + 1))
    return
  fi
  if [ -n "$redireccion" ] && [ "$redireccion" != "" ]; then
    echo "FALLO $etiqueta ($agente): redirige a $redireccion"
    fallos=$((fallos + 1))
    return
  fi
  if [ "$og" -lt 6 ]; then
    echo "FALLO $etiqueta ($agente): solo $og etiquetas og:*"
    fallos=$((fallos + 1))
    return
  fi
  echo "OK    $etiqueta ($agente): 200 sin redirección, $og etiquetas og:*"
}

while read -r tipo id; do
  [ -z "${id:-}" ] && continue
  if [ "$tipo" = "nuevo" ]; then url="$BASE/p/$id/"; else url="$BASE/p/$id.html"; fi
  comprobar "$tipo $id" "$url" 'WhatsApp/2.23.20.0'
  comprobar "$tipo $id" "$url" 'facebookexternalhit/1.1'
done <<< "$ids"

if [ "$fallos" -gt 0 ]; then
  echo "FALLOS: $fallos"
  exit 1
fi
echo "Todo en verde"
