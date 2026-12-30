// Textos de la extensión de kywai en los 6 idiomas de la app (es, en, pt, fr, zh, hi). Lo que ve un agente va en español.
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.kywaiI18n = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const S = {
  "unlinked_title": {
    "es": "Vincula esta extensión con tu cuenta de kywai",
    "en": "Link this extension to your kywai account",
    "pt": "Vincule esta extensão à sua conta kywai",
    "fr": "Liez cette extension à votre compte kywai",
    "zh": "将此扩展关联到你的 kywai 账户",
    "hi": "इस एक्सटेंशन को अपने kywai खाते से जोड़ें"
  },
  "unlinked_text": {
    "es": "Así tus agentes podrán usar este navegador, solo en los sitios que tú permitas. No hace falta escribir tu contraseña aquí.",
    "en": "Your agents will be able to use this browser, only on the sites you allow. You never type your password here.",
    "pt": "Assim seus agentes poderão usar este navegador, só nos sites que você permitir. Você não digita sua senha aqui.",
    "fr": "Vos agents pourront utiliser ce navigateur, uniquement sur les sites que vous autorisez. Vous ne saisissez jamais votre mot de passe ici.",
    "zh": "这样你的智能体就能使用此浏览器，但只限于你允许的网站。你无需在这里输入密码。",
    "hi": "इससे आपके एजेंट इस ब्राउज़र का इस्तेमाल कर पाएँगे, सिर्फ़ उन साइटों पर जिन्हें आप अनुमति दें। यहाँ पासवर्ड नहीं लिखना पड़ता।"
  },
  "link_btn": {
    "es": "Vincular con mi cuenta",
    "en": "Link to my account",
    "pt": "Vincular à minha conta",
    "fr": "Lier à mon compte",
    "zh": "关联到我的账户",
    "hi": "मेरे खाते से जोड़ें"
  },
  "code_label": {
    "es": "Tu código",
    "en": "Your code",
    "pt": "Seu código",
    "fr": "Votre code",
    "zh": "你的代码",
    "hi": "आपका कोड"
  },
  "code_hint": {
    "es": "Confirma este código en la página de kywai que se abrió.",
    "en": "Confirm this code on the kywai page that just opened.",
    "pt": "Confirme este código na página do kywai que abriu.",
    "fr": "Confirmez ce code sur la page kywai qui vient de s’ouvrir.",
    "zh": "请在刚打开的 kywai 页面中确认此代码。",
    "hi": "खुले हुए kywai पेज पर इस कोड की पुष्टि करें।"
  },
  "open_again": {
    "es": "Abrir la página otra vez",
    "en": "Open the page again",
    "pt": "Abrir a página novamente",
    "fr": "Rouvrir la page",
    "zh": "重新打开页面",
    "hi": "पेज फिर से खोलें"
  },
  "cancel": {
    "es": "Cancelar",
    "en": "Cancel",
    "pt": "Cancelar",
    "fr": "Annuler",
    "zh": "取消",
    "hi": "रद्द करें"
  },
  "pair_failed": {
    "es": "No se pudo vincular. Inténtalo de nuevo.",
    "en": "Linking failed. Please try again.",
    "pt": "Não foi possível vincular. Tente novamente.",
    "fr": "Échec de la liaison. Réessayez.",
    "zh": "关联失败，请重试。",
    "hi": "जोड़ना नहीं हो पाया। फिर कोशिश करें।"
  },
  "pair_expired": {
    "es": "El código caducó o no fuiste tú. Pide otro.",
    "en": "The code expired or was denied. Ask for a new one.",
    "pt": "O código expirou ou foi negado. Peça outro.",
    "fr": "Le code a expiré ou a été refusé. Demandez-en un autre.",
    "zh": "代码已过期或被拒绝，请重新获取。",
    "hi": "कोड की समय-सीमा खत्म हो गई या अस्वीकार हुआ। नया माँगें।"
  },
  "linked": {
    "es": "Vinculada con tu espacio",
    "en": "Linked to your space",
    "pt": "Vinculada ao seu espaço",
    "fr": "Liée à votre espace",
    "zh": "已关联到你的空间",
    "hi": "आपके स्पेस से जुड़ी है"
  },
  "offline": {
    "es": "Sin conexión con tu espacio. Se reintenta solo.",
    "en": "No connection to your space. Retrying on its own.",
    "pt": "Sem conexão com seu espaço. Tentando de novo sozinha.",
    "fr": "Pas de connexion à votre espace. Nouvelle tentative automatique.",
    "zh": "无法连接你的空间，将自动重试。",
    "hi": "आपके स्पेस से कनेक्शन नहीं। अपने-आप फिर कोशिश होगी।"
  },
  "revoked": {
    "es": "Tu espacio ya no acepta esta extensión. Vuelve a vincularla.",
    "en": "Your space no longer accepts this extension. Link it again.",
    "pt": "Seu espaço não aceita mais esta extensão. Vincule de novo.",
    "fr": "Votre espace n’accepte plus cette extension. Liez-la à nouveau.",
    "zh": "你的空间不再接受此扩展，请重新关联。",
    "hi": "आपका स्पेस अब इस एक्सटेंशन को स्वीकार नहीं करता। फिर से जोड़ें।"
  },
  "switch": {
    "es": "Dejar que los agentes usen este navegador",
    "en": "Let agents use this browser",
    "pt": "Deixar os agentes usarem este navegador",
    "fr": "Laisser les agents utiliser ce navigateur",
    "zh": "允许智能体使用此浏览器",
    "hi": "एजेंटों को यह ब्राउज़र इस्तेमाल करने दें"
  },
  "switch_off": {
    "es": "Apagado: ningún agente puede ver ni tocar tus pestañas.",
    "en": "Off: no agent can see or touch your tabs.",
    "pt": "Desligado: nenhum agente pode ver nem tocar suas abas.",
    "fr": "Désactivé : aucun agent ne peut voir ni toucher vos onglets.",
    "zh": "已关闭：没有智能体能看到或操作你的标签页。",
    "hi": "बंद: कोई एजेंट आपके टैब नहीं देख या छू सकता।"
  },
  "switch_on": {
    "es": "Encendido: solo en los sitios permitidos de abajo. Lo que cambia algo te lo pregunta kywai.",
    "en": "On: only on the allowed sites below. kywai asks you before anything that changes something.",
    "pt": "Ligado: só nos sites permitidos abaixo. O kywai pergunta antes de qualquer mudança.",
    "fr": "Activé : uniquement sur les sites autorisés ci-dessous. kywai vous demande avant toute modification.",
    "zh": "已开启：仅限下方允许的网站。任何会改动内容的操作，kywai 都会先问你。",
    "hi": "चालू: सिर्फ़ नीचे अनुमति वाली साइटों पर। कुछ बदलने वाली हर चीज़ से पहले kywai आपसे पूछता है।"
  },
  "this_site": {
    "es": "Este sitio",
    "en": "This site",
    "pt": "Este site",
    "fr": "Ce site",
    "zh": "当前网站",
    "hi": "यह साइट"
  },
  "allow_site": {
    "es": "Permitir este sitio",
    "en": "Allow this site",
    "pt": "Permitir este site",
    "fr": "Autoriser ce site",
    "zh": "允许此网站",
    "hi": "इस साइट को अनुमति दें"
  },
  "site_allowed": {
    "es": "Permitido",
    "en": "Allowed",
    "pt": "Permitido",
    "fr": "Autorisé",
    "zh": "已允许",
    "hi": "अनुमति है"
  },
  "site_unavailable": {
    "es": "Este sitio no se puede permitir.",
    "en": "This site can’t be allowed.",
    "pt": "Este site não pode ser permitido.",
    "fr": "Ce site ne peut pas être autorisé.",
    "zh": "无法允许此网站。",
    "hi": "इस साइट को अनुमति नहीं दी जा सकती।"
  },
  "permission_denied": {
    "es": "Chrome no dio el permiso para ese sitio.",
    "en": "The browser did not grant access to that site.",
    "pt": "O navegador não concedeu acesso a esse site.",
    "fr": "Le navigateur n’a pas accordé l’accès à ce site.",
    "zh": "浏览器未授予对该网站的访问权限。",
    "hi": "ब्राउज़र ने उस साइट की अनुमति नहीं दी।"
  },
  "sites_title": {
    "es": "Sitios permitidos",
    "en": "Allowed sites",
    "pt": "Sites permitidos",
    "fr": "Sites autorisés",
    "zh": "已允许的网站",
    "hi": "अनुमति वाली साइटें"
  },
  "no_sites": {
    "es": "Ninguno todavía.",
    "en": "None yet.",
    "pt": "Nenhum ainda.",
    "fr": "Aucun pour l’instant.",
    "zh": "暂无。",
    "hi": "अभी कोई नहीं।"
  },
  "remove": {
    "es": "Quitar",
    "en": "Remove",
    "pt": "Remover",
    "fr": "Retirer",
    "zh": "移除",
    "hi": "हटाएँ"
  },
  "unlink": {
    "es": "Desvincular esta extensión",
    "en": "Unlink this extension",
    "pt": "Desvincular esta extensão",
    "fr": "Délier cette extension",
    "zh": "取消关联此扩展",
    "hi": "इस एक्सटेंशन को अलग करें"
  },
  "unlink_again": {
    "es": "Pulsa otra vez para desvincular",
    "en": "Press again to unlink",
    "pt": "Pressione de novo para desvincular",
    "fr": "Appuyez à nouveau pour délier",
    "zh": "再按一次以取消关联",
    "hi": "अलग करने के लिए फिर दबाएँ"
  },
  "page_using": {
    "es": "{agent} está usando esta pestaña",
    "en": "{agent} is using this tab",
    "pt": "{agent} está usando esta aba",
    "fr": "{agent} utilise cet onglet",
    "zh": "{agent} 正在使用此标签页",
    "hi": "{agent} इस टैब का इस्तेमाल कर रहा है"
  },
  "page_stop": {
    "es": "Parar",
    "en": "Stop",
    "pt": "Parar",
    "fr": "Arrêter",
    "zh": "停止",
    "hi": "रोकें"
  },
  "page_held": {
    "es": "Tienes el control",
    "en": "You have control",
    "pt": "Você está no controle",
    "fr": "Vous avez la main",
    "zh": "由你控制",
    "hi": "नियंत्रण आपके पास है"
  },
  "page_give": {
    "es": "Devolver el control",
    "en": "Give control back",
    "pt": "Devolver o controle",
    "fr": "Rendre la main",
    "zh": "交还控制权",
    "hi": "नियंत्रण लौटाएँ"
  },
  "page_stopped": {
    "es": "Parado",
    "en": "Stopped",
    "pt": "Parado",
    "fr": "Arrêté",
    "zh": "已停止",
    "hi": "रुका"
  },
  "shots_title": {
    "es": "Capturas de pantalla",
    "en": "Screenshots",
    "pt": "Capturas de tela",
    "fr": "Captures d’écran",
    "zh": "屏幕截图",
    "hi": "स्क्रीनशॉट"
  },
  "shots_text": {
    "es": "Para que los agentes vean la página como tú, Chrome pide acceso a todas las páginas. Aun así, kywai solo captura los sitios permitidos de arriba.",
    "en": "So agents can see the page as you do, Chrome asks for access to all pages. Even so, kywai only captures the allowed sites above.",
    "pt": "Para os agentes verem a página como você, o Chrome pede acesso a todas as páginas. Mesmo assim, o kywai só captura os sites permitidos acima.",
    "fr": "Pour que les agents voient la page comme vous, Chrome demande l’accès à toutes les pages. kywai ne capture quand même que les sites autorisés ci-dessus.",
    "zh": "为了让智能体看到和你一样的页面，Chrome 会请求访问所有页面。即便如此，kywai 也只会截取上方允许的网站。",
    "hi": "एजेंट पेज को आपकी तरह देख सकें, इसके लिए Chrome सभी पेजों की पहुँच माँगता है। फिर भी kywai सिर्फ़ ऊपर की अनुमति वाली साइटों के स्क्रीनशॉट लेता है।"
  },
  "shots_allow": {
    "es": "Permitir capturas",
    "en": "Allow screenshots",
    "pt": "Permitir capturas",
    "fr": "Autoriser les captures",
    "zh": "允许截图",
    "hi": "स्क्रीनशॉट की अनुमति दें"
  },
  "shots_on": {
    "es": "Capturas permitidas",
    "en": "Screenshots allowed",
    "pt": "Capturas permitidas",
    "fr": "Captures autorisées",
    "zh": "已允许截图",
    "hi": "स्क्रीनशॉट की अनुमति है"
  },
  "shots_off": {
    "es": "Quitar permiso de capturas",
    "en": "Remove screenshot access",
    "pt": "Remover permissão de capturas",
    "fr": "Retirer l’accès aux captures",
    "zh": "撤销截图权限",
    "hi": "स्क्रीनशॉट की अनुमति हटाएँ"
  },
  "oauth_done_title": {
    "es": "Cuenta conectada",
    "en": "Account connected",
    "pt": "Conta ligada",
    "fr": "Compte connecté",
    "zh": "账户已连接",
    "hi": "खाता जुड़ गया"
  },
  "oauth_done_text": {
    "es": "Vuelve a la pestaña de OmniRoute: kywai ya terminó de conectarla. Esta pestaña se puede cerrar.",
    "en": "Go back to the OmniRoute tab: kywai has finished connecting it. You can close this tab.",
    "pt": "Volte ao separador do OmniRoute: o kywai já terminou de a ligar. Pode fechar este separador.",
    "fr": "Revenez à l’onglet OmniRoute : kywai a fini de le connecter. Vous pouvez fermer cet onglet.",
    "zh": "回到 OmniRoute 标签页：kywai 已完成连接。可以关闭此标签页。",
    "hi": "OmniRoute टैब पर लौटें: kywai ने इसे जोड़ दिया है। यह टैब बंद कर सकते हैं।"
  }
}
  const LANGS = ['es', 'en', 'pt', 'fr', 'zh', 'hi']
  function lang(code) {
    const l = String(code || 'es').toLowerCase().slice(0, 2)
    return LANGS.includes(l) ? l : 'en'
  }
  function t(key, code, vars) {
    const row = S[key]
    let s = (row && (row[lang(code)] || row.en || row.es)) || key
    for (const k in vars || {}) s = s.split('{' + k + '}').join(String(vars[k]))
    return s
  }
  return { t, lang, LANGS, keys: Object.keys(S) }
})
