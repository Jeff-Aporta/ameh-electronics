---
tag: ame-categorias
tags:
  - ame-categorias
category: shell
status: public
source: ../../../js/componentes.js
preview: ./ame-categorias.json
---
# `<ame-categorias>`

## Propósito

Navegación por categorías en la parte de arriba del cuerpo de la página: con ratón lo que no cabe va a «Más»; en táctil la fila se desliza.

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
<ame-categorias></ame-categorias>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
