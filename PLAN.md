# PLAN — Tienda de motos Fratelli (SPA estática con kit ISWC por CDN)

1. Datos: se lee `data/productos.json` con `fetch`; ninguna copia de los datos en JS.
2. Kit: solo CDN, pin `is-webcomponents@a563b931960517bcc0ce45d1d4dedfa6d90def3d`; bootstrap con `loader.min.mjs` y `globalThis.iswcLoader`.
3. Tema: `<html lang="es" data-theme="dark" data-palette="esmeralda">` + `css/fratelli.css` que sobreescribe tokens `--iswc-*` (marca verde, fondo verde petróleo) y su variante clara.
4. Rutas por hash (relativas, sin `/` inicial): `#/`, `#/catalogo`, `#/moto/<id>`, `#/carrito`, `#/checkout`, `#/contacto`.
5. Inicio: carrusel de promos (una lámina por moto con bono), eslogan «La moto que va contigo» y destacados.
6. Catálogo: filtros por categoría, rango de precio, cilindraje y orden; en móvil los filtros van en `iswc-drawer`.
7. Moto: galería, precio anterior tachado en rojo, precio actual en blanco extra-bold, cinta verde de bono, características, términos y CTA de carrito.
8. Carrito: líneas, cantidad, quitar y total; persistido en `localStorage`.
9. Checkout: `iswc-stepper` (datos → entrega → confirmar) con `iswc-input`; sin pago real; al confirmar vacía el carrito y muestra el número de pedido simulado.
10. Contacto: teléfono, WhatsApp y formulario simulado. Verificación con Playwright headless contra `python -m http.server 8765`.
