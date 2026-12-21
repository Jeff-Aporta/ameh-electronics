# Fratelli Motos · vitrina

SPA solo front con el kit ISWC por CDN. Ruteo por hash; contacto por WhatsApp.

- Local: `python -m http.server 8765` y abrir http://localhost:8765
- Datos: `data/productos.json` (precios, bonos, características, fotos). `tienda.carrito: true` enciende el carrito.
- Diseño: reglas obligatorias en [DISENO.md](DISENO.md); índice de documentos en [AGENTS.md](AGENTS.md).
- Fotos: rutas de `imagenes` en el JSON, archivos en `img/`.

## Paletas Fratelli (plugin iswc)

Se publican en `dist/cdn/plugin.json` + `dist/cdn/palettes/*.json`. Cualquier app que use el kit por CDN las carga así y quedan en su `<iswc-palette-selector>`:

```html
<script type="application/json" data-iswc-plugin>
{ "usuario": "Jeff-Aporta", "repo": "fratelli-motos-shop", "sha": "<sha de 40>", "tipo": "paletas", "paletaDefecto": "fratelli" }
</script>
```

o en JS: `await iswcLoader.cargarPlugin({ usuario: 'Jeff-Aporta', repo: 'fratelli-motos-shop', sha: '<sha de 40>', tipo: 'paletas' })`.
