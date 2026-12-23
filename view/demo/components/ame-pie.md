---
tag: ame-pie
tags:
  - ame-pie
category: shell
status: public
source: ../../../js/componentes.js
preview: ./ame-pie.json
---
# `<ame-pie>`

## Propósito

Pie de la tienda: datos de contacto, vigencia de precios, catálogo en PDF e interruptor «Reducir animaciones».

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | El catálogo completo. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-pie></ame-pie>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
