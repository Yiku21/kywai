// Respuestas interactivas (OpenUI): lo que se le explica a quien coordina y a los agentes para que, cuando ayude,
// respondan en el chat con tarjetas, cifras, tablas, gráficos y botones en vez de solo texto. El chat dibuja el bloque
// ```openui con las piezas de src/renderer/src/ui/common/openui/kywaiLibrary.tsx. Si añades o cambias una pieza allí,
// cámbiala aquí: kywaiLibrary.test.tsx comprueba que las dos listas coinciden y que el ejemplo se dibuja.

/** Las piezas y sus argumentos, en el orden en que se escriben. */
export const OPENUI_PIECES: [name: string, signature: string][] = [
  ['Card', 'Card(children[], title?, subtitle?)'],
  ['Section', 'Section(title, children[])'],
  ['Columns', 'Columns(sections[])'],
  ['Text', 'Text(text, style? normal|muted|strong)'],
  ['Callout', 'Callout(text, tone? info|success|warning|danger, title?)'],
  ['Stats', 'Stats(Stat[])'],
  ['Stat', 'Stat(label, value, hint?, trend? up|down|flat)'],
  ['Table', 'Table(columns[], rows[][])'],
  ['BarChart', 'BarChart(labels[], values[], title?, unit?)'],
  ['Progress', 'Progress(label, value, max?)'],
  ['List', 'List(items[], ordered?)'],
  ['Buttons', 'Buttons(Button[])'],
  ['Button', 'Button(label, action?, variant? primary|secondary|danger)']
]

/** Un ejemplo que se dibuja bien (lo comprueba la prueba). */
export const OPENUI_EXAMPLE = [
  'root = Card([cifras, tabla, botones], "Plan listo", "3 tareas en paralelo")',
  'cifras = Stats([Stat("Tareas", 3), Stat("Tiempo", "≈ 10 min")])',
  'tabla = Table(["Tarea", "Agente"], [["Arreglar el login", "Claude"], ["Escribir las pruebas", "Codex"]])',
  'botones = Buttons([Button("Aprobar", @ToAssistant("Apruebo el plan"), "primary"), Button("Ver los cambios")])'
].join('\n')

/** La regla en corto, para la respuesta al momento: las piezas y cómo se escriben, sin el ejemplo largo. */
export const OPENUI_SHORT = [
  'Si ayuda VER datos (comparar, cifras, barras) o elegir con un clic, añade al texto UN bloque ```openui: una línea por pieza, «nombre = Pieza(arg1, arg2…)», argumentos por posición, textos entre comillas dobles, listas entre []; la primera es «root = Card([tabla], "título")» y cada nombre se usa dentro de root.',
  `Piezas: ${OPENUI_PIECES.map(([, sig]) => sig).join(' · ')}. Acción de Button: @ToAssistant("mensaje") u @OpenUrl("https://…").`
].join(' ')

/**
 * La regla para el encargo (va dentro de CHAT_STYLE). Corta a propósito: solo lo justo para escribir bien un bloque.
 */
export const OPENUI_GUIDE = [
  'Respuestas interactivas: cuando ayude VER datos (comparar opciones, cifras, una tabla, un gráfico de barras, un avance) o que el usuario elija con un clic, añade además del texto UN bloque ```openui; nunca para texto normal ni para lo que haya que copiar.',
  'Su lenguaje: una sentencia por línea «nombre = Pieza(arg1, arg2…)»; argumentos por posición (sin «nombre:»), cadenas entre comillas dobles, listas entre []; la primera línea es «root = Card([...], "título")» y cada nombre definido se usa dentro de root.',
  `Piezas: ${OPENUI_PIECES.map(([, sig]) => sig).join(' · ')}.`,
  'Un Button sin acción envía su texto al chat como si lo escribiera el usuario; @ToAssistant("mensaje") envía otro texto; @OpenUrl("https://…") abre una web. Pon botones solo para lo que el usuario puede pedir de verdad en el chat (aprobar, ver los cambios, otra opción…).',
  `Ejemplo:\n\`\`\`openui\n${OPENUI_EXAMPLE}\n\`\`\``
].join(' ')
