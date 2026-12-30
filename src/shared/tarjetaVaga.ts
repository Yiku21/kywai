// Una tarjeta del tablero que no dice bastante («arregla el botón», «mejora la web») gasta cuota en adivinar. Aquí se
// reconoce con reglas, sin llamar a ningún agente, y se dice qué falta preguntar (dos cosas como mucho).
// Ante la duda NO se pregunta: una tarjeta larga, con un archivo, un número, algo entre comillas o el síntoma va directa.

/** Qué falta: a qué se refiere, qué falla (y qué debería pasar), qué hay que mejorar o para qué es lo que se crea. */
export type FaltaEnTarjeta = 'referencia' | 'fallo' | 'mejora' | 'creacion'

/** Minúsculas y sin tildes latinas (las marcas del hindi se quedan: son vocales). */
const plano = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(/[’]/g, "'")

/** Señales de algo concreto: rutas, órdenes, código, citas, números, enlaces, preguntas o varias líneas. */
const CONCRETO = /[/\\`"«“”#@?？:：\n]|\d|\p{L}[._]\p{L}|\p{Ll}\p{Lu}/u

const CORTESIA =
  /^(?:(?:por favor|porfa|please|s'il (?:te|vous) plait|puedes|podrias|can you|could you|voce pode|pode|peux-tu|pouvez-vous|请|कृपया)[\s,]*)+/u
const CORTESIA_FINAL = /[\s,]*(?:por favor|porfa|please|s'il (?:te|vous) plait)$/u

/** Sin nombrar la cosa: «arréglalo», «eso», «fix it». */
const SIN_NOMBRE =
  /^(?:(?:arregla|corrige|mejora|cambia|termina|acaba|haz|continua|repara|revisa|optimiza|quita)(?:lo|la|los|las)|(?:arregla|mejora|cambia|termina|haz|revisa|corrige) (?:eso|esto|todo)|eso|esto|lo (?:mismo|de (?:antes|ayer|siempre))|(?:fix|do|improve|change|finish|check|redo) (?:it|this|that|everything)|the same|(?:arrume|corrija|melhore|mude|termine|faca|revise)(?:-o|-a| isso| isto| tudo)|isso|isto|o mesmo|(?:corrige|repare|ameliore|change|termine|fais|verifie)(?:-le|-la|-les| ca| cela| tout)|ca|cela|la meme chose|修一下|修复它|改一下|做一下|改进一下|(?:इसे|यह|वह) (?:ठीक|बेहतर|पूरा) (?:करो|करें|कर दो)|(?:इसे|यह) करो)$/u

const FALLO =
  /^(?:arregla|arreglar|corrige|corregir|repara|reparar|soluciona|solucionar|fix|repair|solve|arrume|arrumar|corrija|corrigir|conserte|consertar|corriger|repare|reparer|resous|resoudre)\b|^(?:修复|修理|修好|解决)|ठीक (?:करो|करें|कर दो|करना)$/u
/** Ya dice qué pasa, o es algo que el agente puede comprobar solo (pruebas, tipos, ortografía…). */
const FALLO_CLARO =
  /\b(?:no|not|nao|ne|pas|sin|without|sem|sans|cuando|when|quando|quand|porque|because|car|que|that|error|errores|errors?|erros?|erreurs?|falla|fallo|fails?|falha|crash\w*|lento|lenta|slow|test|tests|testes|prueba|pruebas|lint|tipos?|types?|typescript|build|compilacion|ci|conflictos?|conflicts?|conflitos?|conflits?|ortografia|spelling|orthographe|typos?|faltas|merge|vulnerabilidad\w*|vulnerabilit\w*)\b|doesn't|isn't|can't|won't|测试|错误|报错|类型|冲突|拼写|不|没|无法|त्रुटि|एरर|टेस्ट|नहीं/u

const MEJORA =
  /^(?:mejora|mejorar|optimiza|optimizar|pule|pulir|improve|enhance|optimize|optimise|polish|melhore|melhorar|otimize|otimizar|ameliore|ameliorer|optimise|optimiser)\b|^(?:改进|改善|优化)|(?:बेहतर (?:करो|करें|बनाओ|बनाएं|कर दो)|सुधारो|सुधारें|में सुधार करो)$/u
/** Ya dice en qué hay que mejorar. */
const MEJORA_CLARA =
  /\b(?:velocidad|rapidez|rendimiento|carga|speed|performance|loading|velocidade|desempenho|vitesse|performances|diseno|design|aspecto|look|colou?r(?:es|s)?|cores|couleurs|contraste|contrast|seo|accesibilidad|accessibility|acessibilidade|accessibilite|seguridad|security|seguranca|securite|textos?|text|copy|imagen(?:es)?|images?|imagens|cobertura|coverage|consultas?|quer(?:y|ies)|requetes?|memoria|memory|ortografia|traduccion(?:es)?|translations?|para|so|pour|que|con|with|com|avec)\b|速度|性能|设计|颜色|安全|无障碍|文案|图片|गति|स्पीड|डिज़ाइन|सुरक्षा|रंग/u

const COSA =
  '(?:web|sitio(?: web)?|pagina(?: web)?|app|apps|aplicacion|programa|herramienta|bot|script|juego|landing|tienda|website|site|web ?page|page|application|program|tool|game|store|aplicativo|aplicacao|ferramenta|jogo|loja|site web|page web|programme|outil|jeu|boutique|appli)'
/** Crear «una app» a secas: la frase acaba en la cosa, sin decir de qué. */
const CREACION = new RegExp(
  `^(?:haz(?:me)?|crea(?:me)?|hacer|crear|construye|monta|make|create|build|faca|crie|criar|fazer|fais|cree|creer|construis)(?: me)? (?:una?|an?|um|uma|une) ${COSA}(?: nueva| nuevo| nova| novo)?$|^(?:做|创建|开发|制作)(?:一个|个)?(?:新的?)?(?:网站|网页|应用|程序|工具|游戏|机器人)$|^(?:एक |नया |नई )*(?:ऐप|वेबसाइट|प्रोग्राम|टूल|गेम|बॉट) (?:बनाओ|बनाएं|बना दो)$`,
  'u'
)

const MAX_PALABRAS = 7
const MAX_LETRAS_CHINO = 12

/** Qué le falta a la tarjeta, o null si dice bastante (o si no se sabe seguro). */
export function faltaEnTarjeta(texto: string): FaltaEnTarjeta | null {
  const crudo = texto.trim().replace(/[\s.!…。！]+$/u, '')
  if (!crudo || CONCRETO.test(crudo)) return null
  const s = plano(crudo).replace(/^¡/, '').replace(CORTESIA, '').replace(CORTESIA_FINAL, '').trim()
  if (!s) return null
  const chino = /\p{Script=Han}/u.test(s)
  if (chino ? s.length > MAX_LETRAS_CHINO : s.split(/\s+/).length > MAX_PALABRAS) return null
  if (SIN_NOMBRE.test(s)) return 'referencia'
  if (CREACION.test(s)) return 'creacion'
  const fallo = FALLO.test(s)
  const mejora = MEJORA.test(s)
  // El verbo solo («arreglar») no dice ni de qué se habla.
  if ((fallo || mejora) && !chino && !/\s/.test(s)) return 'referencia'
  if (fallo) return FALLO_CLARO.test(s) ? null : 'fallo'
  if (mejora) return MEJORA_CLARA.test(s) ? null : 'mejora'
  return null
}
