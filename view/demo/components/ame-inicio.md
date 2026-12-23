---
tag: ame-inicio
tags:
  - ame-inicio
category: vistas
status: public
source: ../../../js/componentes.js
preview: ./ame-inicio.json
---
# `<ame-inicio>`

## Propósito

Vista de inicio: banners, categorías y el feed «Para ti» con los 544 productos en el orden `ordenInicio`.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `datos` | objeto | El catálogo completo (`data/productos.json`). |
| `restaurar` | boolean | Restaura el feed al volver atrás. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-inicio></ame-inicio>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
