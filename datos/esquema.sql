-- Fuente de verdad del catálogo AMEH Electronics. Se edita aquí y `python scripts/generar.py`
-- produce todo lo que publica GitHub Pages (data/productos.json, catalogo-ameh.pdf, img/og-ameh.jpg).
PRAGMA foreign_keys = ON;

-- Datos de la tienda (clave/valor): nombre, eslogan, vigencia, teléfono, asesora, url, color.
CREATE TABLE tienda (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

CREATE TABLE categorias (
  id     TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  icono  TEXT NOT NULL,          -- ícono de Iconify, p. ej. mdi:fridge-outline
  orden  INTEGER NOT NULL
);

CREATE TABLE productos (
  id         TEXT PRIMARY KEY,   -- consecutivo en base 36 (1, 2, … z, 10 …); es la URL p/<id>/ y no cambia. El siguiente: python scripts/ids.py
  slug       TEXT UNIQUE,        -- nombre largo que fue la URL hasta diciembre de 2026: mantiene vivos los enlaces ya compartidos
  nombre     TEXT NOT NULL,
  marca      TEXT NOT NULL,
  categoria  TEXT NOT NULL REFERENCES categorias(id),
  linea      TEXT,
  referencia TEXT,
  codigo     TEXT,
  precio     INTEGER,            -- pesos colombianos; NULL = «Consultar precio»
  obsequio   TEXT,
  resumen    TEXT,
  fuente     TEXT,               -- lista, jlc o lista+jlc
  activo     INTEGER NOT NULL DEFAULT 1   -- 0 = no se publica
);

CREATE TABLE especificaciones (
  producto TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  orden    INTEGER NOT NULL,
  clave    TEXT NOT NULL,
  valor    TEXT NOT NULL,
  PRIMARY KEY (producto, orden)
);

CREATE TABLE imagenes (
  producto TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE ON UPDATE CASCADE,
  orden    INTEGER NOT NULL,
  ruta     TEXT NOT NULL,         -- relativa a la raíz del sitio, p. ej. img/p/<id>-1.webp
  origen   TEXT,                  -- página de donde salió la foto
  PRIMARY KEY (producto, orden)
);

CREATE INDEX productos_categoria ON productos (categoria);
CREATE INDEX productos_marca ON productos (marca);
