// La página que se ve al volver de un inicio de sesión que la extensión recogió para el OmniRoute de tu espacio.
const I = self.kywaiI18n
const l = I.lang(navigator.language)
document.documentElement.lang = l
document.getElementById('t').textContent = I.t('oauth_done_title', l)
document.getElementById('x').textContent = I.t('oauth_done_text', l)
setTimeout(() => {
  try {
    window.close()
  } catch (e) {}
}, 1500)
