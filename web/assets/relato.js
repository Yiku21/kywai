// Portada, «el relato»: convierte la posición del scroll en el avance --p (0 a 1) de la escena y marca el paso activo.
// Sin este script, o con «reducir movimiento», la escena se queda en su estado final y sin sticky (ver .relato en espacio.css).
(function () {
  'use strict';
  var el = document.getElementById('relato');
  if (!el || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var txt = el.querySelector('.rl-msg-txt'), a = txt.querySelector('.rl-a'), b = txt.querySelector('.rl-b');
  var pasos = Array.prototype.slice.call(el.querySelectorAll('.rl-paso')), full = el.getAttribute('data-msg') || a.textContent;
  var nav = document.querySelector('header.top'), raf = 0, ultimoPaso = 0, ultimasLetras = -1;
  var sec = document.getElementById('relato-sec'), cab = document.querySelector('.relato-cab');
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  // Cortes del relato (en --p): 0–.2 pides · .2–.45 kywai reparte · .45–.77 trabajan · .77–1 resultado.
  function paso(p) { return p < 0.2 ? 1 : p < 0.45 ? 2 : p < 0.77 ? 3 : 4; }
  // El mensaje se escribe a mano durante el primer tramo.
  function letras(p) { return Math.round(Math.max(0, Math.min(1, p / 0.2)) * full.length); }
  function calc() {
    raf = 0;
    var h = nav ? Math.round(nav.getBoundingClientRect().height) : 64, r = el.getBoundingClientRect(), span = r.height - (innerHeight - h);
    var p = span > 0 ? Math.max(0, Math.min(1, (h - r.top) / span)) : 0;
    el.style.setProperty('--rl-top', h + 'px');
    el.style.setProperty('--p', p.toFixed(4));
    // Entrada con profundidad: la escena sube y se agranda al acercarse; el título aparece un poco antes.
    el.style.setProperty('--in', clamp(1 - (r.top - h) / (innerHeight * 0.55)).toFixed(4));
    if (sec && cab) sec.style.setProperty('--hd', clamp((innerHeight * 0.92 - cab.getBoundingClientRect().top) / (innerHeight * 0.3)).toFixed(4));
    var n = letras(p);
    if (n !== ultimasLetras) { ultimasLetras = n; a.textContent = full.slice(0, n); b.textContent = full.slice(n); txt.classList.toggle('escribiendo', n < full.length); }
    var s = paso(p);
    if (s !== ultimoPaso) {
      ultimoPaso = s; el.setAttribute('data-paso', String(s));
      pasos.forEach(function (li, i) { li.classList.toggle('on', i === s - 1); if (i === s - 1) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    }
  }
  function pedir() { if (!raf) raf = requestAnimationFrame(calc); }
  el.classList.add('relato-anim'); if (sec) sec.classList.add('rl-cine'); calc();
  requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('rl-lista'); if (sec) sec.classList.add('rl-lista'); }); });
  addEventListener('scroll', pedir, { passive: true }); addEventListener('resize', pedir);
})();
