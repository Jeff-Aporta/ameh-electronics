// Efectos de la vitrina: nieve, entradas al hacer scroll, contadores y cuenta regresiva del bono.

import { pesos } from './dom.js';

// Optimización de animaciones: por defecto se respeta prefers-reduced-motion. El usuario puede
// apagarla (fra-animaciones) para ver todas las animaciones; queda en <html data-animaciones="todas">.
const CLAVE_ANIM = 'fra:animaciones';
if (localStorage.getItem(CLAVE_ANIM) === 'todas') document.documentElement.dataset.animaciones = 'todas';
const quieto = () => document.documentElement.dataset.animaciones !== 'todas' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Fra-nieve: copos que caen sobre el fondo, como en las piezas navideñas.
class FraNieve extends HTMLElement {
  connectedCallback() {
    if (quieto()) { this.replaceChildren(); return; }
    const lienzo = document.createElement('canvas');
    lienzo.setAttribute('aria-hidden', 'true');
    this.replaceChildren(lienzo);
    const ctx = lienzo.getContext('2d');
    let copos = [];
    const medir = () => {
      lienzo.width = innerWidth * devicePixelRatio;
      lienzo.height = innerHeight * devicePixelRatio;
      const n = Math.round(Math.min(110, innerWidth / 12));
      copos = Array.from({ length: n }, () => ({
        x: Math.random() * lienzo.width,
        y: Math.random() * lienzo.height,
        r: (Math.random() * 2.2 + 0.6) * devicePixelRatio,
        v: (Math.random() * 0.6 + 0.25) * devicePixelRatio,
        o: Math.random() * Math.PI * 2,
        a: Math.random() * 0.5 + 0.35,
      }));
    };
    medir();
    this._medir = medir;
    addEventListener('resize', medir);
    const paso = () => {
      ctx.clearRect(0, 0, lienzo.width, lienzo.height);
      // El color de la nieve sale de la paleta (CSS: --fra-nieve), así cambia con tema, panda y paleta.
      const tono = getComputedStyle(this).color;
      for (const c of copos) {
        c.y += c.v;
        c.o += 0.01;
        c.x += Math.sin(c.o) * 0.35 * devicePixelRatio;
        if (c.y > lienzo.height + 5) { c.y = -5; c.x = Math.random() * lienzo.width; }
        ctx.beginPath();
        ctx.fillStyle = tono;
        ctx.globalAlpha = c.a;
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      this._cuadro = requestAnimationFrame(paso);
    };
    paso();
  }

  disconnectedCallback() {
    cancelAnimationFrame(this._cuadro);
    removeEventListener('resize', this._medir);
  }
}

// Fra-cuenta-regresiva: días, horas, minutos y segundos hasta el fin del bono (31 de diciembre).
class FraCuentaRegresiva extends HTMLElement {
  connectedCallback() {
    const ahora = new Date();
    this._fin = new Date(ahora.getFullYear(), 11, 31, 23, 59, 59);
    this.pintar();
    this._reloj = setInterval(() => this.pintar(), 1000);
  }

  disconnectedCallback() {
    clearInterval(this._reloj);
  }

  pintar() {
    let s = Math.max(0, Math.floor((this._fin - new Date()) / 1000));
    const partes = [['d', 86400], ['h', 3600], ['m', 60], ['s', 1]].map(([u, t]) => {
      const v = Math.floor(s / t);
      s -= v * t;
      return [u, v];
    });
    const celdas = partes.map(([u, v]) => {
      const celda = document.createElement('span');
      celda.className = 'cuenta-celda';
      celda.dataset.iswcSurface = 'paper';
      const num = document.createElement('b');
      num.textContent = String(v).padStart(2, '0');
      const et = document.createElement('small');
      et.textContent = u;
      celda.append(num, et);
      return celda;
    });
    this.replaceChildren(...celdas);
  }
}

// Fra-animaciones: interruptor «Reducir animaciones» (encendido por defecto). Apagarlo muestra todas
// las animaciones aunque el sistema pida reducirlas; sirve para revisarlas.
class FraAnimaciones extends HTMLElement {
  connectedCallback() {
    if (this.firstChild) return;
    const sw = document.createElement('iswc-switch');
    sw.textContent = 'Reducir animaciones';
    sw.checked = document.documentElement.dataset.animaciones !== 'todas';
    if (sw.checked) sw.setAttribute('checked', '');
    sw.title = 'Encendido: respeta la preferencia del sistema de reducir el movimiento';
    sw.addEventListener('iswc-change', () => this.#aplicar(sw.checked));
    sw.addEventListener('change', () => this.#aplicar(sw.checked));
    this.append(sw);
  }

  #aplicar(reducir) {
    const raiz = document.documentElement;
    if (reducir) { delete raiz.dataset.animaciones; localStorage.removeItem(CLAVE_ANIM); }
    else { raiz.dataset.animaciones = 'todas'; localStorage.setItem(CLAVE_ANIM, 'todas'); }
    // La nieve se vuelve a montar para encenderse o apagarse al instante.
    document.querySelectorAll('fra-nieve').forEach((n) => { n.disconnectedCallback?.(); n.connectedCallback(); });
  }
}

for (const [tag, clase] of [['fra-nieve', FraNieve], ['fra-cuenta-regresiva', FraCuentaRegresiva], ['fra-animaciones', FraAnimaciones]]) {
  if (!customElements.get(tag)) customElements.define(tag, clase);
}

/** Cuenta desde 0 hasta el valor de [data-contar] con formato de pesos. */
function contar(nodo) {
  const meta = Number(nodo.dataset.contar);
  if (!Number.isFinite(meta) || quieto()) return;
  const inicio = performance.now();
  const dur = 1100;
  const paso = (t) => {
    const k = Math.min(1, (t - inicio) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    nodo.textContent = pesos(Math.round((meta * e) / 1000) * 1000);
    if (k < 1) requestAnimationFrame(paso);
    else nodo.textContent = pesos(meta);
  };
  requestAnimationFrame(paso);
}

const observador = new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('visible');
    if (e.target.dataset.contar) contar(e.target);
    observador.unobserve(e.target);
  }
}, { threshold: 0.12 });

/** Observa los nodos nuevos con .revelar o [data-contar]. */
function vigilar(raiz) {
  raiz.querySelectorAll('.revelar:not(.visto), [data-contar]:not(.visto)').forEach((n) => {
    n.classList.add('visto');
    observador.observe(n);
  });
}

export function iniciarEfectos(vista) {
  vigilar(document);
  new MutationObserver(() => vigilar(vista)).observe(vista, { childList: true, subtree: true });
}

/** Rebote del contador del carrito cuando cambia. */
export function rebotar(nodo) {
  if (!nodo) return;
  nodo.classList.remove('rebote');
  void nodo.offsetWidth;
  nodo.classList.add('rebote');
}
