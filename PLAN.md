# PLAN — Tienda de motos Fratelli (SPA estática con kit ISWC por CDN)

1. Datos: se lee `data/productos.json` con `fetch`; ninguna copia de los datos en JS.
2. Kit: solo CDN, pin por SHA de 40 en `index.html` (hoy `3b76521a050a0644d71300c6ce87113f82b18db9`); bootstrap con `loader.min.mjs` y `globalThis.iswcLoader`.
3. Tema: `<html lang="es" data-theme="dark" data-palette="fratelli">`; las paletas Fratelli se cargan como plugin (`dist/cdn/`). `css/fratelli.css` solo deriva tokens `--fra-*` de la paleta; reglas en [DISENO.md](DISENO.md).
4. Rutas por hash (relativas, sin `/` inicial): `#/`, `#/catalogo`, `#/moto/<id>`, `#/carrito`, `#/checkout`, `#/contacto`.
5. Inicio: carrusel de promos (una lámina por moto con bono), eslogan «La moto que va contigo» y destacados.
6. Catálogo: filtros por categoría, rango de precio, cilindraje y orden; en móvil los filtros van en `iswc-drawer`.
7. Moto: galería, precio anterior tachado, precio actual destacado, cinta de bono, características, términos y CTA (WhatsApp si el carrito está apagado).
8. Carrito (apagado con `tienda.carrito: false`; `#/carrito` y `#/checkout` redirigen a `#/`): líneas, cantidad, quitar y total; persistido en `localStorage`.
9. Checkout: `iswc-stepper` (datos → entrega → confirmar) con `iswc-input`; sin pago real; al confirmar vacía el carrito y muestra el número de pedido simulado.
10. Contacto: solo WhatsApp (300 483 2643). Verificación con Playwright headless contra `python -m http.server 8765`.
