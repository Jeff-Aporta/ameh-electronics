---
tag: ame-contacto
tags:
  - ame-contacto
category: vistas
status: public
source: ../../../js/componentes.js
preview: ./ame-contacto.json
---
# `<ame-contacto>`

## Propósito

Contacto: WhatsApp con la asesora, llamada y el catálogo en PDF (abre en pestaña nueva, y hay un enlace de descarga).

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
<ame-contacto></ame-contacto>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
