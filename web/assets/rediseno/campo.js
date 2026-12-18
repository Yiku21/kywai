/* Fondo de curvas de nivel de las páginas nuevas, para las demás páginas de kywai.app (mismo dibujo que comun.js). */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const QUIETO = matchMedia('(prefers-reduced-motion: reduce)').matches, DPR = Math.min(devicePixelRatio || 1, 2);
const claro = () => document.documentElement.dataset.theme === 'light';
document.body.insertAdjacentHTML('afterbegin', '<canvas id="campo" aria-hidden="true"></canvas><div id="luz" aria-hidden="true"></div>');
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
    if (claro()) { ult = 0; return; }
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
})();
