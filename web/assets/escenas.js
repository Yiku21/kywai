// Escenas de scroll de Cómo funciona, Dispositivos, Temas y Actualizaciones.
// Cada [data-escena] convierte la posición del scroll en un avance --p (0 a 1):
//  · tabs   → elige la pestaña de Cómo funciona que toca (reutiliza los botones de site.js)
//  · slides → Dispositivos y Temas: --d y --ad por diapositiva (distancia con signo y absoluta) y el paso activo
//  · linea  → Actualizaciones: la línea del tiempo se dibuja y cada hito se enciende al llegar
// Sin este script, con «reducir movimiento» o en pantallas bajas no se añade .escena-anim: queda la página de siempre.
(function () {
  'use strict';
  var els = Array.prototype.slice.call(document.querySelectorAll('[data-escena]'));
  if (!els.length || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var nav = document.querySelector('header.top');
  var baja = window.matchMedia ? matchMedia('(min-height: 700px)') : { matches: true };
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function alto() { return nav ? Math.round(nav.getBoundingClientRect().height) : 64; }

  function escena(el) {
    var modo = el.getAttribute('data-escena'), n = parseInt(el.getAttribute('data-pasos') || '0', 10), ultimo = -1, activa = false;
    var slides = Array.prototype.slice.call(el.querySelectorAll('[data-slide]'));
    var pasos = Array.prototype.slice.call(el.querySelectorAll('[data-paso]'));
    var tabs = Array.prototype.slice.call(el.querySelectorAll('[role="tab"]'));
    var hitos = Array.prototype.slice.call(el.querySelectorAll(':scope > li'));
    if (modo === 'linea') n = hitos.length;
    function activar(si) {
      if (si === activa) return; activa = si;
      el.classList.toggle('escena-anim', si);
      if (si) el.style.setProperty('--n', String(n)); else el.style.removeProperty('--n');
    }
    function progreso(h) {
      var r = el.getBoundingClientRect();
      if (modo === 'linea') return clamp((innerHeight * 0.62 - r.top) / Math.max(1, r.height));
      var span = r.height - (innerHeight - h);
      return span > 0 ? clamp((h - r.top) / span) : 0;
    }
    function calc() {
      var h = alto();
      activar(modo === 'linea' ? true : baja.matches);
      if (!activa) return;
      var p = progreso(h);
      el.style.setProperty('--esc-top', h + 'px'); el.style.setProperty('--p', p.toFixed(4));
      var i;
      if (modo === 'tabs') {
        i = Math.min(n - 1, Math.floor(p * n));
        if (i !== ultimo) { ultimo = i; el.setAttribute('data-paso', String(i + 1)); if (tabs[i] && tabs[i].getAttribute('aria-selected') !== 'true') tabs[i].click(); }
      } else if (modo === 'slides') {
        var pos = p * (n - 1);
        slides.forEach(function (s, k) { var d = k - pos; s.style.setProperty('--d', d.toFixed(3)); s.style.setProperty('--ad', Math.min(1, Math.abs(d)).toFixed(3)); });
        i = Math.round(pos);
        if (i !== ultimo) {
          ultimo = i; el.setAttribute('data-paso', String(i + 1));
          pasos.forEach(function (x) { var on = x.getAttribute('data-paso') === String(i); x.classList.toggle('on', on); if (on && x.tagName === 'LI') x.setAttribute('aria-current', 'step'); else x.removeAttribute('aria-current'); });
        }
      } else {
        hitos.forEach(function (li, k) { li.classList.toggle('ya', p > (k + 0.15) / n); });
      }
    }
    return calc;
  }

  var calcs = els.map(escena), raf = 0;
  function todo() { raf = 0; calcs.forEach(function (c) { c(); }); }
  function pedir() { if (!raf) raf = requestAnimationFrame(todo); }
  todo();
  requestAnimationFrame(function () { requestAnimationFrame(function () { els.forEach(function (e) { e.classList.add('escena-lista'); }); }); });
  addEventListener('scroll', pedir, { passive: true }); addEventListener('resize', pedir);

  // Cómo funciona: pulsar una pestaña o «siguiente» lleva el scroll a ese paso (si no, el scroll lo volvería a cambiar).
  els.forEach(function (el) {
    if (el.getAttribute('data-escena') !== 'tabs') return;
    var tabs = Array.prototype.slice.call(el.querySelectorAll('[role="tab"]')), n = tabs.length;
    el.addEventListener('click', function (ev) {
      if (!ev.isTrusted || !el.classList.contains('escena-anim')) return;
      setTimeout(function () {
        var sel = tabs.findIndex(function (t) { return t.getAttribute('aria-selected') === 'true'; });
        var r = el.getBoundingClientRect(), span = r.height - (innerHeight - alto());
        if (sel < 0 || span <= 0 || Math.min(n - 1, Math.floor(clamp((alto() - r.top) / span) * n)) === sel) return;
        scrollTo({ top: scrollY + r.top - alto() + span * (sel + 0.5) / n, behavior: 'smooth' });
      }, 0);
    });
  });
})();
