---
tag: ame-cabecera
tags:
  - ame-cabecera
category: shell
status: public
source: ../../../js/componentes.js
preview: ./ame-cabecera.json
---
# `<ame-cabecera>`

## Propósito

Cabecera de la tienda: marca, buscador, tema, WhatsApp y chips de categoría que se ocultan al bajar.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | El catálogo completo. |
| `vistaMuestra` | string | Solo demo: vista marcada. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-cabecera></ame-cabecera>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
