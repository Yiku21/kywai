(function () {
  // WebView2 también ejecuta los guiones de inicio en los iframes; WebKit solo en el principal.
  if (window.top !== window) return;
  // La capacidad llega del callback nativo tras comprobar el origen del documento principal.
  var clave = null;
  var pendientes = [];
  var navegar = window.location.assign.bind(window.location);
  // Capturamos exec antes del código de la página: no puede cambiar la validación para sacar la capacidad a otra web.
  var admite = RegExp.prototype.exec.bind(/^https:\/\/(?:descargar-actualizacion|instalar-actualizacion|actualizar-app|atajo-hablar|kywai-equipo|este-equipo|volver-al-espacio)\.invalid\/[^#]*$/);
  function pedir(destino) {
    if (typeof destino !== 'string' || !admite(destino)) return;
    if (clave === null) { pendientes.push(destino); return; }
    navegar(destino + '#__kywai_orden=' + clave);
  }
  Object.defineProperty(window, '__KYWAI_ORDEN_NATIVA__', { value: pedir });
  Object.defineProperty(window, '__KYWAI_AUTORIZAR_ORDENES__', { value: function (capacidad) {
    clave = capacidad;
    var cola = pendientes;
    pendientes = [];
    for (var i = 0; i < cola.length; i++) pedir(cola[i]);
  } });
  // Las redirecciones HTTP de espacios antiguos no llevan capacidad: primero cargan Mi cuenta normalmente.
  // Solo su documento principal puede convertir después esa llegada en una orden a la app.
  if (window.location.href === 'https://cuenta.kywai.app/?volver=espacio') {
    // Un cambio solo de # no dispara NavigationStarting en WebView2.
    pedir('https://volver-al-espacio.invalid/');
  }
})();
