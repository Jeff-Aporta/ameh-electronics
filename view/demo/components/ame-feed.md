---
tag: ame-feed
tags:
  - ame-feed
category: catalogo
status: public
source: ../../../js/componentes.js
preview: ./ame-feed.json
---
# `<ame-feed>`

## Propósito

Rejilla de tarjetas con carga continua: lotes de 20, centinela con IntersectionObserver y «Ver más» de respaldo; cada lote entra completo. Restaura cantidad y scroll al volver atrás.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| `config` | objeto | `{ datos, ids, restaurar, clave }`: la lista de ids ya viene ordenada. |
| `categoriaMuestra` | string | Solo demo: filtra por categoría. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-feed></ame-feed>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
