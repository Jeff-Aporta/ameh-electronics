---
tag: ame-catalogo
tags:
  - ame-catalogo
category: vistas
status: public
source: ../../../js/componentes.js
preview: ./ame-catalogo.json
---
# `<ame-catalogo>`

## Propósito

Catálogo con filtros (categoría, marca, precio, obsequio, búsqueda) que usa `ame-feed`. El estado vive en `?s=`.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | El catálogo completo. |
| `estado` | objeto | `{ v:"catalogo", cat?, q?, marca?, min?, max?, obsequio? }`. |
| `categoriaMuestra` | string | Solo demo. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-catalogo></ame-catalogo>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
