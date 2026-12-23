---
tag: ame-producto
tags:
  - ame-producto
category: vistas
status: public
source: ../../../js/componentes.js
preview: ./ame-producto.json
---
# `<ame-producto>`

## Propósito

Ficha: galería, caja de compra (sticky en escritorio), barra de compra fija en móvil, características, descripción, relacionados por embeddings y feed «También te puede interesar».

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | El catálogo completo. |
| `idProducto` | string | Id del producto a mostrar. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-producto></ame-producto>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
