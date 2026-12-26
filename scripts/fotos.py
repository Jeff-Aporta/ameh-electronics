#!/usr/bin/env python3
"""Buscador de fotos de producto del catálogo AMEH.

Busca, valida y descarga fotos de producto desde fuentes oficiales de marca o
de tiendas colombianas permitidas, y escribe `manifiesto.json`,
`faltantes.json` y `img/` en la carpeta de salida.

Adaptadores por fuente (investigados a mano con curl, respetando robots.txt):

- `samsung` (oficial, samsung.com/co): el sitio no expone una API pública de
  búsqueda (el buscador es una SPA con `aisearch-v2` y su API
  `sribsrch.ecom.samsung.com` responde 403), pero sí publica sus sitemaps
  (`/co/sitemap.xml` -> `im-sitemap.xml`, `vd-sitemap.xml`, `assorted-sitemap.xml`,
  `da-sitemap.xml`). Cada URL de producto lleva el modelo en el slug; la página
  de producto trae JSON-LD `Product` con `image`, `sku` y `name`. La imagen
  grande se obtiene quitando el sufijo `-thumb-` de la URL `images.samsung.com`.
- `rimax` (oficial, rimax.com.co): tienda Shopify. El endpoint público
  `/products.json` devuelve productos con `title`, `images` y las variantes con
  `barcode` (EAN-13), que sirve de coincidencia `ean`.
- `alkosto` y `ktronix` (tiendas): publican `sitemap-productos.xml` con la
  URL del producto (`/p/<ean>`) y la imagen en `image:image/image:loc`. El slug
  de la URL es el nombre del producto, así que ahí se busca la referencia.
  Sus `robots.txt` prohíben `*?q=` y `/search/`: por eso NO se usa su buscador.
- `vtex` (tiendas VTEX: olimpica.com, haceb.com, electrolux.com.co,
  whirlpool.com.co): API pública `/api/catalog_system/pub/products/search?ft=<término>`.
  Cada SKU trae `ean`, `referenceId` y `images[].imageUrl`; la imagen grande se
  pide como `/ids/<n>-1000-1000/`.
- `jlc` (jlc-electronics.com): WooCommerce Store API
  `/wp-json/wc/store/v1/products?search=<referencia>`.
- `lg` (oficial, lg.com/co): su buscador es una SPA que no devuelve datos a un
  crawler honesto, pero `/co/sitemap.xml` lista las páginas de producto con el
  modelo en el slug. De la página salen las fotos `/content/dam/` cuyo archivo
  nombra ese modelo; el tamaño suele ir en el nombre (`2010x1334`).
- `homecenter` (homecenter.com.co): vetado, responde 403 de Cloudflare; no se usa.

Reglas aplicadas (ver PLAN-AMEH-FOTOS.md §Reglas de fuentes):
1. Solo fuentes permitidas; nada de buscadores ni de saltar protecciones.
2. Un host que responde 403 o 429 queda vetado en la corrida.
3. Ritmo de 1 petición por segundo por host, User-Agent `AMEH-catalogo/1.0`,
   timeouts de 20 s.
4. La coincidencia es obligatoria: `referencia`, `ean` o `nombre`.
5. Calidad mínima: lado menor >= 400 px y nada de banners.
6. Salida en WebP, 900 px en el lado mayor, calidad 82, RGB, blanco si hay
   transparencia.

Uso:
    python3 fotos.py --entrada entrada.json --salida .
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import Any

try:
    from PIL import Image
except ImportError:  # pragma: no cover - entorno sin Pillow
    Image = None  # type: ignore[assignment]

USER_AGENT = "AMEH-catalogo/1.0"
TIMEOUT_S = 20
RITMO_S = 1.0
MIN_LADO = 400
LADO_SALIDA = 900
CALIDAD_WEBP = 82
MAX_FOTOS = 2

CACHE_DIR_POR_DEFECTO = os.path.join(".cache", "fotos")

RE_ALFA = re.compile(r"[^A-Z0-9]")
RE_DIGITOS = re.compile(r"\D")
RE_JSONLD = re.compile(
    r"<script[^>]*type=[\"']application/ld\+json[\"'][^>]*>(.*?)</script>", re.S | re.I
)
RE_SITEMAP_LOC = re.compile(r"<loc>(.*?)</loc>", re.S | re.I)
RE_SITEMAP_IMG = re.compile(r"<image:loc>(.*?)</image:loc>", re.S | re.I)
RE_SITEMAP_URL = re.compile(r"<url>(.*?)</url>", re.S | re.I)
RE_OG_IMAGE = re.compile(
    r"<meta[^>]+property=[\"']og:image[\"'][^>]+content=[\"']([^\"']+)[\"']", re.I
)
RE_OG_IMAGE_ALT = re.compile(
    r"<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+property=[\"']og:image[\"']", re.I
)
RE_TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.S | re.I)
RE_IMAGEN_LG = re.compile(
    r"((?:https://www\.lg\.com)?/content/dam[^\"'\<>]+?\.(?:jpg|jpeg|png))", re.I
)
RE_MEDIDAS = re.compile(r"(\d{3,4})x(\d{3,4})")
RE_IMAGEN_SAMSUNG = re.compile(
    r"https://images\.samsung\.com/is/image/samsung/[^\"'\\\s]+", re.I
)


# ---------------------------------------------------------------- utilidades


def normaliza_ref(valor: Any) -> str:
    """Normaliza una referencia: solo alfanuméricos en mayúsculas."""
    if valor is None:
        return ""
    return RE_ALFA.sub("", str(valor).upper())


def normaliza_ean(valor: Any) -> str:
    """Normaliza un EAN/GTIN: solo dígitos, con 13 dígitos cuando se puede."""
    if valor is None:
        return ""
    digitos = RE_DIGITOS.sub("", str(valor))
    if len(digitos) == 14 and digitos.startswith("0"):
        digitos = digitos[1:]
    return digitos


def normaliza_texto(valor: Any) -> str:
    """Normaliza un texto libre para comparar referencias dentro de él."""
    if valor is None:
        return ""
    return RE_ALFA.sub("", str(valor).upper())


def variantes_referencia(valor: Any) -> list[str]:
    """Variantes legibles de una referencia para buscar dentro de un texto.

    `43LB6500PSB.AWC` -> `43LB6500PSBAWC`, `43LB6500PSB`.
    `F-UN58U8500HKX + BARRA` -> `FUN58U8500HKXBARRA`, `FUN58U8500HKX`,
    `UN58U8500HKX` (se quita el prefijo de letras).
    """
    texto = str(valor or "")
    base = normaliza_ref(texto)
    if not base:
        return []
    variantes: list[str] = [base]
    for corte in (".", "+"):
        if corte in texto:
            parte = normaliza_ref(texto.split(corte)[0])
            if parte and parte not in variantes:
                variantes.append(parte)
    # prefijos de tienda pegados con guion: "F-UN58U8500HKX" -> "UN58U8500HKX"
    sin_prefijo = re.sub(r"^[A-Z]{1,3}-(?=[A-Z0-9])", "", texto, flags=re.I)
    if sin_prefijo != texto:
        parte = normaliza_ref(sin_prefijo.split("+")[0].split(".")[0])
        if parte and parte not in variantes:
            variantes.append(parte)
    return [v for v in variantes if len(v) >= 6]


def es_banner(ancho: int, alto: int) -> bool:
    """True si la imagen parece un banner (proporción muy alargada)."""
    if ancho <= 0 or alto <= 0:
        return True
    largo = max(ancho, alto)
    corto = min(ancho, alto)
    return (largo / corto) >= 3.0


def valida_calidad(ancho: int, alto: int) -> tuple[bool, str]:
    """Valida el tamaño de la imagen original según la regla 6 del plan."""
    if ancho <= 0 or alto <= 0:
        return False, "imagen_ilegible"
    if es_banner(ancho, alto):
        return False, "imagen_banner"
    if min(ancho, alto) < MIN_LADO:
        return False, "imagen_baja_calidad"
    return True, "ok"


# ------------------------------------------------------------- coincidencia


@dataclass
class Candidato:
    """Producto encontrado en una fuente, con su imagen y sus textos."""

    pagina: str
    url_imagen: str
    titulo: str = ""
    sku: str = ""
    mpn: str = ""
    ean: str = ""
    texto: str = ""
    extra: dict[str, Any] = field(default_factory=dict)


def valida_coincidencia(
    producto: dict[str, Any], candidato: Candidato
) -> tuple[bool, str]:
    """Comprueba si el candidato es el mismo modelo que el producto.

    Devuelve `(ok, modo)` con modo en `referencia`, `ean`, `nombre` o `''`.
    """
    ean = normaliza_ean(producto.get("codigo"))
    titulo = normaliza_texto(candidato.titulo)
    cuerpo = normaliza_texto(
        " ".join(
            [
                candidato.titulo,
                candidato.sku,
                candidato.mpn,
                candidato.texto,
                candidato.pagina,
                str(candidato.extra.get("nombre", "")),
            ]
        )
    )

    for variante in variantes_referencia(producto.get("referencia")):
        if variante in titulo or variante in normaliza_texto(candidato.sku):
            return True, "referencia"
        if variante in normaliza_texto(candidato.mpn):
            return True, "referencia"

    if ean:
        ean_candidato = normaliza_ean(candidato.ean) or normaliza_ean(
            str(candidato.extra.get("ean", ""))
        )
        if ean_candidato and ean_candidato == ean:
            return True, "ean"

    modo_nombre = _coincide_por_nombre(producto, candidato)
    if modo_nombre:
        return True, modo_nombre
    return False, ""


def _coincide_por_nombre(producto: dict[str, Any], candidato: Candidato) -> str:
    """Coincidencia floja por marca y atributos clave (solo genéricos)."""
    marca = normaliza_texto(producto.get("marca"))
    texto = normaliza_texto(
        " ".join(
            [candidato.titulo, candidato.texto, str(candidato.extra.get("nombre", ""))]
        )
    )
    if not marca or not texto or marca not in texto:
        return ""
    clave = _atributos_clave(producto.get("nombre"))
    if not clave:
        return ""
    comunes = [a for a in clave if len(a) >= 4 and a in texto]
    if not comunes:
        return ""
    return "nombre"


def _atributos_clave(nombre: Any) -> list[str]:
    """Extrae tokens con dígitos del nombre del producto."""
    tokens = re.findall(r"[A-Z0-9]{4,}", str(nombre or "").upper())
    return [t for t in tokens if any(c.isdigit() for c in t)]


# ------------------------------------------------------------------- HTTP


class HostVetado(Exception):
    """El host respondió 403 o 429: se abandona en la corrida."""


class Cliente:
    """Cliente HTTP con caché en disco, ritmo por host y veto de hosts."""

    def __init__(self, cache_dir: str = CACHE_DIR_POR_DEFECTO, dormir: bool = True):
        self.cache_dir = cache_dir
        self.dormir = dormir
        self.ultima_peticion: dict[str, float] = {}
        self.vetados: set[str] = set()
        os.makedirs(self.cache_dir, exist_ok=True)

    def _ruta_cache(self, url: str) -> tuple[str, str]:
        clave = hashlib.sha1(url.encode("utf-8")).hexdigest()
        return (
            os.path.join(self.cache_dir, f"{clave}.bin"),
            os.path.join(self.cache_dir, f"{clave}.json"),
        )

    def _leer_cache(self, url: str) -> tuple[int, bytes] | None:
        ruta_bin, ruta_meta = self._ruta_cache(url)
        if not (os.path.exists(ruta_bin) and os.path.exists(ruta_meta)):
            return None
        try:
            with open(ruta_meta, encoding="utf-8") as f:
                meta = json.load(f)
            with open(ruta_bin, "rb") as f:
                datos = f.read()
        except (OSError, ValueError):
            return None
        return int(meta.get("status", 0)), datos

    def _guardar_cache(self, url: str, status: int, datos: bytes) -> None:
        ruta_bin, ruta_meta = self._ruta_cache(url)
        try:
            with open(ruta_bin, "wb") as f:
                f.write(datos)
            with open(ruta_meta, "w", encoding="utf-8") as f:
                json.dump({"url": url, "status": status}, f)
        except OSError:
            pass

    def _esperar(self, host: str) -> None:
        if not self.dormir:
            return
        ahora = time.monotonic()
        previa = self.ultima_peticion.get(host, 0.0)
        espera = RITMO_S - (ahora - previa)
        if espera > 0:
            time.sleep(espera)
        self.ultima_peticion[host] = time.monotonic()

    def get(self, url: str) -> tuple[int, bytes]:
        """Descarga una URL. Devuelve (status, cuerpo)."""
        host = urllib.parse.urlsplit(url).netloc.lower()
        if host in self.vetados:
            raise HostVetado(f"host vetado: {host}")
        cacheado = self._leer_cache(url)
        if cacheado is not None:
            return cacheado
        self._esperar(host)
        peticion = urllib.request.Request(
            url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"}
        )
        try:
            with urllib.request.urlopen(peticion, timeout=TIMEOUT_S) as respuesta:
                status = respuesta.status
                datos = respuesta.read()
        except urllib.error.HTTPError as error:
            status = error.code
            datos = b""
            if status in (403, 429):
                self.vetados.add(host)
                raise HostVetado(f"{host} respondió {status}")
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise HostVetado(f"error de red en {url}: {error}") from error
        self._guardar_cache(url, status, datos)
        return status, datos


# ------------------------------------------------------------- utilidades


def texto_jsonld(html: str) -> list[dict[str, Any]]:
    """Extrae los objetos JSON-LD de un HTML."""
    objetos: list[dict[str, Any]] = []
    for bloque in RE_JSONLD.findall(html):
        try:
            datos = json.loads(bloque.strip())
        except ValueError:
            continue
        if isinstance(datos, list):
            objetos.extend(d for d in datos if isinstance(d, dict))
        elif isinstance(datos, dict):
            objetos.append(datos)
    return objetos


def jsonld_producto(html: str) -> dict[str, Any] | None:
    """Devuelve el objeto JSON-LD de tipo Product, si existe."""
    for objeto in texto_jsonld(html):
        tipos = objeto.get("@type")
        tipos = tipos if isinstance(tipos, list) else [tipos]
        if "Product" in tipos:
            return objeto
    return None


def og_image(html: str) -> str:
    """Devuelve la URL de og:image de un HTML."""
    for patron in (RE_OG_IMAGE, RE_OG_IMAGE_ALT):
        encontrado = patron.search(html)
        if encontrado:
            return encontrado.group(1).strip()
    return ""


def titulo_html(html: str) -> str:
    """Devuelve el <title> de un HTML, sin ruido."""
    encontrado = RE_TITLE.search(html)
    return re.sub(r"\s+", " ", encontrado.group(1)).strip() if encontrado else ""


def dominio_fuente(url: str) -> str:
    """Dominio sin www de una URL."""
    return urllib.parse.urlsplit(url).netloc.lower().replace("www.", "")


def imagen_vtex_grande(url: str) -> str:
    """Agranda una imagen VTEX: /ids/<n>-<a>-<b>/ -> /ids/<n>-1000-1000/."""
    return re.sub(r"/ids/(\d+)(?:-\d+-\d+)?/", r"/ids/\1-1000-1000/", url)


def imagen_samsung_grande(url: str) -> str:
    """Saca la versión grande de una imagen de Samsung (`-thumb-`)."""
    return re.sub(r"-thumb-", "-", url)


# ---------------------------------------------------------------- fuentes


class Fuente:
    """Base de los adaptadores de fuente."""

    nombre: str = "fuente"
    dominios: tuple[str, ...] = ()

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        raise NotImplementedError

    def _terminos(self, producto: dict[str, Any]) -> list[str]:
        """Términos de búsqueda de un producto (referencia y EAN)."""
        terminos: list[str] = []
        ref = producto.get("referencia")
        codigo = producto.get("codigo")
        if ref:
            terminos.append(str(ref))
            base = str(ref).split(".")[0].split("+")[0].strip()
            if base and base not in terminos:
                terminos.append(base)
        if codigo:
            terminos.append(str(codigo))
        return terminos


class FuenteSamsung(Fuente):
    """Sitio oficial de Samsung: sitemaps + JSON-LD de producto."""

    nombre = "samsung"
    dominios = ("samsung.com",)
    SITEMAPS = (
        "https://www.samsung.com/co/sitemap.xml",
        "https://www.samsung.com/co/im-sitemap.xml",
        "https://www.samsung.com/co/vd-sitemap.xml",
        "https://www.samsung.com/co/assorted-sitemap.xml",
        "https://www.samsung.com/co/da-sitemap.xml",
    )

    def _urls_sitemap(self, cliente: Cliente) -> list[str]:
        urls: list[str] = []
        for sitemap in self.SITEMAPS:
            try:
                _status, datos = cliente.get(sitemap)
            except HostVetado:
                break
            xml = datos.decode("utf-8", "ignore")
            if "<sitemapindex" in xml:
                urls.extend(RE_SITEMAP_LOC.findall(xml))
            else:
                for bloque in RE_SITEMAP_URL.findall(xml):
                    loc = RE_SITEMAP_LOC.search(bloque)
                    if loc:
                        urls.append(loc.group(1))
        return [u for u in urls if "/co/" in u]

    def _imagen_principal(self, html: str, producto_ld: dict[str, Any]) -> str:
        """Elige la imagen grande del producto entre las URLs de la página.

        La galería de Samsung publica la miniatura (`-thumb-`) y la grande con
        otro identificador; por eso se recogen las URLs `images.samsung.com`
        de la página y se descartan las miniaturas y las de `og/`.
        """
        encontradas = [
            url
            for url in dict.fromkeys(RE_IMAGEN_SAMSUNG.findall(html))
            if "-thumb-" not in url and "/og/" not in url
        ]
        if encontradas:
            return encontradas[0]
        imagen = producto_ld.get("image")
        if isinstance(imagen, list):
            imagen = imagen[0] if imagen else ""
        if isinstance(imagen, dict):
            imagen = imagen.get("url", "")
        imagen = str(imagen or "") or og_image(html)
        if imagen.startswith("//"):
            imagen = "https:" + imagen
        return imagen_samsung_grande(imagen)

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        ref = normaliza_ref(producto.get("referencia"))
        codigo = normaliza_ean(producto.get("codigo"))
        variantes = variantes_referencia(producto.get("referencia"))
        if not ref and not codigo:
            return []
        candidatos: list[Candidato] = []
        vistos: set[str] = set()
        for url in self._urls_sitemap(cliente):
            slug = normaliza_texto(urllib.parse.urlsplit(url).path)
            if ref and not any(v in slug for v in variantes):
                continue
            if url in vistos:
                continue
            vistos.add(url)
            try:
                _status, datos = cliente.get(url)
            except HostVetado:
                continue
            html = datos.decode("utf-8", "ignore")
            producto_ld = jsonld_producto(html)
            if not producto_ld:
                continue
            imagen = self._imagen_principal(html, producto_ld)
            if not imagen:
                continue
            candidatos.append(
                Candidato(
                    pagina=url,
                    url_imagen=imagen_samsung_grande(imagen),
                    titulo=str(producto_ld.get("name", "")),
                    sku=str(producto_ld.get("sku", "")),
                    texto=titulo_html(html),
                    extra={"nombre": producto_ld.get("name", "")},
                )
            )
            if len(candidatos) >= 5:
                break
        return candidatos


class FuenteLg(Fuente):
    """Sitio oficial de LG: sitemap + fotos de la página que nombran el modelo."""

    nombre = "lg"
    dominios = ("lg.com",)
    SITEMAP = "https://www.lg.com/co/sitemap.xml"

    @staticmethod
    def imagenes(html: str, variantes: list[str]) -> list[str]:
        """Fotos de la página cuyo archivo nombra el modelo, sin iconos ni banners."""
        salida: list[str] = []
        # La primera buena es la que se guarda: la que la página declara como principal, de frente. El resto de la
        # galería mezcla detalles e interiores.
        for url in dict.fromkeys([og_image(html), *RE_IMAGEN_LG.findall(html)]):
            partes = urllib.parse.urlsplit(urllib.parse.urljoin("https://www.lg.com", url))
            camino = urllib.parse.unquote(partes.path)
            if "/content/dam/" not in camino or not any(v in normaliza_texto(camino) for v in variantes):
                continue
            medidas = RE_MEDIDAS.search(camino)
            if medidas and not valida_calidad(int(medidas[1]), int(medidas[2]))[0]:
                continue
            salida.append(urllib.parse.urlunsplit(partes._replace(path=urllib.parse.quote(camino), query="")))
        return list(dict.fromkeys(salida))

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        variantes = variantes_referencia(producto.get("referencia"))
        if not variantes:
            return []
        status, datos = cliente.get(self.SITEMAP)
        if status != 200:
            return []
        candidatos: list[Candidato] = []
        for url in dict.fromkeys(RE_SITEMAP_LOC.findall(datos.decode("utf-8", "ignore"))):
            slug = urllib.parse.urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1]
            if not any(v in normaliza_texto(slug) for v in variantes):
                continue
            status, pagina = cliente.get(url)
            if status != 200:
                continue
            html = pagina.decode("utf-8", "ignore")
            titulo = titulo_html(html)
            candidatos.extend(
                Candidato(pagina=url, url_imagen=imagen, titulo=titulo, sku=slug)
                for imagen in self.imagenes(html, variantes)[:5]
            )
            if candidatos:
                break
        return candidatos


class FuenteRimax(Fuente):
    """Tienda oficial Rimax (Shopify): /products.json con barcode por variante."""

    nombre = "rimax"
    dominios = ("rimax.com.co",)
    PAGINAS = 4

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        ref = normaliza_ref(producto.get("referencia"))
        ean = normaliza_ean(producto.get("codigo"))
        variantes = variantes_referencia(producto.get("referencia"))
        if not ref and not ean:
            return []
        candidatos: list[Candidato] = []
        for pagina in range(1, self.PAGINAS + 1):
            url = f"https://www.rimax.com.co/products.json?limit=250&page={pagina}"
            try:
                status, datos = cliente.get(url)
            except HostVetado:
                break
            if status != 200:
                break
            try:
                lista = json.loads(datos.decode("utf-8", "ignore"))
            except ValueError:
                break
            if not isinstance(lista, list) or not lista:
                break
            for item in lista:
                titulo = str(item.get("title", ""))
                variantes_item = item.get("variants", []) or []
                eans = [normaliza_ean(v.get("barcode", "")) for v in variantes_item]
                sku = str(variantes_item[0].get("sku", "")) if variantes_item else ""
                por_ean = bool(ean) and ean in eans
                por_ref = bool(ref) and any(
                    v in normaliza_texto(titulo + " " + sku) for v in variantes
                )
                if not por_ean and not por_ref:
                    continue
                imagenes = item.get("images", []) or []
                for imagen in imagenes[:MAX_FOTOS]:
                    url_imagen = imagen.get("src", "") if isinstance(imagen, dict) else ""
                    if not url_imagen:
                        continue
                    candidatos.append(
                        Candidato(
                            pagina=f"https://www.rimax.com.co/products/{item.get('handle', '')}",
                            url_imagen=url_imagen,
                            titulo=titulo,
                            sku=sku,
                            ean=ean if por_ean else "",
                            texto=titulo,
                            extra={"nombre": titulo},
                        )
                    )
                if len(candidatos) >= 6:
                    return candidatos
        return candidatos


class FuenteSitemapTienda(Fuente):
    """Tiendas con sitemap de productos (alkosto, ktronix)."""

    nombre = "tienda-sitemap"
    dominios: tuple[str, ...] = ()
    URL_SITEMAP = ""

    def _entradas(self, cliente: Cliente) -> list[tuple[str, str]]:
        try:
            status, datos = cliente.get(self.URL_SITEMAP)
        except HostVetado:
            return []
        if status != 200:
            return []
        xml = datos.decode("utf-8", "ignore")
        entradas: list[tuple[str, str]] = []
        for bloque in RE_SITEMAP_URL.findall(xml):
            loc = RE_SITEMAP_LOC.search(bloque)
            if not loc:
                continue
            imagen = RE_SITEMAP_IMG.search(bloque)
            entradas.append((loc.group(1), imagen.group(1) if imagen else ""))
        return entradas

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        ref = normaliza_ref(producto.get("referencia"))
        ean = normaliza_ean(producto.get("codigo"))
        variantes = variantes_referencia(producto.get("referencia"))
        if not ref and not ean:
            return []
        candidatos: list[Candidato] = []
        for url, imagen in self._entradas(cliente):
            camino = urllib.parse.urlsplit(url).path
            slug = normaliza_texto(camino)
            ean_url = ""
            encontrado = re.search(r"/p/(\d{8,14})", camino)
            if encontrado:
                ean_url = encontrado.group(1)
            por_ean = bool(ean) and ean_url and normaliza_ean(ean_url) == ean
            por_ref = bool(ref) and any(v in slug for v in variantes)
            if not por_ean and not por_ref:
                continue
            if not imagen:
                continue
            titulo = urllib.parse.unquote(
                camino.rstrip("/").split("/")[-1].replace("-", " ")
            )
            candidatos.append(
                Candidato(
                    pagina=url,
                    url_imagen=imagen,
                    titulo=titulo,
                    ean=ean_url,
                    texto=titulo,
                    extra={"nombre": titulo},
                )
            )
            if len(candidatos) >= 5:
                break
        return candidatos


class FuenteVtex(Fuente):
    """Tiendas VTEX: API pública catalog_system/pub/products/search."""

    nombre = "vtex"
    dominios: tuple[str, ...] = ()
    BASE = ""

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        ref = normaliza_ref(producto.get("referencia"))
        ean = normaliza_ean(producto.get("codigo"))
        variantes = variantes_referencia(producto.get("referencia"))
        terminos = self._terminos(producto)
        if not terminos:
            return []
        vistos: set[str] = set()
        candidatos: list[Candidato] = []
        for termino in terminos:
            url = (
                f"{self.BASE}/api/catalog_system/pub/products/search"
                f"?ft={urllib.parse.quote(termino)}&_from=0&_to=19"
            )
            try:
                status, datos = cliente.get(url)
            except HostVetado:
                break
            if status != 200:
                continue
            try:
                productos = json.loads(datos.decode("utf-8", "ignore"))
            except ValueError:
                continue
            if not isinstance(productos, list):
                continue
            for item in productos:
                nombre = str(item.get("productName", ""))
                texto_ref = " ".join(
                    [
                        nombre,
                        str(item.get("linkText", "")),
                        str(item.get("productReference", "")),
                    ]
                )
                if ref and not any(v in normaliza_texto(texto_ref) for v in variantes):
                    continue
                for sku in item.get("items", []) or []:
                    sku_ean = normaliza_ean(sku.get("ean", ""))
                    ref_ids = " ".join(
                        str(r.get("Value", "")) for r in sku.get("referenceId", []) or []
                    )
                    por_ean = bool(ean) and sku_ean == ean
                    por_ref = bool(ref) and any(
                        v in normaliza_texto(ref_ids + " " + nombre) for v in variantes
                    )
                    if not por_ean and not por_ref:
                        continue
                    for imagen in sku.get("images", []) or []:
                        url_imagen = (
                            imagen.get("imageUrl", "") if isinstance(imagen, dict) else ""
                        )
                        if not url_imagen or url_imagen in vistos:
                            continue
                        vistos.add(url_imagen)
                        candidatos.append(
                            Candidato(
                                pagina=str(item.get("link", "")),
                                url_imagen=imagen_vtex_grande(url_imagen),
                                titulo=str(sku.get("nameComplete") or nombre),
                                sku=ref_ids,
                                ean=sku_ean,
                                texto=nombre,
                                extra={"nombre": nombre},
                            )
                        )
                        if len(candidatos) >= 6:
                            return candidatos
        return candidatos


class FuenteJlc(Fuente):
    """JLC: WooCommerce Store API."""

    nombre = "jlc"
    dominios = ("jlc-electronics.com",)
    BASE = "https://jlc-electronics.com"

    def buscar(self, producto: dict[str, Any], cliente: Cliente) -> list[Candidato]:
        ref = normaliza_ref(producto.get("referencia"))
        ean = normaliza_ean(producto.get("codigo"))
        variantes = variantes_referencia(producto.get("referencia"))
        if not ref and not ean:
            return []
        terminos = self._terminos(producto)
        candidatos: list[Candidato] = []
        for termino in terminos:
            url = f"{self.BASE}/wp-json/wc/store/v1/products?search={urllib.parse.quote(termino)}"
            try:
                status, datos = cliente.get(url)
            except HostVetado:
                break
            if status != 200:
                continue
            try:
                productos = json.loads(datos.decode("utf-8", "ignore"))
            except ValueError:
                continue
            if not isinstance(productos, list):
                continue
            for item in productos:
                nombre = str(item.get("name", ""))
                sku = str(item.get("sku", ""))
                id_unico = str(item.get("global_unique_id", "") or item.get("id", ""))
                if ref and not any(v in normaliza_texto(nombre + " " + sku) for v in variantes):
                    continue
                if ean and ean not in normaliza_ean(sku + " " + id_unico):
                    continue
                imagenes = item.get("images", []) or []
                for imagen in imagenes[:MAX_FOTOS]:
                    url_imagen = imagen.get("src", "") if isinstance(imagen, dict) else ""
                    if not url_imagen:
                        continue
                    candidatos.append(
                        Candidato(
                            pagina=f"{self.BASE}/product/{item.get('slug', '')}",
                            url_imagen=url_imagen,
                            titulo=nombre,
                            sku=sku,
                            ean=normaliza_ean(id_unico),
                            texto=nombre,
                            extra={"nombre": nombre},
                        )
                    )
                if len(candidatos) >= 4:
                    return candidatos
        return candidatos


# --------------------------------------------------------- registro global


def _fuente_alkosto() -> FuenteSitemapTienda:
    fuente = FuenteSitemapTienda()
    fuente.nombre = "alkosto"
    fuente.dominios = ("alkosto.com",)
    fuente.URL_SITEMAP = "https://www.alkosto.com/sitemap-productos.xml"
    return fuente


def _fuente_ktronix() -> FuenteSitemapTienda:
    fuente = FuenteSitemapTienda()
    fuente.nombre = "ktronix"
    fuente.dominios = ("ktronix.com",)
    fuente.URL_SITEMAP = "https://www.ktronix.com/sitemap-productos.xml"
    return fuente


def _fuente_vtex(dominio: str, base: str) -> FuenteVtex:
    fuente = FuenteVtex()
    fuente.nombre = f"vtex-{dominio}"
    fuente.dominios = (dominio,)
    fuente.BASE = base
    return fuente


def registra_fuentes() -> dict[str, Fuente]:
    """Devuelve las fuentes por nombre, en el orden de preferencia."""
    fuentes = [
        FuenteSamsung(),
        FuenteLg(),
        FuenteRimax(),
        _fuente_alkosto(),
        _fuente_ktronix(),
        _fuente_vtex("olimpica.com", "https://www.olimpica.com"),
        _fuente_vtex("haceb.com", "https://www.haceb.com"),
        _fuente_vtex("electrolux.com.co", "https://www.electrolux.com.co"),
        _fuente_vtex("whirlpool.com.co", "https://www.whirlpool.com.co"),
        FuenteJlc(),
    ]
    return {fuente.nombre: fuente for fuente in fuentes}


# Orden de fuentes por marca: primero la oficial de la marca, luego las tiendas.
FUENTES_POR_MARCA: dict[str, list[str]] = {
    "samsung": ["samsung"],
    "rimax": ["rimax"],
    "lg": ["lg"],
    "mabe": [],
    "whirlpool": ["vtex-whirlpool.com.co"],
    "haceb": ["vtex-haceb.com"],
    "electrolux": ["vtex-electrolux.com.co"],
    "olimpica": ["vtex-olimpica.com"],
    "epson": [],
    "brother": [],
    "oster": [],
    "remington": [],
    "xiaomi": [],
    "infinix": [],
    "asus": [],
    "acer": [],
    "jlc": ["jlc"],
    "hyundai": [],
    "blackdecker": [],
    "espumasdelvalle": [],
    "spring": [],
}

FUENTES_TIENDAS = [
    "alkosto",
    "ktronix",
    "vtex-olimpica.com",
    "vtex-haceb.com",
    "vtex-electrolux.com.co",
    "vtex-whirlpool.com.co",
    "jlc",
]


def fuentes_para_marca(marca: str) -> list[str]:
    """Lista de fuentes a probar para una marca: oficial primero, luego tiendas."""
    oficial = FUENTES_POR_MARCA.get(normaliza_texto(marca).lower(), [])
    lista = list(oficial)
    for tienda in FUENTES_TIENDAS:
        if tienda not in lista:
            lista.append(tienda)
    return lista


# ------------------------------------------------------------- descarga


def descarga_imagen(url_imagen: str, cliente: Cliente) -> tuple[bytes | None, int, int, str]:
    """Descarga una imagen y devuelve (bytes, ancho, alto, motivo_error)."""
    try:
        status, datos = cliente.get(url_imagen)
    except HostVetado as error:
        return None, 0, 0, str(error)
    if status != 200 or not datos:
        return None, 0, 0, f"http_{status}"
    try:
        with Image.open(io.BytesIO(datos)) as imagen:
            ancho, alto = imagen.size
    except Exception:  # noqa: BLE001 - imagen ilegible
        return None, 0, 0, "imagen_ilegible"
    return datos, ancho, alto, ""


def convierte_webp(datos: bytes, ruta_salida: str) -> tuple[int, int]:
    """Convierte la imagen a WebP de 900 px, calidad 82, RGB y fondo blanco."""
    with Image.open(io.BytesIO(datos)) as imagen:
        original = imagen.size
        if imagen.mode in ("RGBA", "LA", "P"):
            imagen = imagen.convert("RGBA")
            fondo = Image.new("RGB", imagen.size, (255, 255, 255))
            fondo.paste(imagen, mask=imagen.split()[-1])
            imagen = fondo
        else:
            imagen = imagen.convert("RGB")
        if max(imagen.size) > LADO_SALIDA:
            escala = LADO_SALIDA / max(imagen.size)
            nuevo = (
                max(1, round(imagen.size[0] * escala)),
                max(1, round(imagen.size[1] * escala)),
            )
            imagen = imagen.resize(nuevo, Image.LANCZOS)
        os.makedirs(os.path.dirname(ruta_salida) or ".", exist_ok=True)
        imagen.save(ruta_salida, "WEBP", quality=CALIDAD_WEBP)
    return original


# --------------------------------------------------------------- salidas


def escribe_json(ruta: str, datos: Any) -> None:
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)
        f.write("\n")


def lee_json(ruta: str, por_defecto: Any) -> Any:
    if not os.path.exists(ruta):
        return por_defecto
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return por_defecto


def entrada_productos(ruta_entrada: str) -> list[dict[str, Any]]:
    """Lee la lista de productos de la entrada (JSON de objeto o de lista)."""
    datos = lee_json(ruta_entrada, [])
    if isinstance(datos, dict):
        productos = datos.get("productos", [])
    else:
        productos = datos
    return [p for p in productos if isinstance(p, dict) and p.get("id")]


# ------------------------------------------------------------- proceso


def procesa_producto(
    producto: dict[str, Any],
    fuentes: list[Fuente],
    cliente: Cliente,
    salida: str,
) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    """Busca la foto de un producto. Devuelve (entrada_manifiesto, entrada_faltante)."""
    probadas: list[str] = []
    id_producto = str(producto.get("id"))
    motivo_final = "sin_coincidencia"
    for fuente in fuentes:
        try:
            candidatos = fuente.buscar(producto, cliente)
        except HostVetado as error:
            probadas.append(f"host vetado: {error}")
            continue
        except Exception as error:  # noqa: BLE001 - un adaptador no tumba la corrida
            probadas.append(f"error adaptador {fuente.nombre}: {error}")
            continue
        if not candidatos:
            probadas.append(f"{fuente.nombre}: sin resultados")
            continue
        for candidato in candidatos:
            probadas.append(candidato.pagina)
            ok, modo = valida_coincidencia(producto, candidato)
            if not ok:
                continue
            datos, ancho, alto, motivo = descarga_imagen(candidato.url_imagen, cliente)
            if datos is None:
                probadas.append(f"{candidato.url_imagen} ({motivo})")
                motivo_final = "imagen_no_descargada"
                continue
            buena, motivo_calidad = valida_calidad(ancho, alto)
            if not buena:
                probadas.append(f"{candidato.url_imagen} ({motivo_calidad})")
                motivo_final = motivo_calidad
                continue
            nombre_archivo = f"img/{id_producto}-1.webp"
            ruta = os.path.join(salida, nombre_archivo)
            ancho_orig, alto_orig = convierte_webp(datos, ruta)
            return (
                {
                    "id": id_producto,
                    "coincidencia": modo,
                    "fuente": dominio_fuente(candidato.pagina) or fuente.dominios[0],
                    "imagenes": [
                        {
                            "archivo": nombre_archivo,
                            "url_imagen": candidato.url_imagen,
                            "pagina": candidato.pagina,
                            "ancho_original": ancho_orig,
                            "alto_original": alto_orig,
                        }
                    ],
                },
                {},
            )
    return (
        None,
        {
            "id": id_producto,
            "motivo": motivo_final,
            "probadas": probadas,
        },
    )


def procesa_lote(
    productos: list[dict[str, Any]],
    salida: str,
    cliente: Cliente,
    manifiesto: list[dict[str, Any]],
    faltantes: list[dict[str, Any]],
    dominios_filtrados: set[str],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Procesa los productos y va escribiendo el manifiesto y los faltantes."""
    registro = registra_fuentes()

    def permitida(fuente: Fuente) -> bool:
        if not dominios_filtrados:
            return True
        for dominio in dominios_filtrados:
            if dominio in fuente.nombre or dominio in fuente.dominios:
                return True
        return False

    ya_resueltos = {str(entrada.get("id")) for entrada in manifiesto}
    for producto in productos:
        id_producto = str(producto.get("id"))
        if id_producto in ya_resueltos:
            continue
        fuentes = [
            registro[nombre]
            for nombre in fuentes_para_marca(str(producto.get("marca") or ""))
            if nombre in registro and permitida(registro[nombre])
        ]
        entrada_manifiesto, entrada_faltante = procesa_producto(
            producto, fuentes, cliente, salida
        )
        if entrada_manifiesto:
            manifiesto.append(entrada_manifiesto)
        else:
            faltantes.append(entrada_faltante)
        escribe_json(os.path.join(salida, "manifiesto.json"), manifiesto)
        escribe_json(os.path.join(salida, "faltantes.json"), faltantes)
    return manifiesto, faltantes


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Busca fotos de producto del catálogo AMEH."
    )
    parser.add_argument("--entrada", required=True, help="JSON con los productos a buscar")
    parser.add_argument("--salida", default=".", help="Carpeta donde escribir el resultado")
    parser.add_argument("--solo", default="", help="IDs separados por coma a buscar")
    parser.add_argument("--fuentes", default="", help="Dominios separados por coma a usar")
    parser.add_argument("--cache", default=CACHE_DIR_POR_DEFECTO, help="Carpeta de caché")
    args = parser.parse_args(argv)

    productos = entrada_productos(args.entrada)
    solo = {p.strip() for p in args.solo.split(",") if p.strip()}
    if solo:
        productos = [p for p in productos if str(p.get("id")) in solo]

    dominios_filtrados = {d.strip().lower() for d in args.fuentes.split(",") if d.strip()}

    salida = os.path.abspath(args.salida)
    os.makedirs(os.path.join(salida, "img"), exist_ok=True)
    cliente = Cliente(cache_dir=args.cache)

    manifiesto = lee_json(os.path.join(salida, "manifiesto.json"), [])
    if not isinstance(manifiesto, list):
        manifiesto = []
    faltantes: list[dict[str, Any]] = []

    manifiesto, faltantes = procesa_lote(
        productos, salida, cliente, manifiesto, faltantes, dominios_filtrados
    )

    escribe_json(os.path.join(salida, "manifiesto.json"), manifiesto)
    escribe_json(os.path.join(salida, "faltantes.json"), faltantes)
    print(
        f"fotos: {len(manifiesto)} en manifiesto, {len(faltantes)} faltantes "
        f"({len(productos)} productos revisados)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
