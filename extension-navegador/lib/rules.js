// Reglas puras de la extensión de kywai para el navegador (sin Chrome ni la página): qué sitios están permitidos, qué
// campos son privados y qué acciones se preguntan siempre. Las usan el segundo plano (importScripts) y la página
// (se inyecta antes de content.js), y las prueba rules.test.ts en kywai. src/shared/remoteBrowser.ts lleva la
// misma lista de palabras sensibles para el motor; la prueba comprueba que dicen lo mismo.
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.kywaiRules = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Pagar, comprar, borrar, enviar o publicar: el motor lo pregunta siempre.
  const SENSITIVE_LABEL =
    /\b(pagar|pago|comprar|compra|pedir|realizar pedido|confirmar (?:pedido|compra|pago)|suscrib\w*|donar|transferi\w*|enviar dinero|borrar|eliminar|suprimir|vaciar|cerrar cuenta|dar de baja|cancelar (?:suscripci[oó]n|cuenta|pedido)|enviar|publicar|postear|tuitear|firmar|aceptar y continuar|pay|purchase|buy|checkout|place order|order now|subscribe|donate|transfer|send money|delete|remove|erase|close account|cancel (?:subscription|account|order)|send|post|publish|submit|sign)\b/i

  function sensitiveLabel(label) {
    return SENSITIVE_LABEL.test(String(label || '').normalize('NFC'))
  }

  /** El sitio (sin «www.») de una dirección http o https; '' si no lo es. */
  function hostOf(url) {
    try {
      const u = new URL(url)
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.replace(/^www\./, '').toLowerCase() : ''
    } catch (e) {
      return ''
    }
  }

  /** Las páginas de la cuenta de kywai: ahí se confirman vinculaciones y pagos, y los agentes no entran nunca. */
  function paginaDeCuenta(host) {
    return host === 'cuenta.kywai.app' || host.endsWith('.cuenta.kywai.app')
  }

  /** ¿Es una dirección que se puede permitir? (http o https, con nombre de sitio; nada de chrome://, file:// ni direcciones locales). */
  function allowableHost(host) {
    if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host) || host.startsWith('.') || host.endsWith('.')) return false
    if (host === 'localhost' || /\.(local|internal|localhost)$/.test(host)) return false
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false
    // Las páginas de la propia cuenta de kywai nunca se ofrecen a los agentes (ahí se confirman las vinculaciones).
    if (paginaDeCuenta(host)) return false
    return host.includes('.')
  }

  /** ¿Vale este sitio con la lista de permitidos? Un sitio permite también sus subdominios, menos la cuenta de kywai. */
  function siteAllowed(host, allowed) {
    if (!host || !Array.isArray(allowed) || paginaDeCuenta(host)) return false
    return allowed.some((h) => typeof h === 'string' && (host === h || host.endsWith('.' + h)))
  }

  /** El patrón de permiso de Chrome para un sitio (con subdominios). */
  function originPattern(host) {
    return '*://*.' + host + '/*'
  }

  /** ¿Es un campo privado (contraseña, código de un solo uso, tarjeta)? Se mira tipo, autocomplete, nombre e id. */
  function privateField(f) {
    const type = String((f && f.type) || '').toLowerCase()
    const ac = String((f && f.autocomplete) || '').toLowerCase()
    const name = String((f && (f.name || '') + ' ' + (f.id || '')) || '').toLowerCase()
    if (type === 'password') return true
    if (/password|cc-|one-time-code|webauthn/.test(ac)) return true
    return /(^|[^a-z])(cvv|cvc|csc|otp|passcode|2fa|totp|card.?number|cardnumber|ccnum|security.?code)([^a-z]|$)/.test(name)
  }

  /** Un color estable por agente (el mismo que en el navegador de kywai: solo el matiz). */
  function agentHue(name) {
    let h = 0
    for (const c of String(name || 'kywai')) h = (h * 31 + c.charCodeAt(0)) % 360
    return h
  }

  return { sensitiveLabel, hostOf, allowableHost, siteAllowed, originPattern, privateField, agentHue }
})
