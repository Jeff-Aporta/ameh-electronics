---
tag: ame-galeria
tags:
  - ame-galeria
category: producto
status: public
source: ../../../js/componentes.js
preview: ./ame-galeria.json
---
# `<ame-galeria>`

## Propósito

Fotos de un producto: una sola o un carrusel con miniaturas.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | `{ producto, tienda }`. |
| `idMuestra` | string | Solo demo: id del producto. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-galeria></ame-galeria>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
