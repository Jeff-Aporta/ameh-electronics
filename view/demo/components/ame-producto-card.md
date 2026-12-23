---
tag: ame-producto-card
tags:
  - ame-producto-card
category: catalogo
status: public
source: ../../../js/componentes.js
preview: ./ame-producto-card.json
---
# `<ame-producto-card>`

## Propósito

Tarjeta de un producto: foto, marca y referencia, nombre y precio de lista. Toda ella es un enlace a la ficha (`?s=`); lleva el botón de compartir y el de WhatsApp.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | `{ producto, tienda }`: lo asigna el contenedor (feed, carril). |
| `idMuestra` | string | Solo demo: id del producto a mostrar. |

## Eventos

| Evento | Notas |
| --- | --- |
| `ame:antes-de-ir` | Burbujea al navegar; el feed guarda su scroll. |
| `iswc-share` | Del botón de compartir (`how: shared|copied`). |

## Ejemplo

```html
<ame-producto-card></ame-producto-card>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
