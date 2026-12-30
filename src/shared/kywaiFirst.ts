// Lo corto de texto, primero al Agente kywai (1.69.0).
// El modelo propio de kywai (Ornith, en un equipo de kywai) escribe unos 70 tokens por segundo y no gasta la cuota de
// Claude, Codex ni de los demás: resumir, clasificar, ordenar, reescribir, traducir o sacar datos de un texto lo hace
// igual de bien y antes. Desde la 1.300.0 («las tareas simples, primero al agente kywai, que no gasta tokens y
// es barato») también contestar o explicar algo corto, correos, mensajes, listas e ideas. Aquí está lo puro: qué tareas de un plan pueden ir a él aunque quien coordina se las diera a
// otro. Es una lista de lo que SÍ (no de lo que no): ante la duda, la tarea se queda con quien eligió el coordinador.
// Lo difícil, lo que deja archivos, lo que continúa una sesión y lo que pide terminal, navegador, imágenes, vídeo o
// programar no se mueve nunca.

export interface KywaiFirstTask {
  title: string
  description: string
  difficulty: string
  deliverable: string
  continues?: boolean
}

/** Trabajo corto de texto, en los idiomas de la interfaz que se escriben con letras latinas. */
const TEXT_WORK =
  /(^|[^a-z])(resum|sintetiz|clasific|categoriz|etiquet|orden[ae]|reescrib|reescrev|redact|parafras|traduc|traduz|tradui|corrig|ortograf|extrae|extraer|extrai|titul|formate|simplific|esquema|borrador|summar|classif|categor|rewrit|rephras|translat|proofread|extract|outline|draft|reecri|classe|explic|explain|expliqu|contest|respond|answer|repond|pregunt|question|correo|email|e-mail|mensaj|message|idea|lluvia de ideas|brainstorm|eslogan|slogan|lista )/

/** Lo que no es para él: necesita ver, ejecutar, navegar o programar. */
const NOT_FOR_IT =
  /(^|[^a-z])(imagen|imagenes|image|captura|screenshot|foto|photo|video|audio|pdf|terminal|consola|comando|command|instal|compil|ejecut|execut|run |navegador|browser|web|internet|url|http|program|codigo|code|depur|debug|test|prueba|git|commit|despleg|deploy|servidor|server|base de datos|database|script|funcion|function|api |proyecto|project|repositorio|repo )/

function plain(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/** ¿Esta tarea puede ir primero al Agente kywai? Fácil, de texto, sin continuar una sesión y de lo que él hace bien. */
export function kywaiFirstTask(t: KywaiFirstTask): boolean {
  if (t.difficulty !== 'easy' || t.deliverable !== 'text' || t.continues) return false
  const text = plain(`${t.title} ${t.description}`)
  return TEXT_WORK.test(text) && !NOT_FOR_IT.test(text)
}

/** Cuánto ocupa, como mucho, el encargo de una respuesta rápida para que quepa en su contexto con sitio para contestar. */
export function fitsKywaiContext(promptChars: number, contextTokens: number): boolean {
  // Unos 3 caracteres por token (el español y el código pesan más que el inglés) y un tercio del contexto libre.
  return promptChars <= Math.floor(contextTokens * 3 * (2 / 3))
}
