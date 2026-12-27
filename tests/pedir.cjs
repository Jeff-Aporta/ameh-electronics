// fetch con hasta 3 intentos ante un 5xx: GitHub Pages suelta algún 503 cuando se piden cientos de páginas seguidas. Si persiste, se devuelve tal cual.
module.exports = async function pedir(url) {
  for (let intento = 1; ; intento += 1) {
    const r = await fetch(url);
    if (r.status < 500 || intento === 3) return r;
    await r.arrayBuffer();
    await new Promise((s) => { setTimeout(s, 1000 * intento); });
  }
};
