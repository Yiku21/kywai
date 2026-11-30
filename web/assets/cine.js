// Portada cinemática: el scroll mueve el hero (--hp) y el logo que se acerca (--lp). El suavizado (inercia) lo pone el CSS
// con @property: aquí solo se escribe la posición exacta. Con «reducir movimiento» no se anima nada.
(function () {
  'use strict';
  var hero = document.querySelector('.hero-centro'), st = document.getElementById('logo-stage');
  if ((!hero && !st) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var nav = document.querySelector('header.top'), raf = 0;
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function calc() {
    raf = 0;
    var h = nav ? Math.round(nav.getBoundingClientRect().height) : 64;
    if (hero) hero.style.setProperty('--hp', clamp((window.scrollY || 0) / (innerHeight * 0.75)).toFixed(4));
    if (st) {
      var r = st.getBoundingClientRect(), span = r.height - (innerHeight - h);
      st.style.setProperty('--logo-top', h + 'px');
      st.style.setProperty('--lp', (span > 0 ? clamp((h - r.top) / span) : 0).toFixed(4));
    }
  }
  function pedir() { if (!raf) raf = requestAnimationFrame(calc); }
  document.documentElement.classList.add('cine');
  if (st) st.classList.add('logo-anim');
  calc();
  // La inercia se activa un fotograma después, para que la primera posición no «viaje» desde cero.
  requestAnimationFrame(function () { requestAnimationFrame(function () { document.documentElement.classList.add('cine-lista'); }); });
  addEventListener('scroll', pedir, { passive: true }); addEventListener('resize', pedir);
})();
