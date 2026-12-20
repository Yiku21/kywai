/* Lo que comparten las páginas nuevas de kywai.app: cabecera, pie, fondo y el reloj de las animaciones. */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, x) => a + (b - a) * x, p = (t, a, b) => cl((t - a) / (b - a));
const io = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
const QUIETO = matchMedia('(prefers-reduced-motion: reduce)').matches, DPR = Math.min(devicePixelRatio || 1, 2);
const espera = ms => new Promise(r => setTimeout(r, ms));

/* Cabecera y pie: los pinta la web (build.mjs). Aquí solo el fondo. */
const UI = JSON.parse(document.getElementById('ui-textos')?.textContent || '{}');
document.body.insertAdjacentHTML('afterbegin', '<canvas id="campo" aria-hidden="true"></canvas><div id="luz" aria-hidden="true"></div>');

/* Titulares que aparecen palabra a palabra. */
for (const el of $$('.palabras')) {
  let i = 0; const parte = n => { if (n.nodeType === 3) { const f = document.createDocumentFragment(); n.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) f.append(w); else { const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i++); s.textContent = w; f.append(s); } }); n.replaceWith(f); } else [...n.childNodes].forEach(parte); };
  [...el.childNodes].forEach(parte);
}

/* Un reloj para toda la página: cada escena solo se dibuja si se ve. */
const escenas = [];
function escena(el, dibuja) { const s = { dibuja, on: false, t: 0 }; escenas.push(s); new IntersectionObserver(([e]) => { s.on = e.isIntersecting; }, { rootMargin: '120px' }).observe(el); return s; }
let antes = performance.now();
requestAnimationFrame(function tic(ahora) {
  const dt = cl((ahora - antes) / 1000, 0, .05); antes = ahora;
  for (const s of escenas) if (s.on) { if (!QUIETO) s.t += dt; s.dibuja(QUIETO ? 3 : s.t, dt); }
  requestAnimationFrame(tic);
});

/* Fondo: curvas de nivel plateadas que cambian despacio. Cada sección con data-fondo tiene su dibujo. */
{
  const c = $('#campo'), g = c.getContext('2d'), S = 18, NIV = 9;
  const perm = new Uint8Array(512); { const e = Uint8Array.from({ length: 256 }, (_, i) => i); let s = 7; for (let n = 255; n > 0; n--) { s = s * 48271 % 2147483647; const k = s % (n + 1); [e[n], e[k]] = [e[k], e[n]]; } for (let i = 0; i < 512; i++) perm[i] = e[i & 255]; }
  const h = (x, y) => perm[(perm[x & 255] + y) & 255] / 255;
  const ruido = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), p0 = h(i, j), q = h(i + 1, j), r = h(i, j + 1), s = h(i + 1, j + 1), m = p0 + (q - p0) * u; return m + (r + (s - r) * u - m) * v; };
  const fbm = (x, y) => { let n = 0, a = .5, f = 1; for (let i = 0; i < 3; i++) { n += a * ruido(x * f, y * f); a *= .5; f *= 2.03; } return n / .875; };
  const DIB = {
    curvas: (x, y, t) => fbm(1.6 * x + .05 * t, 1.6 * y - .035 * t),
    ondas: (x, y, t, A) => { const d = Math.hypot(x - A * .5, y - .55); return .5 + .5 * Math.sin(d * 13 - t * .7 + 2.2 * fbm(1.4 * x, 1.4 * y + .03 * t)); },
    corriente: (x, y, t) => { const w = fbm(1.2 * x + .04 * t, 1.2 * y); return fbm(2.1 * x + 1.8 * w, 2.1 * y - .06 * t + 1.8 * w); },
    calma: (x, y, t) => .5 + .35 * (fbm(.9 * x + .02 * t, .9 * y) - .5),
  };
  let zonas = $$('[data-fondo]').map(el => ({ el, d: el.dataset.fondo })); if (!zonas.length) zonas = [{ el: document.body, d: 'curvas' }];
  let W, H, cols, rows, vals, tops = [], reloj = 0, ult = 0;
  const mide = () => { W = innerWidth; H = innerHeight; c.width = W * DPR; c.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); cols = Math.ceil(W / S) + 1; rows = Math.ceil(H / S) + 1; vals = new Float32Array((cols + 1) * (rows + 1)); tops = zonas.map(z => z.el.getBoundingClientRect().top + scrollY); ult = 0; };
  mide(); addEventListener('resize', mide); addEventListener('load', mide);
  const caminos = [];
  function dibuja(ahora) {
    requestAnimationFrame(dibuja);
    if (document.hidden || (ult && ahora - ult < 33) || (QUIETO && ult)) return;
    reloj += Math.min(.1, (ahora - (ult || ahora)) / 1000); ult = ahora;
    const t = reloj, A = W / H, mid = scrollY + H * .5; let i = 0; while (i < tops.length - 1 && tops[i + 1] <= mid) i++;
    const za = zonas[i], zb = zonas[Math.min(i + 1, zonas.length - 1)], x0 = cl(1 - ((tops[i + 1] ?? 1e9) - mid) / (.7 * H)), m = x0 * x0 * (3 - 2 * x0);
    const fa = DIB[za.d], fb = DIB[zb.d], desliz = scrollY / H * .12;
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= cols; k++) {
      const X = k * S / H, Y = r * S / H + desliz; let v = fa(X, Y, t, A); if (m > 0 && za.d !== zb.d) v += (fb(X, Y, t, A) - v) * m;
      vals[r * (cols + 1) + k] = v;
    }
    g.fillStyle = '#0a0b0d'; g.fillRect(0, 0, W, H);
    for (let n = 0; n < NIV; n++) {
      const L = .16 + n * .085, P = new Path2D();
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const a = vals[r * (cols + 1) + k], b = vals[r * (cols + 1) + k + 1], d = vals[(r + 1) * (cols + 1) + k], e = vals[(r + 1) * (cols + 1) + k + 1];
        const caso = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (e > L ? 2 : 0) | (d > L ? 1 : 0); if (caso === 0 || caso === 15) continue;
        const x = k * S, y = r * S, T = [x + S * (L - a) / (b - a), y], R = [x + S, y + S * (L - b) / (e - b)], B = [x + S * (L - d) / (e - d), y + S], Lf = [x, y + S * (L - a) / (d - a)];
        const seg = (u, w) => { P.moveTo(u[0], u[1]); P.lineTo(w[0], w[1]); };
        switch (caso) { case 1: case 14: seg(Lf, B); break; case 2: case 13: seg(B, R); break; case 3: case 12: seg(Lf, R); break; case 4: case 11: seg(T, R); break; case 6: case 9: seg(T, B); break; case 7: case 8: seg(Lf, T); break; case 5: seg(Lf, T); seg(B, R); break; case 10: seg(T, R); seg(Lf, B); break; }
      }
      caminos[n] = P;
    }
    g.lineWidth = 1;
    for (let n = 0; n < NIV; n++) { g.strokeStyle = `rgba(227,154,98,${.04 + n * .013})`; g.stroke(caminos[n]); }
  }
  requestAnimationFrame(dibuja);
  addEventListener('scroll', () => { if (QUIETO) ult = 0; }, { passive: true });
}

/* Modo diapositivas: cada giro de la rueda (o flecha, AvPág, espacio) lleva a la siguiente parte entera.
   Las partes más altas que la pantalla (escenas con animación) se recorren en pasos de una pantalla. */
const cabecera = () => ($('.top')?.offsetHeight || 62);
const DIAPOS = !document.body.hasAttribute('data-libre') && matchMedia('(pointer: fine)').matches && innerWidth >= 900 && innerHeight >= 560;
if (DIAPOS) {
  document.documentElement.classList.add('diapos');
  const secciones = () => $$('body > section, main > section');
  let paradas = [], marcas = [];
  const calcula = () => {
    const hc = cabecera(), alto = innerHeight - hc, max = document.documentElement.scrollHeight - innerHeight, out = [0];
    for (const sec of secciones()) {
      const top = sec.getBoundingClientRect().top + scrollY - hc, viaje = sec.offsetHeight - alto;
      out.push(top);
      const fijas = $$('[data-parada]', sec);
      if (fijas.length) { for (const el of fijas) { const r = el.getBoundingClientRect(); out.push(r.top + scrollY + r.height / 2 - hc - alto / 2); } continue; }
      if (viaje > 24) { const n = Math.ceil(viaje / alto - .15); for (let i = 1; i <= n; i++) out.push(top + viaje * i / n); }
    }
    out.push(max);
    paradas = out.map(v => Math.round(cl(v, 0, max))).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 40);
  };
  let animando = false, ultimoIgnorado = 0, fin = 0, pendiente = 0, tIni = 0, tDur = 1;
  const pinta = () => { const secs = secciones(), y = scrollY + innerHeight * .5; let i = 0; secs.forEach((s, k) => { if (s.getBoundingClientRect().top + scrollY <= y) i = k; }); marcas.forEach((b, k) => b.classList.toggle('on', k === i)); };
  const ve = (y, dur) => {
    calcula(); const y0 = scrollY, d = y - y0; if (!d) return;
    if (QUIETO) { scrollTo(0, y); pinta(); return; }
    animando = true; const t0 = performance.now(), D = dur || cl(420 + Math.abs(d) * .15, 480, 700); tIni = t0; tDur = D;
    const paso = ahora => { const x = cl((ahora - t0) / D); scrollTo(0, y0 + d * io(x)); if (x < 1) requestAnimationFrame(paso); else { animando = false; fin = performance.now(); pinta(); if (pendiente) { const p = pendiente; pendiente = 0; mueve(p); } } };
    requestAnimationFrame(paso);
  };
  const mueve = dir => {
    calcula(); const y = scrollY;
    const sig = dir > 0 ? paradas.find(v => v > y + 6) : [...paradas].reverse().find(v => v < y - 6);
    if (sig !== undefined) ve(sig);
  };
  const desplazable = (el, dy) => { for (; el && el !== document.body && el.nodeType === 1; el = el.parentElement) { const cs = getComputedStyle(el); if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) { if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true; } } return false; };
  addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX) || desplazable(e.target, e.deltaY)) return;
    e.preventDefault();
    const ahora = performance.now();
    /* Un gesto = un paso: lo que siga llegando del mismo gesto (inercia del trackpad) se ignora. */
    /* Pero si se sigue girando la rueda (un golpe claro, no la cola de la inercia) en la segunda mitad del paso,
       el siguiente paso sale nada más acabar: así no hay que esperar a soltar la rueda. */
    if (animando) { if (Math.abs(e.deltaY) >= 40 && ahora - tIni > tDur * .45) pendiente = Math.sign(e.deltaY); ultimoIgnorado = ahora; return; }
    if (ahora - ultimoIgnorado < 140 && Math.abs(e.deltaY) < 40) { ultimoIgnorado = ahora; return; }
    if (ahora - fin < 60) { ultimoIgnorado = ahora; return; }
    if (Math.abs(e.deltaY) < 3) return;
    ultimoIgnorado = ahora; mueve(Math.sign(e.deltaY));
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select,[contenteditable]') || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, abajo = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey), arriba = k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey);
    if (k === ' ' && e.target.closest?.('button,a')) return;
    if (abajo || arriba) { e.preventDefault(); if (!animando) mueve(abajo ? 1 : -1); }
    else if (k === 'Home') { e.preventDefault(); ve(0); } else if (k === 'End') { e.preventDefault(); calcula(); ve(paradas.at(-1)); }
  });
  /* Enlaces a una parte de la misma página: con el mismo movimiento. */
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href^="#"]'); if (!a || a.getAttribute('href').length < 2) return; const t = $(a.getAttribute('href')); if (!t) return; e.preventDefault(); ve(Math.round(t.getBoundingClientRect().top + scrollY - cabecera())); });
  /* Puntos a la derecha: dónde estás y saltar a cualquier parte. */
  const nav = document.createElement('nav'); nav.className = 'puntos'; nav.dataset.magnify = ''; nav.setAttribute('aria-label', UI.partes || '');
  document.body.append(nav);
  const montaPuntos = () => {
    const secs = secciones(), esc = t => t.replace(/"/g, '&quot;');
    nav.innerHTML = secs.map((s, i) => { const t = (s.querySelector('h1,h2')?.textContent || (UI.parte || '') + ' ' + (i + 1)).replace(/\s+/g, ' ').trim(); return `<button type="button" aria-label="${esc(t)}" title="${esc(t)}"></button>`; }).join('');
    marcas = $$('button', nav);
    marcas.forEach((b, i) => b.addEventListener('click', () => ve(Math.round(secs[i].getBoundingClientRect().top + scrollY - cabecera()))));
    pinta();
  };
  addEventListener('scroll', () => { if (!animando) pinta(); }, { passive: true });
  /* Si alguien arrastra la barra y la deja a medias, se coloca en la parte más cercana. */
  let quieto; addEventListener('scroll', () => { if (animando) return; clearTimeout(quieto); quieto = setTimeout(() => { if (animando || document.querySelector(':active')) return; calcula(); const y = scrollY, c = paradas.reduce((a, v) => Math.abs(v - y) < Math.abs(a - y) ? v : a, 0); if (Math.abs(c - y) > 4) ve(c, 500); }, 300); }, { passive: true });
  /* Cada parte cabe en una pantalla: si su contenido es algo más alto, se encoge un poco (no las escenas largas). */
  const ajusta = () => {
    const hc = cabecera(), secs = secciones();
    for (const sec of secs) {
      if (sec.matches('.hero, .flota-proy')) continue;
      const w = sec.querySelector(':scope > .wrap, :scope > .fijo'); if (!w) continue;
      w.style.zoom = ''; const cs = getComputedStyle(sec), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const alto = innerHeight - hc - pad - (sec === secs.at(-1) ? $('footer').offsetHeight : 0), h = w.scrollHeight;
      if (h > alto) w.style.zoom = Math.max(.62, alto / h).toFixed(3);
    }
    /* La última parte y el pie se ven juntos. */
    const ult = secs.at(-1); if (ult) ult.style.minHeight = `calc(100vh - ${hc}px - ${$('footer').offsetHeight}px)`;
    calcula();
  };
  addEventListener('resize', ajusta); addEventListener('load', () => { ajusta(); montaPuntos(); });
  ajusta(); montaPuntos();
}

window.kywai = { $, $$, cl, mix, p, io, QUIETO, DPR, espera, escena, cabecera };
})();

/* Plegables (idioma, menú y cualquier <details>): solo siguen abiertos mientras el último clic fue dentro de ellos.
   Un clic o toque fuera, o Escape, los cierra. Al abrir uno se cierran los demás. */
if (!window.kywaiPlegables) {
  window.kywaiPlegables = true;
  const cierra = (salvo) => document.querySelectorAll('details[open]').forEach(d => { if (!salvo || !d.contains(salvo)) d.removeAttribute('open'); });
  document.addEventListener('pointerdown', e => cierra(e.target), true);
  document.addEventListener('focusin', e => { if (!e.target.closest('details')) cierra(e.target); });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const d = document.activeElement && document.activeElement.closest('details[open]'); cierra(null); if (d) d.querySelector('summary')?.focus(); });
  document.addEventListener('toggle', e => { const d = e.target; if (d.open) document.querySelectorAll('details[open]').forEach(o => { if (o !== d && !o.contains(d) && !d.contains(o)) o.removeAttribute('open'); }); }, true);
}

/* Movimiento premium (20 dic 2026, el mismo reel que en la app: fundido cruzado, título que viaja, ampliación tipo dock
   y desenfoque del entorno; este último es solo CSS, [data-focus-blur] en estilo.css).
   - kywaiMov.fundir(caja, cambia): lo de antes se desvanece encima mientras lo nuevo aparece (a mitad, se ven los dos).
   - kywaiMov.viaja(desde, el): `el` sale del rectángulo `desde` (lo que pulsaste) y llega a su sitio.
   - [data-magnify]: el botón bajo el ratón crece y sus vecinos lo acompañan menos (campana por cercanía). */
if (!window.kywaiMov) {
  const QUIETO = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fundir = (caja, cambia) => {
    if (QUIETO || !caja.animate) { cambia(); return; }
    const cs = getComputedStyle(caja), fantasma = document.createElement('div');
    fantasma.setAttribute('aria-hidden', 'true'); fantasma.inert = true;
    for (const n of caja.childNodes) fantasma.append(n.cloneNode(true));
    fantasma.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    if (cs.position === 'static') caja.style.position = 'relative';
    Object.assign(fantasma.style, { position: 'absolute', left: cs.paddingLeft, top: cs.paddingTop, right: cs.paddingRight, pointerEvents: 'none', margin: 0 });
    cambia();
    caja.append(fantasma);
    for (const n of caja.children) if (n !== fantasma) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,0,0,1)', fill: 'backwards' });
    fantasma.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.then(() => fantasma.remove(), () => fantasma.remove());
  };
  const viaja = (desde, el) => {
    if (QUIETO || !desde || !el || !el.animate) return;
    const a = el.getBoundingClientRect(); if (!a.width || !a.height) return;
    const s = Math.min(1, Math.max(.35, desde.height / a.height));
    el.animate([{ transformOrigin: '0 0', transform: `translate(${desde.left - a.left}px, ${desde.top - a.top}px) scale(${s})`, opacity: .4 }, { transformOrigin: '0 0', transform: 'none', opacity: 1 }],
      { duration: 460, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  window.kywaiMov = { fundir, viaja };
  if (!QUIETO && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let host = null, items = [], marco = 0, punto = 0;
    const suelta = () => { items.forEach(({ b }) => b.style.setProperty('--mag', '1')); host = null; items = []; };
    const pinta = () => { marco = 0; for (const it of items) { const d = punto - it.c, sg = Math.max(8, it.t * 1.1); it.b.style.setProperty('--mag', (1 + .7 * Math.exp(-d * d / (2 * sg * sg))).toFixed(3)); } };
    document.addEventListener('pointermove', e => {
      const h = e.target.closest?.('[data-magnify]');
      if (h !== host) { suelta(); if (!h) return; host = h; const r = h.getBoundingClientRect(), v = r.height > r.width;
        items = [...h.querySelectorAll('button, a[href]')].map(b => { const q = b.getBoundingClientRect(); return { b, v, c: v ? q.top + q.height / 2 : q.left + q.width / 2, t: v ? q.height : q.width }; }); }
      punto = items[0]?.v ? e.clientY : e.clientX; if (!marco) marco = requestAnimationFrame(pinta);
    }, { passive: true });
    document.addEventListener('pointerleave', suelta);
    addEventListener('scroll', () => host && suelta(), { passive: true });
  }
}
