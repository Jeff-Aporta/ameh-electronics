#!/usr/bin/env bash
# Miniaturas del kit: por cada foto de img/p escribe sus variantes -160/-320/-640.webp.
# El generador es el del kit (iswc-ui-kit, agents/scripts/rendimiento/thumbs.ts) con el SHA pineado
# en UNA constante (SHA_KIT_THUMBS). Uso:  scripts/thumbs.sh [carpeta]
set -euo pipefail
SHA_KIT_THUMBS='7f1a0d406477a53ffd3b407290038e9d86921b23'
URL_THUMBS="https://raw.githubusercontent.com/Jeff-Aporta/iswc-ui-kit@${SHA_KIT_THUMBS}/agents/scripts/rendimiento/thumbs.ts"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
CARPETA="${1:-$RAIZ/img/p}"
deno run -A "$URL_THUMBS" "$CARPETA" --paralero="${PARALELO_THUMBS:-8}"
