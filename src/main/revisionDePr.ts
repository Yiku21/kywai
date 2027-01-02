// Revisar un pull request (30 dic 2026, revisión de un espacio de verdad). Tres cosas salieron mal:
//  - Una revisión dijo «listo para fusionar» sin haber ejecutado las pruebas, y otra posterior encontró fallos.
//  - La segunda revisión la podía hacer quien ya había hecho la primera.
//  - Lo que se vio en otro PR volvía como fallo de esta tarea y acababa mezclado en su rama.
// Aquí va lo que no depende del orquestador: reconocer el PR, la afirmación y las pruebas, y separar lo de otros PR.
import { classifyCheckCommand, ranNoTests, testEvidence } from '@shared/testEvidence'
import type { TraceEntry } from '@shared/types'
import { REVIEW_TASK_RE } from './revisorAparte'

const PR_WORD = /(?<![\p{L}\d])(?:prs?|pull[ -]?requests?)(?![\p{L}\d])/iu
const PR_NUM = /(?<![\p{L}\d])(prs?|pull[ -]?requests?|pull(?=\/))[\s-]*\/?\s*(?:n(?:[º°o]\.?|[úu]m(?:ero|\.)?)\s*)?#?(\d{1,6})(?!\d|\.\d)((?:\s*(?:,|\+|&|(?:y|e|and|et)(?=\s))\s*(?:pr\s*)?#?\d{1,6}(?![\d.]))*)/giu

/** Los números de PR que nombra un texto. «PR 12 y 3 archivos» es solo el 12; «PRs 12, 13 y #14», los tres. */
export function prsDe(text: string): Set<string> {
  const out = new Set<string>()
  for (const m of text.matchAll(PR_NUM)) {
    out.add(m[2])
    const plural = /s$/i.test(m[1])
    for (const n of (m[3] ?? '').matchAll(/(#|pr\s*)?(\d{1,6})/gi)) if (plural || n[1]) out.add(n[2])
  }
  return out
}

/** Los PR de una tarea: los de su título y, si no nombra ninguno, los del encargo. */
export function prsDeTarea(t: { title: string; description?: string }): Set<string> {
  const own = prsDe(t.title)
  return own.size ? own : prsDe(t.description ?? '')
}

export const hablaDePr = (t: { title: string; description?: string }): boolean => PR_WORD.test(t.title) || prsDe(`${t.title}\n${t.description ?? ''}`).size > 0

/** ¿La tarea es revisar un PR (no arreglarlo)? */
export const esRevisionDePr = (t: { title: string; description?: string }): boolean => (REVIEW_TASK_RE.test(t.title) || (REVISA.test(t.title) && !CAMBIA.test(t.title))) && hablaDePr(t)
/** «Segunda revisión del PR 12», «PR 12: revisar», «Analizar el PR 12», aunque no empiece por revisar. */
const REVISA = /(?<!\p{L})(?:(?:re-?)?revis(?:ar|a|i[oó]n(?:es)?|e|ando)|verific\p{L}+|comprob\p{L}+|audit\p{L}+|analiz\p{L}+|an[aá]lisis|examin\p{L}+|evalu(?:ar?|[eé])(?!\p{L})|valorar?(?!\p{L})|mirar(?!\p{L})|segunda opini[oó]n|(?:re-?)?review(?:ing)?|second opinion|verify|check|relecture|审查|समीक्षा)(?!\p{L})/iu
/** «Corregir lo de la revisión del PR 12», «preparar el PR para revisión»: cambian algo, no revisan. */
const CAMBIA = /(?<!\p{L})(?:arregl|corr[ei][gj]|aplic|implement|resolv|resuelv|respond|contest|atend|atiend|prepar|a[ñn]ad|cambi|actualiz|sub[ei]|abr|cre(?:a|ar)(?!\p{L})|mejor|escrib|fix|address|apply|resolve|update|add(?!\p{L})|create|open(?!\p{L}))/iu

// ---------- «Listo para fusionar» ----------

/** Cada forma de decirlo y lo que queda en su sitio cuando no hay pruebas. */
const LISTO: [RegExp, string][] = [
  [/(?<!\p{L})(?:list[oa]s?|apt[oa]s?|preparad[oa]s?|aprobad[oa]s?) para (?:(?:ser )?(?:fusiona|mergea|integra)\p{L}*|(?:hacer )?(?:el |su )?merge|(?:(?:la|su) )?fusi[oó]n(?!\p{L})|que l[oa]s? (?:fusion|merge)\p{L}+)/giu, 'revisado sin ejecutar las pruebas'],
  [/(?<!\p{L})(?:recomiendo|aconsejo|sugiero|propongo) (?:fusionar|mergear|integrar)(?:l[oa]s?)?(?!\p{L})/giu, 'falta ejecutar las pruebas antes de recomendar nada'],
  [/(?<!\p{L})(?:se puede|ya puedes|puedes) (?:ya )?(?:fusionar(?:l[oa]s?)?|mergear(?:l[oa]s?)?|hacer (?:el )?merge)(?!\p{L})/giu, 'falta ejecutar las pruebas antes de fusionar'],
  [/(?<!\p{L})(?:mi )?(?:recomendaci[oó]n|veredicto|conclusi[oó]n)(\**:\**) \**(?:(?:aprobar|aprobado) y (?:fusionar|mergear)|fusionar|mergear|aprobar|aprobado|listo(?! para))(?!\p{L})/giu, 'Falta ejecutar las pruebas'],
  [/(?<!\p{L})(?:mi |la )?recomendaci[oó]n es (?:fusionar|mergear)(?:l[oa]s?)?(?!\p{L})/giu, 'falta ejecutar las pruebas antes de recomendar nada'],
  [/(?<!\p{L})adelante con (?:el merge|la fusi[oó]n)(?!\p{L})/giu, 'falta ejecutar las pruebas antes de fusionar'],
  [/(?<!\p{L})se recomienda (?:fusionar|mergear)(?:l[oa]s?)?(?!\p{L})/giu, 'falta ejecutar las pruebas antes de recomendar nada'],
  [/(?<!\p{L})ok(?:ay)? para (?:fusionar|mergear|(?:el )?merge)(?!\p{L})/giu, 'revisado sin ejecutar las pruebas'],
  [/(?<!\p{L})(?:mergeable|fusionable)(\**:\**) \**(?:s[ií]|yes)(?!\p{L})/giu, 'Falta ejecutar las pruebas'],
  [/(?<!\p{L})apruebo (?:el |este )(?:pr|pull request)(?!\p{L})/giu, 'he revisado el PR sin ejecutar las pruebas'],
  [/(?<!\p{L})(?:you|we|it|this|the pr) can (?:now |safely )?(?:be )?merged?(?: it| this)?(?!\p{L})/giu, 'the tests still have to run'],
  [/(?<!\p{L})lgtm(?!\p{L})(?:[,:.! ]+(?:please )?(?:merge|ship)(?: it)?(?!\p{L}))?/giu, 'reviewed without running the tests'],
  [/(?<!\p{L})(?:fusi[oó]nal[oa]s?|puedes hacer(?:le)? (?:el )?merge|merge it|i recommend merging(?: it)?)(?!\p{L})/giu, 'antes hay que ejecutar las pruebas'],
  [/(?<!\p{L})(?:pr|pull request)(?: ?#?\d+)? aprobado(?!\p{L})/giu, 'PR revisado sin ejecutar las pruebas'],
  [/(?<!\p{L})(?:l[oa]s? )?(?:ya )?(?:se )?pued(?:e|en|es) (?:ya )?(?:(?:fusionar|mergear)(?:se|l[oa]s?)?|integrar(?:se|l[oa]s?))(?!\p{L})(?! (?:con|en (?!main|master)))/giu, 'aún no se puede dar por listo (faltan las pruebas)'],
  [/(?<!\p{L})(?:ready|safe|good|ok|clear(?:ed)?|approved) (?:to|for) (?:be )?merg(?:e|ed|ing)(?!\p{L})/giu, 'reviewed without running the tests'],
  [/(?<!\p{L})(?:pronto|aprovado) para (?:mesclar|fazer merge|merge|o merge)(?!\p{L})/giu, 'revisto sem executar os testes'],
  [/(?<!\p{L})pr[êe]te?s? (?:à|a|pour) (?:[êe]tre fusionn\p{L}*|fusionner|la fusion|merger)(?!\p{L})/giu, 'relu sans exécuter les tests'],
  [/(?<!不)可以?(?:直接)?合并/gu, '已审查但未运行测试']
]
const CORTE = /[.;:,\n!?()¿¡。，；：]|(?<!\p{L})(?:y|pero|and|but|so|así que|por lo que|mais|mas)(?!\p{L})/giu
const NIEGA = /(?<!\p{L})(?:no|not|nunca|jamás|tampoco|sin|ni|cuando|hasta|si|sí solo si|para que|antes|falta|isn't|isn’t|cannot|can't|if|until|once|never|without|unless|não|se (?:os|as|o|a|tudo|passar\p{L}*)|ne|pas|quand|avant|todavía|aún)(?!\p{L})/iu
const DESPUES = /^\s*[»"*_)]*\s*,?\s*(?:cuando|en cuanto|una vez|después de|tras|si|solo si|hasta|when|once|after|if|until|unless|as soon as|quando|quand)(?!\p{L})/iu

/** «Cuando quieras» no es una condición. */
const CORTES = /^\s*[»"*_)]*\s*,?\s*(?:cuando (?:quieras|gustes|puedas|te venga|lo veas)|si (?:quieres|te parece)|when(?:ever)? you|if you (?:want|like|wish))/iu
/** «Sin problemas», «without issues»: no niegan nada, al revés. */
const SIN_PEGAS = /(?<!\p{L})(?:sin|without|with no|no) (?:\p{L}+ )?(?:problemas?|fallos?|errores|pegas|incidencias|dudas?|m[aá]s|issues?|problems?|errors?|doubts?)(?!\p{L})/giu

/** ¿Esta aparición lo afirma? No si va negada, condicionada o dentro de una pregunta. */
function afirma(text: string, at: number, len: number): boolean {
  const antes = text.slice(Math.max(0, at - 160), at)
  let corte = 0
  let signo = ''
  for (const m of antes.matchAll(CORTE)) {
    corte = m.index + m[0].length
    signo = m[0]
  }
  if (signo === '¿' || NIEGA.test(antes.slice(corte).replace(SIN_PEGAS, ' '))) return false
  const despues = text.slice(at + len, at + len + 200)
  // «Listo para fusionar: no».
  if (/^[\s»"*_)]*[:=][\s*_]*(?:no|not|todav[ií]a|a[uú]n|falta|pendiente)(?!\p{L})/iu.test(despues)) return false
  return (!DESPUES.test(despues) || CORTES.test(despues)) && /[.!?\n]/.exec(despues)?.[0] !== '?'
}

/** ¿El texto da el PR por listo para fusionar? */
export function diceListo(text: string): boolean {
  return LISTO.some(([re]) => [...text.matchAll(re)].some((m) => afirma(text, m.index, m[0].length)))
}

/** El mismo texto sin dar el PR por listo. Solo cambia lo que lo afirma. */
export function sinListo(text: string): string {
  return LISTO.reduce((acc, [re, en]) => acc.replace(re, (m: string, ...rest: unknown[]) => (afirma(acc, rest.find((x) => typeof x === 'number') as number, m.length) ? en : m)), text)
}

/** Comprobaciones que no son pruebas: compilar, dar formato o mirar el estilo no dice que funcione. */
const REAL_TEST = /(?:^|[\s:/\\])(?:t|tst|tests?|vitest|jest|mocha|ava|playwright|cypress|pytest|unittest|phpunit|rspec|nextest|verify|ci)(?=$|[\s:.])|--test(?=\s|$)|test\w*UnitTest/i
/** Instalar, compilar o mirar el estilo de la carpeta de pruebas tampoco es ejecutarlas. */
const NO_ES_TEST = /^(?:(?:[A-Z_][A-Z0-9_]*=\S*|npx|bunx|uvx|(?:pnpm|yarn) (?:exec|dlx)|(?:uv|poetry|pipenv) run|python[\d.]* -m|py -m|--yes|-y)\s+)*(?:(?:npm|pnpm|yarn|bun) (?:ci|i|install|add)|\S*(?:tsc|eslint|biome|prettier|ruff|mypy|pyright|shellcheck)|cargo (?:check|clippy)|deno check|go vet)(?=\s|$)/i
/** Otras formas de pasar las pruebas que testEvidence.ts no conoce. */
const OTRA_PRUEBA = /^(?:flutter test|(?:php )?artisan test|composer (?:run )?test|bundle exec (?:rspec|rake (?:test|spec))|(?:npm|pnpm|yarn)(?: (?:-r|--recursive|(?:-C|--prefix|--filter|-F) \S+))+ (?:run )?test|xcodebuild (?:\S+ )*test|(?:mix|rails|bin\/rails|sbt|zig build) test)(?=\s|$)/i
/** Un comando de pasos unidos con «&&»: si acabó bien, todos fueron bien. */
const pasos = (command: string): string[] => {
  const c = command.replace(/\d?>&\d/g, ' ').replace(/\s\d?>>?\s*\S+/g, ' ')
  return /\|\||(?<!\|)\|(?!\|)|;|(?<!&)&(?!&)|`|\$\(/.test(c) ? [] : c.split('&&').map((s) => s.trim())
}
/** «npm test | tail» esconde si falló, pero su salida lo dice. */
const RESUMEN_BIEN = /(?<![\d.])[1-9]\d* (?:passed|passing|pasaron|tests? ok)(?!\p{L})|^# pass [1-9]|test result: ok/imu
const RESUMEN_MAL = /(?<![\d.])[1-9]\d* (?:failed|failing|errors?)(?!\p{L})|^# fail [1-9]|(?<!\p{L})(?:FAIL(?:ED)?|npm ERR!|npm error)(?!\p{L})/mu
const COLA = /\s*\|\s*(?:tail|head|tee|cat|select-object|out-string|out-host)\b[^|;&]*$/i
/** Lo que decide cómo acabó el comando: tras el último «;» y, con una tubería, solo si la salida dice que pasaron. */
const decisivo = (command: string, salida: string): string => {
  const ultimo = command.split(/;|\r?\n/).map((x) => x.trim()).filter(Boolean).pop() ?? ''
  return COLA.test(ultimo) && RESUMEN_BIEN.test(salida) && !RESUMEN_MAL.test(salida) ? ultimo.replace(COLA, '') : ultimo
}
const pruebaSuelta = (command: string): boolean => pasos(command).some((s) => OTRA_PRUEBA.test(s) || (classifyCheckCommand(s).check && esPrueba(s)))
const esPrueba = (command: string): boolean => command.split('&&').some((s) => !NO_ES_TEST.test(s.trim()) && !/^cd\s/.test(s.trim()) && REAL_TEST.test(s))
/** Un informe escrito después de probar no cambia el código probado. */
const DOC_EDIT = /\.(?:md|markdown|txt|pdf|docx)(?![\w.])/i
/** Las pruebas que GitHub ejecutó en el PR («gh pr checks» termina bien solo si pasó todo). */
const CI_CMD = /(?:^|&&\s*)gh\s+pr\s+checks\b([^|;]*)$/i
const CI_TEST_OK = /^.*\b(?:tests?|pruebas|unit|e2e|vitest|jest|pytest|ci|linux|ubuntu|macos|windows|comprobaciones|verify|probar)\b.*\bpass\b/im

/** ¿Se ejecutaron de verdad las pruebas en esta tarea y pasaron? Lo dice su registro, no el agente. Las de GitHub, solo las de `prs`. */
export function pruebasDeRevision(entries: readonly TraceEntry[], prs: ReadonlySet<string> = new Set()): boolean {
  const code = entries.filter((e) => !((e.tool === 'edit' || e.tool === 'write') && DOC_EDIT.test(e.title)))
  const ev = testEvidence(code)
  if (ev.status === 'failed') return false
  if (ev.status === 'passed' && ev.checks.some((c) => esPrueba(c.command))) return true
  // Las que testEvidence.ts no clasifica («gh pr checkout 12 && npm test»): la última vez de cada una, tras el último cambio.
  const otras = new Map<string, boolean>()
  for (const e of code) {
    if ((e.tool === 'edit' || e.tool === 'write') && e.ok !== false) otras.clear()
    const c = (e.body ?? e.title.replace(/^Ejecutando:\s*/, '')).trim()
    if (e.tool === 'command' && e.ok !== undefined && pruebaSuelta(decisivo(c, e.output ?? '')) && !ranNoTests(e.output ?? '')) otras.set(c, e.ok)
  }
  if (otras.size) return [...otras.values()].every(Boolean)
  const enGithub = code.flatMap((e) => {
    const m = e.tool === 'command' && e.ok === true && CI_TEST_OK.test(e.output ?? '') ? CI_CMD.exec((e.body ?? e.title.replace(/^Ejecutando:\s*/, '')).trim()) : null
    // Sin número es el de la rama en la que está.
    return m ? [/(?:^|\s|\/|#)(\d{1,6})(?=\s|$)/.exec(m[1])?.[1] ?? ''] : []
  })
  if (!prs.size) return enGithub.length > 0
  return [...prs].every((n) => enGithub.includes(n)) || (prs.size === 1 && enGithub.includes(''))
}

/** Lo que recibe quien dijo «listo» sin pruebas. */
export const FALTAN_PRUEBAS_FIX = [
  'Diste el PR por listo para fusionar, pero en tu registro no consta que las pruebas se ejecutaran y pasaran. Sin eso no se puede decir.',
  'Trae la rama del PR a una copia aparte, instala lo que haga falta y ejecuta sus pruebas (el comando tal cual, sin tuberías ni «|| true», que esconden el resultado). Si GitHub ya las ejecutó en ese PR, vale comprobarlo con «gh pr checks NÚMERO».',
  'Si pasan, repite tu informe diciendo qué comando ejecutaste. Si fallan, es un hallazgo. Si de verdad no se pueden ejecutar o el repositorio no tiene, no escribas «listo para fusionar»: di «revisado sin ejecutar las pruebas» y qué falta para poder hacerlo.'
].join('\n')

// ---------- Una tarea, un PR ----------

const OTROS_RE = /^[\s>*_#-]*(?:OTROS PRS?|OTHER PRS?)[\s*_]*:[\s*_]*/imu

/** Regla del encargo de una tarea que trata de un PR. */
export function reglaUnPr(prs: ReadonlySet<string>): string[] {
  if (!prs.size) return []
  const cual = [...prs].map((n) => `#${n}`).join(', ')
  return [
    '',
    '## Una tarea, un PR',
    `Esta tarea es solo del PR ${cual}. No cambies ni subas nada en otro PR ni metas aquí sus arreglos. Si ves un fallo de otro PR, no lo arregles: al final de tu respuesta pon una línea «OTROS PR:» y debajo una línea por fallo, «- PR #número: qué pasa». kywai lo propone como tarea aparte.`
  ]
}

/** Lo que añade el encargo de quien comprueba una tarea que trata de un PR. */
export function reglaRevisarPr(prs: ReadonlySet<string>, revision: boolean, conPruebas: boolean): string[] {
  return [
    ...(revision
      ? [
          '## Es la revisión de un PR y tú eres la segunda',
          'Abre tú el diff del PR (con git o «gh pr diff») y míralo entero: el informe de arriba es la opinión de otro, no la prueba. Es FALLOS si el informe da por bueno algo que está mal, si se dejó un fallo grave o si cuenta uno que no existe.',
          conPruebas
            ? 'En el registro consta que las pruebas del PR se ejecutaron y pasaron.'
            : 'En el registro NO consta que las pruebas del PR se ejecutaran: si el informe lo da por listo para fusionar, el veredicto es FALLOS. Las pruebas de la carpeta del proyecto no cuentan como las del PR.',
          ''
        ]
      : []),
    ...(prs.size
      ? [
          '## Una tarea, un PR',
          `Esta tarea es solo del PR ${[...prs].map((n) => `#${n}`).join(', ')}. Lo que veas mal en otro PR no es un fallo de esta tarea y no cambia el veredicto: ponlo al final, después de una línea «OTROS PR:», con una línea por fallo («- PR #número: qué pasa»). kywai lo propone como tarea aparte.`,
          ''
        ]
      : [])
  ]
}

const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/
/** Empieza por el PR del que habla: «PR #13: …», «**PR 13** — …», «En el PR 13, …». */
const EMPIEZA_PR = /^[\s*_`«[(]*(?:(?:en )?(?:el )?|(?:in )?(?:the )?)(?:prs?|pull[ -]?requests?|https?:\/\/\S+\/pull\/)\s*#?\d{1,6}(?:\S*\))?[\s*_`»\])]*(?:[:,(—–-]|$)/iu
const EMPIEZA_SUELTO = new RegExp(EMPIEZA_PR.source.replace(/\(\?:\[:,\(—–-\]\|\$\)$/, ''), 'iu')
const DE_ESTE = /(?<!\p{L})(?:est[ea] (?:pr|pull request|tarea|rama|cambio|arreglo)|aquí|this (?:pr|pull request|task|branch|change)|here)(?!\p{L})/iu

/**
 * Separa lo que es de este PR de lo que es de otros: los puntos que empiezan nombrando otro PR («- PR #13: …»), en la
 * sección «OTROS PR:» o en cualquier parte de un veredicto. Uno que lo nombra de pasada («choca con el PR 13»), que habla
 * también de este o que no dice de qué PR es, es de este: un fallo nunca se pierde por la duda. En el informe de un
 * agente (`soloSeccion`) solo se mira la sección. Sin PR conocido, nada.
 */
export function separarOtrosPr(text: string, prs: ReadonlySet<string>, soloSeccion = false): { propio: string; otros: string[] } {
  if (!prs.size) return { propio: text, otros: [] }
  const otros: string[] = []
  const ajeno = (s: string, enSeccion = false): boolean => {
    const dicho = s.replace(ITEM, '').trim()
    const n = prsDe(dicho)
    return n.size > 0 && (enSeccion ? EMPIEZA_SUELTO : EMPIEZA_PR).test(dicho) && !DE_ESTE.test(dicho) && ![...n].some((x) => prs.has(x))
  }
  const quitar = (p: string): void => {
    otros.push(p.replace(ITEM, '').trim())
  }
  const m = OTROS_RE.exec(text)
  const queda: string[] = []
  const cuerpo = (t: string): void => {
    for (const p of puntos(t)) if (!soloSeccion && ITEM.test(p) && ajeno(p)) quitar(p)
      else queda.push(p)
  }
  if (!m) cuerpo(text)
  else {
    cuerpo(text.slice(0, m.index).trimEnd())
    const resto = puntos(text.slice(m.index + m[0].length))
    // La sección acaba en la primera línea que no es un punto de la lista (un título, un párrafo).
    let i = 0
    for (; i < resto.length; i++) {
      const p = resto[i]
      if (!p.trim() || /^\W*(?:ninguno|nada|none|n\/a)\W*$/iu.test(p)) continue
      if (ajeno(p, true)) quitar(p)
      else if (ITEM.test(p)) queda.push(p)
      else break
    }
    cuerpo(resto.slice(i).join('\n'))
  }
  return { propio: queda.join('\n').trim(), otros }
}

/** El texto en puntos: cada elemento de una lista con sus líneas de debajo; lo demás, línea a línea. */
function puntos(text: string): string[] {
  const out: string[] = []
  for (const l of text.replace(/\r/g, '').split('\n')) {
    if (out.length && ITEM.test(out[out.length - 1]) && /^\s{2,}\S/.test(l) && !ITEM.test(l)) out[out.length - 1] += `\n${l}`
    else out.push(l)
  }
  return out
}

/** Lo visto en otros PR, junto por PR (sin número: aparte), para proponer una tarea por cada uno. */
export function porPr(otros: readonly string[]): { pr: string; puntos: string[] }[] {
  const by = new Map<string, string[]>()
  for (const o of otros) {
    const pr = [...prsDe(o)][0] ?? ''
    const list = by.get(pr) ?? []
    if (!list.includes(o)) list.push(o)
    by.set(pr, list)
  }
  return [...by].map(([pr, p]) => ({ pr, puntos: p }))
}
