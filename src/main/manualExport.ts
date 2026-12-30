// «/manual»: el manual también en Markdown y, si se puede, como prueba que repite los pasos (18 dic 2026; ideas
// sacadas de Mimik, westpoint-io/mimik, MIT; nada de su código está copiado).
//  · manualMarkdown: los pasos numerados con sus capturas (ya marcadas y con los datos personales difuminados), para
//    pegar en el repositorio, una issue («Pasos para reproducir») o la wiki. Las imágenes van en capturas/ al lado.
//  · manualSpec: una prueba de Playwright (`npx playwright test <archivo>`) que abre la misma página y hace los mismos
//    clics, textos y teclas con los localizadores que se guardaron de cada elemento, y comprueba que acaba en la misma
//    dirección. Los secretos no se guardan: salen de variables de entorno (KYWAI_SECRETO_<paso>). Cualquier agente
//    puede ejecutarla para comprobar que el flujo sigue funcionando (o para reproducir el fallo).
import { tr } from '@shared/i18n'
import type { ShotTarget } from './browser'
import type { ManualSession, ManualShot, ManualStep } from './manual'

const ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'combobox', 'textbox', 'tab', 'menuitem', 'option'])
const KEYS: Record<string, string> = { Enter: 'Enter', Tab: 'Tab', Escape: 'Escape', Backspace: 'Backspace', Delete: 'Delete', Space: 'Space' }
const MASK = '••••'

const lit = (v: string): string => JSON.stringify(v)
/** Una línea de comentario (sin saltos ni nada que la cierre). */
const comment = (v: string): string => v.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)

/** El localizador de Playwright del elemento: data-testid, rol y nombre, id, name, placeholder o el selector CSS. */
export function playwrightLocator(t: ShotTarget | undefined): string | null {
  if (!t) return null
  if (t.testId) return `page.getByTestId(${lit(t.testId)})`
  if (t.role && ROLES.has(t.role) && t.name && t.name.length <= 80) return `page.getByRole(${lit(t.role)}, { name: ${lit(t.name)} }).first()`
  if (t.id && /^[A-Za-z][\w-]*$/.test(t.id)) return `page.locator(${lit(`#${t.id}`)})`
  if (t.inputName) return `page.locator(${lit(`[name="${t.inputName.replace(/["\\]/g, '\\$&')}"]`)}).first()`
  if (t.placeholder) return `page.getByPlaceholder(${lit(t.placeholder)}).first()`
  if (t.css) return `page.locator(${lit(t.css)}).first()`
  return null
}

/** La dirección sin consulta ni ancla, como expresión regular (las consultas suelen cambiar en cada visita). */
function urlPattern(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    const base = `${u.origin}${u.pathname}`.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    return `/^${base}/`
  } catch {
    return null
  }
}

/**
 * La prueba de Playwright que repite el manual, o null si no hay nada que repetir (sin dirección de partida o sin
 * ningún paso que se pueda volver a hacer).
 */
export function manualSpec(s: ManualSession, o: { title: string }): string | null {
  const shots = s.steps.flatMap((st) => st.shots.map((sh) => ({ st, sh })))
  const start = shots.find(({ sh }) => /^https?:/.test(sh.url))?.sh.url
  if (!start) return null
  const lines: string[] = []
  const secrets: string[] = []
  let actions = 0
  /** Dónde está la página ahora mismo en la prueba ('' después de un clic: no se sabe). */
  let current = start
  for (const st of s.steps) {
    const body: string[] = []
    for (const sh of st.shots) {
      if (sh.action === 'abrir' && /^https?:/.test(sh.url)) {
        if (sh.url !== current) body.push(`await page.goto(${lit(sh.url)})`)
        current = sh.url
        continue
      }
      if (sh.action !== 'resultado' && sh.action !== 'pantalla') current = ''
      const loc = playwrightLocator(sh.target)
      if (sh.action === 'clic' && loc) {
        body.push(`await ${loc}.click()`)
        actions++
      } else if (sh.action === 'escribir' && loc) {
        const text = sh.text ?? st.typed ?? ''
        if (text === MASK || st.secret) {
          const name = `KYWAI_SECRETO_${st.n}`
          secrets.push(name)
          body.push(`await ${loc}.fill(process.env.${name} ?? '')`)
        } else body.push(`await ${loc}.fill(${lit(text)})`)
        actions++
      } else if (sh.action === 'tecla' && sh.key && KEYS[sh.key]) {
        body.push(`await page.keyboard.press(${lit(KEYS[sh.key])})`)
        actions++
      }
    }
    for (const k of st.keys ?? []) {
      if (!KEYS[k]) continue
      body.push(`await page.keyboard.press(${lit(KEYS[k])})`)
      actions++
    }
    if (!body.length) continue
    lines.push(`  // ${st.n}. ${comment(st.note || st.ask)}`, ...body.map((b) => `  ${b}`))
  }
  if (!actions) return null
  const last = [...shots].reverse().find(({ sh }) => /^https?:/.test(sh.url))?.sh.url
  const end = last ? urlPattern(last) : null
  return [
    `// ${comment(tr('Prueba hecha por kywai a partir del manual «{title}»: repite los mismos pasos.', { title: o.title }))}`,
    `// ${comment(tr('Ejecútala con: npx playwright test {file} (hace falta @playwright/test).', { file: '<este-archivo>' }))}`,
    ...(secrets.length ? [`// ${comment(tr('Los datos secretos no se guardan: ponlos en estas variables de entorno: {names}.', { names: [...new Set(secrets)].join(', ') }))}`] : []),
    `import { test, expect } from '@playwright/test'`,
    '',
    `test(${lit(o.title)}, async ({ page }) => {`,
    `  await page.goto(${lit(start)})`,
    ...lines,
    ...(end ? [`  await expect(page).toHaveURL(${end})`] : []),
    '})',
    ''
  ].join('\n')
}

/** El manual en Markdown: título, pasos numerados con su explicación y sus capturas (rutas relativas al .md). */
export function manualMarkdown(
  s: ManualSession,
  o: { title: string; headline: (st: ManualStep) => string; caption: (sh: ManualShot) => string; now?: number }
): string {
  const steps = s.steps.filter((st) => st.shots.length || (st.note && !st.failed))
  const md = (t: string): string => t.replace(/([\\`*_[\]<>|])/g, '\\$1').replace(/\s+/g, ' ').trim()
  const date = new Date(o.now ?? Date.now()).toISOString().slice(0, 10)
  const start = steps.flatMap((st) => st.shots).find((sh) => /^https?:/.test(sh.url))?.url
  const blurred = steps.reduce((n, st) => n + st.shots.reduce((m, sh) => m + (sh.blurred ?? 0), 0), 0)
  const out: string[] = [`# ${md(o.title)}`, '']
  out.push(`> ${md(tr('Grabado con kywai el {date} · {n} pasos', { date, n: steps.length }))}${start ? ` · ${start}` : ''}`)
  if (blurred) out.push('>', `> ${md(tr('Los datos personales de las capturas (correos, teléfonos, tarjetas…) están difuminados.'))}`)
  out.push('', `## ${md(tr('Pasos para reproducir'))}`, '')
  steps.forEach((st, i) => {
    const head = md(o.headline(st))
    const note = st.note && md(st.note) !== head ? md(st.note) : ''
    out.push(`${i + 1}. **${head}**${note ? ` — ${note}` : ''}${st.failed ? ` _(${md(tr('no se pudo completar al grabar'))})_` : ''}`)
    for (const sh of st.shots) {
      if (!sh.marked) continue
      out.push(`   ![${md(o.caption(sh))}](${encodeURI(sh.marked)})`)
    }
  })
  const end = [...steps].reverse().flatMap((st) => [...st.shots].reverse()).find((sh) => /^https?:/.test(sh.url))?.url
  if (end) out.push('', `## ${md(tr('Dónde termina'))}`, '', end)
  return `${out.join('\n')}\n`
}
