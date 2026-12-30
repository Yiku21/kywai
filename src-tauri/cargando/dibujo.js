// Dibuja la ventana donde estabas al actualizar, en vez del contorno de Inicio. Va en la pantalla de carga y en la
// interfaz mientras React no pinta (src/ventana.rs lo mete en cada página). Lo que recibe lo explica
// src/renderer/src/lib/dondeEstaba.ts. Sin nada que dibujar, se queda el contorno de Inicio.
(function () {
  // La dirección manda: la variable es de cuando se abrió esta ventana, quizá en la actualización anterior.
  var v = (location.hash.match(/^#[a-z]+=(.+)/) || [])[1] || window.__KYWAI_VENTANA__;
  try { if (sessionStorage.getItem('kywai.volvio')) v = ''; } catch (e) { /* sin almacenamiento */ }
  if (!v) return;
  var p = v.split('|'), tam = (p[3] || '').split(',').map(Number);
  var formas = (p[4] || '').split(';').map(function (f) { return f.split(',').map(Number); }).filter(function (f) { return f.length === 5 && f.every(isFinite); });
  if (formas.length < 3 || !(tam[0] > 0 && tam[1] > 0)) return;
  function pintar() {
    var svg = document.querySelector('svg.dibujo');
    if (!svg) return;
    // El reflejo de cobre, solo en las más grandes: en todas marea.
    var grandes = formas.slice().sort(function (a, b) { return b[2] * b[3] - a[2] * a[3]; }).slice(0, 12);
    var logo = svg.firstElementChild ? svg.firstElementChild.outerHTML : '';
    svg.setAttribute('viewBox', '0 0 ' + tam[0] + ' ' + tam[1]);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.innerHTML = logo + formas.map(function (f, n) {
      var i = ' pathLength="1" style="--i:' + (n * 10 / formas.length).toFixed(1) + '"';
      var forma = f[3] ? '<rect x="' + f[0] + '" y="' + f[1] + '" width="' + f[2] + '" height="' + f[3] + '" rx="' + f[4] + '"' : '<line x1="' + f[0] + '" y1="' + f[1] + '" x2="' + (f[0] + f[2]) + '" y2="' + f[1] + '"';
      return forma + i + '/>' + (grandes.indexOf(f) < 0 ? '' : forma + i + ' class="b"/>');
    }).join('');
    document.documentElement.dataset.ventana = '';
  }
  if (document.readyState !== 'loading') pintar();
  else document.addEventListener('readystatechange', pintar, { once: true });
})();
