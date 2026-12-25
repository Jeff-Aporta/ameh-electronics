#!/usr/bin/env bash
# Miniaturas del kit: por cada foto de img/p escribe sus variantes -160/-320/-640.webp.
# El generador es el del kit (iswc-ui-kit, agents/scripts/rendimiento/thumbs.ts) con el SHA pineado
# en UNA constante (SHA_KIT_THUMBS). Uso:  scripts/thumbs.sh [carpeta]
set -euo pipefail
SHA_KIT_THUMBS='d012d96f7986e1328b053ef1c5a066a7db41f00d'
URL_THUMBS="https://raw.githubusercontent.com/Jeff-Aporta/iswc-ui-kit/${SHA_KIT_THUMBS}/agents/scripts/rendimiento/thumbs.ts"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
CARPETA="${1:-$RAIZ/img/p}"
deno run -A "$URL_THUMBS" "$CARPETA" --paralelo="${PARALELO_THUMBS:-8}"
