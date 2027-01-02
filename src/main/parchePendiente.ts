// Un parche que espera tu sí (30 dic 2026, revisión de un espacio de verdad). La persona pidió no subir nada sin verlo
// antes; el parche quedó listo sin botón para aprobarlo y otra tarea lo subió junto con lo suyo. Ahora, al terminar una
// tarea así, sale el botón de permiso y, mientras no lo des, las demás tareas no pueden subirlo: lo saben por su encargo
// y git lo para en el gancho pre-push (agents/guardaMain.ts), que es quien guarda los parches.
import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import type { ParcheGuardado } from './agents/guardaMain'

// ---------- Lo que dice la persona ----------

/** Lo que se sube con git. Sin una de estas palabras (ni «lo», «los»…), «subir la foto» o «publicar el post» no son un push. */
const COSA = '(?:cambios?|c[oó]digo(?! (?:de|del|postal|qr)(?!\\p{L}))|parches?|arreglos?|ramas?|commits?|prs?|pull requests?|nada|todo|changes?|code|patch(?:es)?|fix(?:es)?|branch(?:es)?|anything)'
const SITIO = '(?:git ?hub|git|repo\\p{L}*|main|master|remot[oe]|origin|pr|pull request|ramas?|branch)'
const DET = '(?:(?:ning[uú]n|ninguna|el|la|los|las|tus|mis|sus|estos|esos|the|your|my|any|these|those) )?'
const VERBO_CLARO = '(?:(?:(?:hagas|hacer|haz|hag[áa]is|hagan) (?:el |un |ning[uú]n |commit (?:y|ni) )?)?push(?:e[ae]r|ees|es|ar|ing|ed)?(?:l[oa]s?| it| them)?|commit(?:ees|ear|s|ting)?|(?:hacer|hagas|hag[áa]is|hagan|abr(?:as|ir|[áa]is|an)|cre(?:es|ar|[ée]is|en)|open(?:ing)?|creat(?:e|ing)) (?:el |un |ning[uú]n |the |a |any )?(?:pr|pull request))'
/** Fusionar no es subir: «abre un PR y no lo fusiones» pide subirlo. */
const FUSIONAR = '(?:(?:(?:hacer|haz|haga) (?:el |un )?)?merge(?:ar)?(?:l[oa]s?)?|merging|fusion(?:es|ar|e)(?:l[oa]s?)?)'
/** «No hagas push a main» tampoco es no subir nada: habla de una rama. */
const NO_MAIN = '(?!(?: directo| directly)? (?:a|en|to|sobre) (?:la |the )?(?:rama |branch )?(?:main|master)(?!\\p{L}))'
const VERBO_DUDOSO = '(?:s[uú]b(?:as|ir|[áa]is|an|a)|publi(?:ques|car|qu[eé]is|quen|que)|upload(?:ing)?|publish(?:ing)?)'
/** Subir con git: el verbo claro, o uno dudoso con «lo/los», con una cosa de git o hacia un sitio de git. */
/** «No lo mandes a GitHub»: mandar solo es subir si va a un sitio de git. */
const MANDAR = `(?:mand(?:es|ar|[ée]is|en)|env[ií](?:es|ar|[ée]is|en)|send(?:ing)?)(?:l[oa]s?| it| them)?(?: ${DET}${COSA})? (?:a|al|to) (?:el |la |the )?${SITIO}`
/** «Antes de publicarlo en la web» no va de GitHub. */
const NO_REDES = '(?! (?:en|a|al|on|to) (?:el |la |mi |tu |the |my )?(?:web|blog|instagram|facebook|youtube|drive|tienda|p[aá]gina|linkedin|twitter|tiktok|redes|website|site|store|shop)(?!\\p{L}))'
const SUBIR = `(?:(?:${MANDAR}|${VERBO_CLARO}|(?:l[oa]s? )${VERBO_DUDOSO}(?! (?:el|la|los|las|un|una) (?!${COSA}))|${VERBO_DUDOSO}(?:l[oa]s?| it| them)${NO_REDES}|${VERBO_DUDOSO} ${DET}${COSA}(?! (?:en|a|al|on|to) (?:el |la |mi |my )?(?:instagram|facebook|youtube|linkedin|twitter|tiktok|drive|blog|redes)(?!\\p{L}))|${VERBO_DUDOSO} (?:a|al|en|to) (?:el |la |the )?${SITIO}|se s[uú]b(?:a|an))${NO_MAIN})`
/** Pide que se le enseñe o se le pregunte a ella, no que lo haga la app que se está programando. */
const A_MI = '(?:(?:ens[eé][ñn]\\p{L}*|mu[eé]str\\p{L}*|mostr\\p{L}*|preg[uú]nt\\p{L}*|av[ií]s\\p{L}*|cons[uú]lt\\p{L}*|p[ií]d\\p{L}*)(?<=(?:me|melo|mela|melos|melas))|me (?:l[oa]s? )?(?:ense[ñn]\\p{L}+|muestr\\p{L}+|avis\\p{L}+|pregunt\\p{L}+|pid\\p{L}+)|(?:quiero|quisiera|prefiero|d[eé]jame|necesito|me gustar[ií]a)(?: \\p{L}+)? ?(?:ver|revisar|mirar|aprobar|leer)(?:l[oa]s?)?|(?:quiero|necesito) (?:ver|revisar|mirar|aprobar|leer)(?:l[oa]s?)?|(?:d[aá]me|p[aá]same|m[aá]ndame)(?:l[oa]s?)?(?!\\p{L})[^.;\\n]{0,30}(?<!\\p{L})para (?:revisar|ver|mirar|que (?:l[oa]s? )?(?:vea|revise|mire))(?:l[oa]s?)?|d[eé]jamel[oa]s? (?:ver|revisar|mirar)|show me|ask me|tell me|let me (?:see|review|check|look|approve|read)|i(?: want to|[’\']d like to|[’\']ll| need to) (?:see|review|check|look|approve|read))'
const CONSENTIR = '(?:te (?:d[eé]|diga) (?:que |el |la |mi )?(?:ok(?:ay)?|s[ií]|luz verde|adelante)|luz verde|el (?:ok|okay|s[ií])|i give (?:you )?the (?:ok|green light)|permiso|aprobaci[oó]n|visto bueno|autorizaci[oó]n|confirmaci[oó]n|(?:mi|my) (?:ok|okay|s[ií])|(?:yo |te |lo |los |la |las |me )+(?:diga|vea|revise|mire|apruebe|autorice|confirme|avise|preguntes|consultes)|(?:ver|revisar|mirar|probar|aprobar|leer)(?:l[oa]s?)? (?:antes )?yo|(?:yo )?(?:apruebe|autorice|confirme)|(?:preguntar|avisar|consultar|ense[ñn]ar|mostrar)\\p{L}*|que yo|i (?:say|see|saw|approve|review|check|confirm|ok)\\p{L}*|approval|permission|asking|showing|telling)'
const re = (s: string): RegExp => new RegExp(`(?<!\\p{L})${s}(?!\\p{L})`, 'iu')
/** «Que la app no suba nada sin permiso» habla de lo que se programa. */
const NO_LA_APP = '(?<!que (?:la|el|mi|the) (?:app|aplicaci[oó]n|web|p[aá]gina|bot[oó]n|programa|servidor|formulario|sistema|api|bot|m[oó]vil) )'
const NO = '(?:no|nunca|jam[aá]s|tampoco|sin|nadie|prohibid[oa]|proh[ií]bo|evita(?:r|d)?|nada de|don[’\']?t|do not|not|never|nobody|cannot|(?:can|must|should)n?[’\']t)'
const PIDE = [
  // «no subas nada sin mi permiso», «no hagas push hasta que lo vea»
  re(`${NO_LA_APP}${NO}(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})${SUBIR}(?!\\p{L})[^.;\\n]{0,50}(?<!\\p{L})(?:sin|hasta|antes de|until|without|before)(?!\\p{L})[^.;\\n]{0,40}(?<!\\p{L})${CONSENTIR}`),
  // «enséñame los cambios antes de subirlos», «quiero revisarlo antes de que lo subas»
  re(`${A_MI}(?!\\p{L})[^.;\\n]{0,60}(?<!\\p{L})(?:antes de(?: que)?|before)(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})${SUBIR}`),
  // «antes de subirlo, enséñamelo»
  re(`(?:antes de(?: que)?|before)(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})${SUBIR}(?!\\p{L})[^.;\\n]{0,40}(?<!\\p{L})${A_MI}`),
  // «quiero revisar el código antes del push», «enséñame el diff antes del PR»
  re(`${A_MI}(?!\\p{L})[^.;\\n]{0,60}(?<!\\p{L})(?:antes del?|before(?: the)?) (?:push|commit|prs?|pull request|subida)`),
  // «pregúntame antes de subir», sin decir qué
  re(`(?:${A_MI}(?! (?:c[oó]mo|qu[eé]|how|what))|permiso|aprobaci[oó]n)(?!\\p{L})[^.;\\n]{0,40}(?<!\\p{L})(?:antes de|before) (?:subir|pushing|uploading)(?=\\s*(?:[.;,!\\n]|$))`),
  // «primero enséñame los cambios y luego los subes»
  re(`(?:espera|esp[eé]rate|wait)(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})${CONSENTIR}(?!\\p{L})[^.;\\n]{0,30}(?<!\\p{L})(?:antes de|para|before|to)(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})${SUBIR}`),
  re(`(?:${A_MI}|l[oa]s? (?:reviso|veo|miro|apruebo))(?!\\p{L})[^.;\\n]{0,60}(?<!\\p{L})(?:luego|despu[eé]s|then|entonces|y|and)(?!\\p{L})[^.;\\n]{0,20}(?<!\\p{L})(?:${SUBIR}|s[uú]bel[oa]s?|l[oa]s? sub(?:es|imos|as)|sub(?:es|imos)l[oa]s?)`),
  // «solo súbelo cuando yo te diga», «súbelo si te doy el ok»
  re(`(?:${SUBIR}|s[uú]bel[oa]s?|haz (?:el )?push|push it)(?!\\p{L})[^.;\\n]{0,20}(?<!\\p{L})(?:cuando|si|con|when|if|after|with)(?!\\p{L})[^.;\\n]{0,8}(?<!\\p{L})(?:${CONSENTIR}|te (?:l[oa] )?(?:diga|digo|avise)|i tell you)`),
  // «no se sube nada sin mi permiso»
  re(`${NO_LA_APP}(?:no|nunca) se s[uú]b(?:e|en|a|an) (?:nada|ning[uú]n ${COSA})(?!\\p{L})[^.;\\n]{0,30}(?<!\\p{L})(?:sin|hasta|antes de)(?!\\p{L})[^.;\\n]{0,20}(?<!\\p{L})${CONSENTIR}`),
  // «déjalo sin subir»
  re(`d[eé]ja(?:l[oa]s?|me)?(?: (?:todo|los cambios|el arreglo))? (?:sin subir(?!\\p{L})(?! ${SITIO})|en local)`),
  // «pídeme permiso para hacer push», «con mi permiso puedes subirlo»
  re(`(?:p[ií]de(?:me)?|pedir(?:me)?|espera|con|ask(?: me)? for|wait for)(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})(?:permiso|aprobaci[oó]n|visto bueno|permission|approval)(?!\\p{L})[^.;\\n]{0,15}(?<!\\p{L})(?:para|antes de|before|to)(?!\\p{L})[^.;\\n]{0,10}(?<!\\p{L})${SUBIR}`)
]
/** «No lo subas», «no subas nada todavía», sin más: solo si lo dice la persona (en un encargo del equipo es rutina). */
const NO_SUBAS = new RegExp(`(?<!\\p{L})${NO_LA_APP}${NO}(?!\\p{L})[^.;,\\n]{0,8}(?<!\\p{L})${SUBIR}(?: (?:${COSA}|a ${SITIO}|to ${SITIO}))?(?: (?:todav[ií]a|a[uú]n|yet|por ahora|de momento|for now))?\\s*(?:[.;,!\\n]|$)`, 'iu')

/** Pide un PR o una rama: subir sí quiere. */
const QUIERE_PR = re('(?:abre|haz|crea|sube|usa|manda|open|create|make|use|send) (?:lo |a |en |to )*(?:un |una |el |la |a |the )?(?:pr|pull request|rama|branch)')

/** «No me preguntes antes de subirlo», «no hace falta que me lo enseñes»: lo contrario de pedirlo. */
const NO_PREGUNTES = /(?<!\p{L})(?:(?:no|nunca|ni)(?: (?:hace falta|es necesario|necesito|quiero))?(?: que)? (?:me |te )?(?:l[oa]s? )?(?:preguntes|ense[ñn]es|avises|pidas|consultes|muestres|esperes)|no (?:hace falta|es necesario|necesitas|tienes que|hay que) (?:preguntar|ense[ñn]ar|avisar|pedir|consultar|mostrar|esperar)\p{L}*|(?:don[’']?t|do not|no need to|(?:you )?(?:don[’']?t|do not) (?:need|have) to) (?:ask|show|tell|check with|wait for)(?: me)?)(?!\p{L})[^.;,\n]*/giu

/** ¿Pide ver o aprobar los cambios antes de que se suban? `persona`: son sus palabras, no las del encargo. */
export function pideVerAntesDeSubir(text: string, persona = true): boolean {
  const dicho = text.replace(NO_PREGUNTES, ' ')
  return PIDE.some((r) => r.test(dicho)) || (persona && NO_SUBAS.test(dicho) && !QUIERE_PR.test(dicho))
}

/** La pone quien coordina en el encargo cuando lo pidió, diga como lo diga y en cualquier idioma. */
export const MARCA_SIN_SUBIR = 'SIN SUBIR: espera el permiso del usuario'

const CORTESIA = '(?:(?:me gusta|me parece (?:bien|perfecto|genial)|(?:ya )?l[oa]s? he (?:visto|revisado|mirado|probado)|visto|est[aá] (?:bien|perfecto|genial)|todo bien|correcto|aprobado|(?:tienes|te doy) (?:mi |el )?permiso|you have my permission|(?:it )?looks good(?: to me)?|lgtm|approved|bueno|sim|oui|s[ií]|vale|ok(?:ay)?|perfecto|bien|listo|dale|genial|adelante|ya|venga|claro|de acuerdo|yes|yep|good|great|sure|now|please|por favor|ahora)[\\s,.!:]+)*'
const PUEDES = '(?:(?:ya )?(?:puedes|pod[eé]is)(?: ya)? |(?:you )?can (?:now )?)?'
const SUBE = `(?:(?:l[oa]s? )(?:puedes|pod[eé]is) (?:ya )?(?:subir|publicar|fusionar)|s[uú]be(?:l[oa]s?)|subir(?:l[oa]s?)|publ[ií]ca(?:l[oa]s?)|fusi[oó]na(?:l[oa]s?)|(?:sube|subir|publica|fusiona|push|merge) ${DET}(?:dos |two )?${COSA}|(?:haz|hacer) (?:el )?(?:commit y )?(?:push|merge)|commit and push|(?:abre (?:el|un)|open (?:the|a)) (?:pr|pull request)(?=\\s*(?:$|[.,;!\\n]|(?:con|with|ya|now|por favor|please)(?!\\p{L})))|pousse(?:-l[ae]s?)?|envoie-l[ae]s?|(?:pode (?:subir|enviar)|sobe|envia)(?: (?:as mudan[çc]as|isso))?|(?:push|merge) (?:it|them|both|all)|(?:sube|subir|push|merge) (?:l[oa]s dos|ambos|tod[oa]s?(?: l[oa]s \\p{L}+)?|both|all))`
const ORDEN = new RegExp(`^[\\s¡]*${CORTESIA}${PUEDES}${SUBE}(?!\\p{L})`, 'iu')
/** En idiomas sin espacios la orden se reconoce entera. */
const ORDEN_OTROS = /^\s*(?:(?:好的?|可以|行|是的?|请|ठीक है|हाँ|कृपया)[\s，,。]*)*(?:推送(?:吧|到\s*github)?|推上去(?:吧)?|上传(?:吧|到\s*github)?|(?:इसे )?(?:पुश|अपलोड) (?:कर दो|करो|करें))[\s。.!！।]*$/iu
/** «Súbelo un poco», «súbelo a 20 €»: mover o cambiar un valor. */
const MEDIDA = /^\s*(?:un poco|un pel[ií]n|algo|m[aá]s|hasta|a la (?:derecha|izquierda)|arriba|(?:a |al |unos |to |by )?\d|a bit|a little|up|higher|back)(?!\p{L})/iu
/** Lo único que puede ir tras la orden sin cambiar lo que manda. Con cualquier otra cosa se pregunta con el botón. */
const COLA = new RegExp(`^(?:[\\s,.!«»"'’]|(?<!\\p{L})(?:(?:a|al|en|to|on) (?:el |la |the )?${SITIO}(?: ${SITIO})?|(?:con )?(?:esos|estos|los|these|those) (?:mismos )?(?:cambios|changes)|enc[aá]rga(?:selo|lo) (?:al equipo|a \\p{L}+)|(?:por favor|please|gracias|thanks|thank you|ya|ahora(?: mismo)?|now|right now|hoy|tod[oa]s?|all|both|ambos|tal cual|directamente|de una vez|entonces|cuando (?:quieras|puedas)|y|e|and|el|la|los|las|de|del|prs?|parches?|cambios|#?\\d+))(?!\\p{L}))*$`, 'iu')
/** Deja algo fuera: el botón sobra, eso sigue parado. */
const MENOS = /(?<!\p{L})(?:menos|salvo|excepto|except|sin|without|pero no|but not|ni)(?!\p{L})/iu
const OTRO_SITIO = new RegExp(`(?<!\\p{L})(?:a|al|en|to|on|into)\\s+(?!(?:el |la |los |las |mi |the |my )?${SITIO}(?!\\p{L})|ahora|now)\\p{L}`, 'iu')

/** Solo en su frase: en «súbelo a GitHub, encárgaselo al equipo» el sitio es GitHub. */
const aOtroSitio = (resto: string): boolean => OTRO_SITIO.test(resto.split(/[,.;\n]/, 1)[0])

/** «Sí, tienes permiso», sin más. */
const TIENE_PERMISO = /^[\s¡]*(?:(?:s[ií]|vale|ok|yes|sure)[\s,.]+)?(?:ya )?(?:(?:tienes|te doy|os doy)(?: ya)? (?:mi |el )?permiso|permitido|you have (?:my )?permission)(?: para subirl[oa]s?)?[\s.!]*$/iu

/** ¿El mensaje, entero, manda subir lo que hay hecho («súbelo», «vale, sube el parche a GitHub»)? Solo eso da permiso. */
export function mandaSubir(text: string): boolean {
  if (ORDEN_OTROS.test(text) || TIENE_PERMISO.test(text)) return true
  const m = ORDEN.exec(text)
  if (!m || text.length > 300) return false
  const resto = text.slice(m[0].length)
  return COLA.test(resto) && !MEDIDA.test(resto)
}

const DE_LO_HECHO = new RegExp(`(?:l[oa]s?|it|them|${COSA})$`, 'iu')
/**
 * ¿Una de sus frases empieza mandando subir lo hecho («Ha quedado bien el menú. Súbelo y sigue»)? No basta para permitirlo, sí
 * para preguntar. En «arregla el login y súbelo» o «abre un PR» habla de lo nuevo.
 */
export const hablaDeSubir = (text: string): boolean =>
  text.length < 2000 &&
  text.split(/[.;,\n]/).some((f) => {
    const m = ORDEN.exec(f)
    if (!m || !DE_LO_HECHO.test(m[0]) || /[?¿]/.test(f)) return false
    const resto = f.slice(m[0].length)
    return !MENOS.test(resto) && !aOtroSitio(resto) && !MEDIDA.test(resto)
  })

/** Vale para todo lo que siga, no solo para esto. */
const PARA_TODO = /(?<!\p{L})(?:nada|nunca|jam[aá]s|ning[uú]n[oa]?|siempre|cada vez|anything|nothing|never|always|any)(?!\p{L})/iu
const DE_MOMENTO = /(?<!\p{L})(?:todav[ií]a|a[uú]n|por ahora|de momento|hoy|yet|for now|today)(?!\p{L})/iu
const DE_GIT = /s[uú]b|push|git|commit|publi|upload|merge|fusion|(?<!\p{L})prs?(?!\p{L})|pull request|mand|env[ií]|send/iu
/** ¿Deja dicho que no se suba nada sin su permiso, también en lo que venga después? */
export const reglaDeSubir = (text: string): boolean =>
  text.includes(MARCA_SIN_SUBIR) || (DE_GIT.test(text) && text.split(/[.;\n]/).some((f) => PARA_TODO.test(f) && !DE_MOMENTO.test(f) && pideVerAntesDeSubir(f)))
const SIN_PREGUNTAR = '(?:sin (?:preguntar(?:me)?|avisar(?:me)?|pedir(?:me)? permiso|(?:mi )?permiso)|without (?:asking(?: me)?|(?:my )?permission))'
const NIEGA = /(?<!\p{L})(?:no|ni|nunca|jam[aá]s|nadie|nada de|sin|prohib\p{L}*|evit\p{L}*|not|never|nobody|cannot|\p{L}+n[’']t)(?!\p{L})/iu
const CONDICION = /[?¿]|(?<!\p{L})(?:si|cuando|solo|s[oó]lo|salvo|menos|excepto|pero|hasta|if|when|only|unless|until|but|except)(?!\p{L})/iu
const DESDE_YA = `^[\\s¡]*${CORTESIA}(?:(?:a partir de ahora|desde ahora|from now on) )?`
/** Permiso claro para lo que siga: la frase empieza dándolo y no pone condiciones. */
const LIBRE = new RegExp(`${DESDE_YA}(?:(?:ya )?(?:puedes|pod[eé]is) (?:ya )?|you can (?:now )?)?(?:${SUBIR}|sub(?:e|ir)(?= sin ))(?!\\p{L}).{0,40}?(?<!\\p{L})(?:${SIN_PREGUNTAR}|siempre(?! que)|always)(?!\\p{L})`, 'iu')
const SUBE_LIBRE = new RegExp(`${DESDE_YA}${SUBE}(?!\\p{L}).{0,40}?(?<!\\p{L})${SIN_PREGUNTAR}(?!\\p{L})`, 'iu')
const NO_HACE_FALTA = new RegExp(`${DESDE_YA}(?:(?:ya )?no (?:me (?:preguntes|avises|pidas permiso)|(?:hace falta|es necesario|tienes)(?: que)? (?:me )?(?:preguntes|preguntar(?:me)?|avises|avisar(?:me)?|pidas permiso|pedir(?:me)? permiso|esperes|esperar))|(?:you )?(?:don[’']t|do not) (?:need|have) to ask|no need to ask)(?: (?:m[aá]s|me|permission))*,? (?:antes de|para|before|to) (?:que )?(?:${SUBIR}|subir(?=\\s*$))(?!\\p{L})`, 'iu')
/** «Ya puedes subir sin preguntarme», «no me preguntes antes de subir»: lo pedido antes deja de valer. Ante la duda, sigue. */
export function subirSinPreguntar(text: string): boolean {
  if (!DE_GIT.test(text) || pideVerAntesDeSubir(text)) return false
  return text.split(/[.;,!\n]/).some((f) => {
    if (CONDICION.test(f)) return false
    if (NO_HACE_FALTA.test(f)) return true
    const m = LIBRE.exec(f) ?? SUBE_LIBRE.exec(f)
    return !!m && !NIEGA.test(f.replace(new RegExp(SIN_PREGUNTAR, 'giu'), ' '))
  })
}
const ORDEN_SUBIR = new RegExp(`^[\\s¡]*${CORTESIA}(${PUEDES})(${SUBE}|(?:sube|push)(?:l[oa]s?)? (?:esto |todo |it |this )?(?:a|al|to) (?:el |la |the )?${SITIO}|(?:haz|do) (?:el |un |a )?push|(?:abre|haz|crea|open|create|make) (?:el |un |the |a )?(?:pr|pull request)(?!\\s*#?\\d))(?!\\p{L})`, 'iu')
/** Quiere que se le enseñe o se le pregunte algo: no es una orden sin más. */
const PIDE_VER = re(A_MI)
/** Con esto en la orden no puede hablar de otra cosa que de git. */
const SOLO_GIT = /push|commit|pull request|(?<!\p{L})pr(?!\p{L})|git/iu
/** «Está muy abajo, súbelo», «sube todo el menú»: sin nombrar los cambios puede ser moverlo. */
const COSA_GIT = new RegExp(`(?<!\\p{L})(?!(?:nada|todo|anything)(?!\\p{L}))${COSA}(?!\\p{L})`, 'iu')
/** «El precio está bajo, súbelo», «mi cliente sube el código y falla»: la frase va de otra cosa. */
const DE_OTRA_COSA = /^[\s¡]*(?:el|la|los|las|un|una|unos|unas|mi|mis|tu|su|al|cada|the|an?|my|users?)(?!\p{L})/iu
/**
 * ¿Manda subir lo que pide en el mensaje («arréglalo y abre un PR»)? Solo una orden clara, al empezar una frase o tras una
 * coma o una «y», que nombre lo que se sube o dónde: un «súbelo» a secas puede ser moverlo. «Sale mal al subirla», «el error de hacer push» o «solo súbelo cuando te diga» no lo son: ante la duda, el botón.
 */
export const mandaSubirAlgo = (text: string): boolean => {
  if (pideVerAntesDeSubir(text) || PIDE_VER.test(text)) return false
  // Lo que va entre comillas lo nombra, no lo manda.
  const dicho = text.replace(/«[^»\n]*»|"[^"\n]*"|“[^”\n]*”|`[^`\n]*`/g, ' x ')
  return dicho.split(/[.;:\n]+/).some((frase) => {
    if (CONDICION.test(frase)) return false
    const inicios = [0, ...[...frase.matchAll(/[,!]|(?<!\p{L})(?:y|e|and|luego|despu[eé]s|then)(?!\p{L})/giu)].map((m) => m.index + m[0].length)]
    return inicios.some((i) => {
      const m = ORDEN_SUBIR.exec(frase.slice(i))
      if (!m || (!m[1] && /^(?:subir|hacer)(?!\p{L})/iu.test(m[2]))) return false
      const resto = frase.slice(i + m[0].length)
      const orden = m[0] + (new RegExp(`^ (?:a|al|en|to|on) (?:el |la |the )?${SITIO}(?!\\p{L})`, 'iu').exec(resto)?.[0] ?? '')
      if (!SOLO_GIT.test(orden) && (DE_OTRA_COSA.test(frase) || !COSA_GIT.test(orden))) return false
      return !MENOS.test(resto) && !aOtroSitio(resto) && !MEDIDA.test(resto)
    })
  })
}

const AL_FINAL = /(?<!\p{L})(?:y|e|and|luego|despu[eé]s|then)(?: (?:luego|despu[eé]s|ya|then))? (?:s[uú]be(?:l[oa]s?)|publ[ií]ca(?:l[oa]s?)|(?:sube|haz) (?:los cambios|(?:el )?push)|(?:push|merge) (?:it|them))\s*(?:(?:a|al|to) (?:el |la |the )?git ?hub\s*)?(?:[.,;!\n]|$)/iu
/** «Cambia el color a verde y súbelo»: habla de lo nuevo, pero lo quiere en GitHub. */
export const subeAlFinal = (text: string): boolean => AL_FINAL.test(text) && !pideVerAntesDeSubir(text)

const TODOS = /(?<!\p{L})(?:s[uú]bel[oa]s|subirl[oa]s|publ[ií]cal[oa]s|fusi[oó]nal[oa]s|l[oa]s dos|ambos|tod[oa]s?|them|both|all)(?!\p{L})/iu
/** «Sube «Arreglar el menú»»: una orden que solo vale si nombra un parche que espera. */
const NOMBRA = new RegExp(`^[\\s¡]*${CORTESIA}${PUEDES}(?:sube|subir|publica|publicar|fusiona|fusionar|push|merge)(?!\\p{L})`, 'iu')
const plano = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const numeros = (t: string): string[] => [...t.matchAll(/(?<!\p{L})(?:prs?|pull[ -]?requests?|pull\/)\s*#?(\d{1,6})/giu)].map((m) => m[1])

export type Parche = Pick<ParcheGuardado, 'taskId' | 'title' | 'description' | 'estado' | 'chat'>

/**
 * Qué parches suelta un «súbelo»: los que nombra (por su título o su PR), o los de este mismo chat si no hay duda de
 * cuáles son. Si manda subir y no está claro qué, van en `duda`: se pregunta con el botón, nunca se adivina.
 */
export function autorizados<T extends Parche>(text: string, pendientes: T[], chat: string): { si: T[]; duda: T[] } {
  if (!pendientes.length) return { si: [], duda: [] }
  const dicho = plano(text)
  const prs = numeros(text)
  const porTitulo = pendientes.filter((p) => p.title.trim().length >= 6 && dicho.includes(plano(p.title.trim())))
  // Sin las palabras del título, lo que queda tiene que ser solo la orden.
  const resto = porTitulo.reduce((acc, p) => acc.replace(plano(p.title.trim()), ' '), dicho)
  const manda = mandaSubir(text) || (porTitulo.length > 0 && (mandaSubir(resto) || (NOMBRA.test(resto) && COLA.test(resto.replace(new RegExp(NOMBRA.source, 'iu'), '')))))
  const aqui = pendientes.filter((p) => p.chat === chat)
  if (!manda) return { si: [], duda: hablaDeSubir(text) ? aqui : [] }
  const nombrados = pendientes.filter((p) => porTitulo.includes(p) || numeros(`${p.title}\n${p.description}`).some((n) => prs.includes(n)))
  if (nombrados.length) return { si: nombrados, duda: [] }
  if (!prs.length && (aqui.length === 1 || (aqui.length > 1 && TODOS.test(text)))) return { si: aqui, duda: [] }
  return { si: [], duda: pendientes }
}

/** ¿El permiso que pide el agente es para subir cambios? */
export const pideSubir = (need: string): boolean => re(`(?:${SUBIR}|${FUSIONAR}|(?:subida|push|merge|fusi[oó]n)(?!\\p{L})[^.\\n]{0,30}(?<!\\p{L})${SITIO})`).test(need)

// ---------- Lo que se le dice a los agentes ----------

/** Para el encargo de una tarea que no puede subir nada sin permiso. */
export const REGLA_NO_SUBIR = [
  '',
  '## No subas nada todavía',
  'El usuario quiere ver los cambios antes de que se suban. Déjalos hechos y probados, sin push, sin PR y sin fusionar, y di en tu respuesta qué cambia y en qué archivos. Al terminar, kywai le enseña el botón para permitirlo y, si dice que sí, te devuelve la tarea para que los subas.'
]

/** Para el encargo de las demás tareas. */
export function lineasPendientes(pendientes: Parche[]): string[] {
  if (!pendientes.length) return []
  return [
    '',
    '## Cambios que esperan el sí del usuario',
    'Estos cambios están hechos pero nadie los ha autorizado. No los subas, no los fusiones ni los metas en tu rama, aunque los veas en la carpeta. Tu rama sale de la del repositorio y solo lleva lo tuyo:',
    ...pendientes.slice(0, 10).map((p) => `- «${p.title}»${p.estado === 'negado' ? ' (el usuario dijo que no)' : ''}`)
  ]
}

// ---------- Lo que hay en la carpeta ----------

/** Los repositorios donde trabajó la tarea: el de la carpeta, los de los archivos que tocó y los clones de primer nivel. */
export function reposDe(dir: string, touched: Iterable<string>): string[] {
  const root = resolve(dir)
  const out = new Set<string>()
  const es = (d: string): boolean => existsSync(join(d, '.git'))
  // El de la carpeta puede empezar más arriba (`repo/apps/web`), salvo que abarque tu carpeta personal o el disco: como en hiloRama.ts.
  for (let d = root; d !== dirname(d) && d !== resolve(homedir()); d = dirname(d)) {
    if (es(d)) {
      out.add(d)
      break
    }
  }
  for (const rel of touched) {
    for (let d = dirname(resolve(root, rel)); d.length > root.length && d.startsWith(root); d = dirname(d)) {
      if (es(d)) {
        out.add(d)
        break
      }
    }
  }
  try {
    for (const e of readdirSync(root, { withFileTypes: true })) if (e.isDirectory() && e.name !== 'node_modules' && es(join(root, e.name))) out.add(join(root, e.name))
  } catch {
    /* carpeta que ya no está */
  }
  return [...out].slice(0, 12)
}

const git = (cwd: string, args: string[]): Promise<string> =>
  new Promise((ok) => execFile('git', ['-c', 'core.quotePath=false', ...args], { cwd, timeout: 15_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (e, out) => ok(e ? '' : out)))
const SHA = /^[0-9a-f]{40,64}$/
const barras = (f: string): string => f.replace(/\\/g, '/')
const lineas = (o: string): string[] => o.split('\n').map((l) => l.trim()).filter(Boolean)

/** Los que tienen un remoto: en los demás no hay adónde subir. */
export async function conRemoto(repos: string[]): Promise<string[]> {
  const r = await Promise.all(repos.map((d) => git(d, ['remote'])))
  return repos.filter((_, i) => r[i].trim())
}

/** Archivos que kywai deja en la carpeta: no son el parche. */
const DE_KYWAI = /^(?:\.ai-cowork|artifacts|attachments)\//
/** El archivo vacío: es igual en todas partes, no distingue ningún parche. */
const VACIO = new Set(['e69de29bb2d1d6434b8b29ae775ad8c2e48c5391', '473a0f4c3be8a93681a267e3b1e9a7dcda1185436fe141f7749120a303721813'])

/** Como `git`, pero null si no se pudo saber: ante la duda, un parche sigue esperando. */
const gitONada = (cwd: string, args: string[]): Promise<string | null> =>
  new Promise((ok) => execFile('git', ['-c', 'core.quotePath=false', ...args], { cwd, timeout: 30_000, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (e, out) => ok(e ? null : out)))

/**
 * Lo que queda de ese parche por subir, o null si ya está en GitHub, se descartó o su repositorio ya no está. Si otra
 * tarea siguió con uno de sus archivos, el contenido nuevo lleva dentro el parche: también se apunta.
 */
export async function repasaParche(repos: readonly string[], marcas: readonly string[], archivos: readonly string[] = []): Promise<string[] | null> {
  const suyas = new Set(marcas)
  let vivo = false
  for (const repo of repos) {
    if (!existsSync(join(repo, '.git'))) continue
    const raiz = `${barras(resolve(repo))}/`
    const suyos = new Set(archivos.filter((f) => f.startsWith(raiz)).map((f) => f.slice(raiz.length)))
    const [sin, estado] = await Promise.all([
      gitONada(repo, ['rev-list', '--objects', 'HEAD', '--branches', '--not', '--remotes']),
      gitONada(repo, ['status', '--porcelain', '--no-renames', '--untracked-files=all', '-z'])
    ])
    if (sin === null || estado === null) return [...suyas]
    // Guardado con `git stash` puede volver: sigue siendo suyo. Solo por contenido, que ahí hay cosas viejas de otros.
    const guardados = lineas((await gitONada(repo, ['stash', 'list', '--format=%H'])) ?? '')
    if (guardados.length) {
      const dentro = await gitONada(repo, ['rev-list', '--objects', ...guardados.slice(0, 50), '--not', '--remotes'])
      if (dentro === null || dentro.split('\n').some((l) => suyas.has(l.split(' ', 1)[0]))) vivo = true
    }
    for (const l of sin.split('\n')) {
      const [sha, file] = [l.split(' ', 1)[0], l.slice(l.indexOf(' ') + 1)]
      if (!suyas.has(sha) && !(l.includes(' ') && suyos.has(file))) continue
      vivo = true
      if (SHA.test(sha) && !VACIO.has(sha)) suyas.add(sha)
    }
    const sucios = estado.split('\0').filter((l) => l.length > 3).map((l) => l.slice(3))
    // Solo borraba archivos, sin commit: no hay contenido que buscar.
    if ((!marcas.length && sucios.length) || sucios.some((f) => suyos.has(f))) vivo = true
    const hay = sucios.filter((f) => existsSync(join(repo, f)))
    for (let i = 0; i < hay.length; i += 100) {
      const parte = hay.slice(i, i + 100)
      const h = await gitONada(repo, ['hash-object', '--', ...parte])
      if (h === null) return [...suyas]
      lineas(h).forEach((x, j) => {
        if (suyas.has(x)) vivo = true
        else if (suyos.has(parte[j]) && SHA.test(x) && !VACIO.has(x)) suyas.add(x)
      })
    }
  }
  return vivo ? [...suyas] : null
}

/** Lo que hay sin subir: commits y contenidos, dónde y en qué archivos (rutas enteras). */
export type Encontrado = { marcas: string[]; repos: string[]; archivos: string[] }

export interface BuscaParche {
  dir: string
  /** Archivos que tocó la tarea (y las de su cadena), desde `dir`. */
  touched: Iterable<string>
  desde: number
  /** Lo que escribieron sus programas: git pone ahí los commits que hizo, también en otras ramas. */
  salida: string
  /** ¿Ese commit es de otra tarea? (con sus archivos, desde `dir`) */
  ajeno?: (commit: string, files: string[]) => boolean
}

/**
 * Lo que la tarea dejó sin subir: sus commits y el contenido de los archivos cambiados. El contenido también, porque un
 * cambio sin commit, o el mismo parche en un commit nuevo, tampoco debe salir. null: no hay nada que subir.
 */
export async function buscaParche(o: BuscaParche): Promise<Encontrado | null> {
  const touched = [...o.touched].map((f) => f.replace(/\\/g, '/')).filter((f) => !DE_KYWAI.test(f))
  const since = `--since=${new Date(Math.floor(o.desde / 1000) * 1000).toISOString()}`
  const root = resolve(o.dir)
  const conParche = new Set<string>()
  const marcas = new Set<string>()
  const archivos = new Set<string>()
  await Promise.all(
    (await conRemoto(reposDe(root, touched))).map(async (repo) => {
      const desdeDir = (f: string): string => barras(relative(root, resolve(repo, f)))
      const [abierta, todas, estado] = await Promise.all([
        git(repo, ['rev-list', '--max-count=50', since, 'HEAD', '--not', '--remotes']),
        git(repo, ['rev-list', '--max-count=200', since, '--branches', '--not', '--remotes']),
        git(repo, ['status', '--porcelain', '--no-renames', '--untracked-files=all', '-z'])
      ])
      const candidatos = new Set([...lineas(abierta), ...lineas(todas).filter((c) => o.salida.includes(c.slice(0, 7)))].filter((l) => SHA.test(l)))
      for (const c of candidatos) {
        const cambios = lineas(await git(repo, ['diff-tree', '-r', '-m', '--root', '--no-commit-id', '--no-renames', '--no-abbrev', c])).map((l) => /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w+\t(.*)$/.exec(l)).filter((m) => !!m)
        if (o.ajeno?.(c, cambios.map((m) => desdeDir(m[2])))) continue
        conParche.add(repo)
        marcas.add(c)
        for (const m of cambios) {
          archivos.add(barras(resolve(repo, m[2])))
          if (!/^0+$/.test(m[1])) marcas.add(m[1])
        }
      }
      const mios = new Set(touched)
      const sucios = estado.split('\0').filter((l) => l.length > 3).map((l) => ({ borrado: l.slice(0, 2).includes('D'), file: l.slice(3) })).filter((x) => mios.has(desdeDir(x.file)))
      if (sucios.length) conParche.add(repo)
      for (const x of sucios) archivos.add(barras(resolve(repo, x.file)))
      const vivos = sucios.filter((x) => !x.borrado && existsSync(join(repo, x.file))).map((x) => x.file)
      for (let i = 0; i < vivos.length; i += 100) for (const h of lineas(await git(repo, ['hash-object', '--', ...vivos.slice(i, i + 100)]))) if (SHA.test(h)) marcas.add(h)
    })
  )
  return conParche.size ? { marcas: [...marcas].filter((m) => !VACIO.has(m)).slice(0, 5000), repos: [...conParche], archivos: [...archivos].slice(0, 2000) } : null
}
