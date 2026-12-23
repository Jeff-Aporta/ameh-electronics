---
tag: ame-cuenta-regresiva
tags:
  - ame-cuenta-regresiva
category: efectos
status: public
source: ../../../js/efectos.js
preview: ./ame-cuenta-regresiva.json
---
# `<ame-cuenta-regresiva>`

## Propósito

Días, horas, minutos y segundos hasta el fin del bono (31 de diciembre).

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
<ame-cuenta-regresiva></ame-cuenta-regresiva>
```

Con el catálogo cargado (`obtenerDatos()` de `js/datos.js`), el contenedor asigna `datos`.

## Reuso

Candidato a subir a `iswc-base`: Contador genérico hasta una fecha; solo la fecha es de la tienda. Al subirlo, se reemplaza por el `iswc-*` del kit.
