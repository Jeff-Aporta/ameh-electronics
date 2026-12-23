---
tag: ame-nieve
tags:
  - ame-nieve
category: efectos
status: public
source: ../../../js/efectos.js
preview: ./ame-nieve.json
---
# `<ame-nieve>`

## Propósito

Copos que caen sobre el fondo. Se apaga con `prefers-reduced-motion` (no crea el lienzo) y su color sale de `--ame-nieve`.

## Atributos y propiedades

| Nombre | Tipo | Notas |
| --- | --- | --- |
| (ninguno) | | Se monta solo. |

## Eventos

| Evento | Notas |
| --- | --- |
| (ninguno) | |

## Ejemplo

```html
<ame-nieve></ame-nieve>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.

## Reuso

Candidato a subir a `iswc-base`: Efecto decorativo genérico (partículas sobre el fondo), sin lógica de la tienda. Al subirlo, se reemplaza por el `iswc-*` del kit.
