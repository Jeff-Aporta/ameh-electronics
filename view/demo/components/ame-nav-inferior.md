---
tag: ame-nav-inferior
tags:
  - ame-nav-inferior
category: shell
status: public
source: ../../../js/componentes.js
preview: ./ame-nav-inferior.json
---
# `<ame-nav-inferior>`

## Propósito

Barra inferior tipo app móvil: Inicio, Categorías (cajón), WhatsApp y volver arriba. Solo se ve en móvil.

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
<ame-nav-inferior></ame-nav-inferior>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.
