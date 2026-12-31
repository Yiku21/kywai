// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILTIN_SKILLS, seedBuiltinSkills } from './builtinSkills'
import { FAST_ANYTHING_VERSION } from './fastAnythingSkill'
import { initSkills, listSkills } from './skills'
import { SPECIALIST_SKILLS } from './specialistSkills'

describe('habilidades de serie', () => {
  it('se copian una vez y, si las borras, no vuelven', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-hab-'))
    expect(seedBuiltinSkills(dir)).toEqual(['principios-ux-animacion', 'apis-y-servicios-gratis', 'navegador-obscura', 'navegador-blood', 'navegador-agent-browser', 'fuentes-de-internet', 'acelerar-con-rust', 'rendimiento-apps', 'traduce-mi-idea', 'gpu-prestada', 'animaciones-que-se-sienten-bien', ...Object.keys(SPECIALIST_SKILLS)])
    const file = join(dir, 'principios-ux-animacion', 'SKILL.md')
    expect(readFileSync(file, 'utf8')).toContain('44×44 px')
    writeFileSync(file, 'cambiada por el usuario')
    expect(seedBuiltinSkills(dir)).toEqual([])
    expect(readFileSync(file, 'utf8')).toBe('cambiada por el usuario')
    rmSync(join(dir, 'principios-ux-animacion'), { recursive: true })
    expect(seedBuiltinSkills(dir)).toEqual([])
    expect(existsSync(file)).toBe(false)
  })

  it('las ve todo el equipo, con su nombre y para qué sirve', () => {
    const ws = mkdtempSync(join(tmpdir(), 'aicw-ws-'))
    initSkills(ws)
    const ux = listSkills().find((s) => s.name === 'principios-ux-animacion')
    expect(ux?.description).toContain('interfaz')
    for (const text of Object.values(BUILTIN_SKILLS)) expect(text.startsWith('---\nname: ')).toBe(true)
  })

  it('la de rendimiento trae las 31 comprobaciones y pide medir antes y después', () => {
    const text = BUILTIN_SKILLS['rendimiento-apps']
    for (let n = 1; n <= 31; n++) expect(text).toContain(`\n${n}. **`)
    expect(text).toContain('mide primero, cambia una cosa')
    expect(text).toContain('lo decide la persona')
  })

  it('la de traducir ideas entrega el prompt sin construir y marca los supuestos', () => {
    const text = BUILTIN_SKILLS['traduce-mi-idea']
    expect(text).toContain('name: traduce-mi-idea')
    expect(text).toContain('sin construirla todavía')
    expect(text).toContain('Supuestos que completé')
    expect(text).toContain('Palabras nuevas')
    expect(text).toContain('La idea es de la persona')
  })

  it('la de GPU prestada apaga la sesión y confirma antes de las tarjetas caras', () => {
    const text = BUILTIN_SKILLS['gpu-prestada']
    expect(text).toContain('name: gpu-prestada')
    expect(text).toContain('Apaga la sesión')
    expect(text).toContain('Confirma antes de las tarjetas caras')
    expect(text).toContain('la tarjeta más pequeña que baste')
    expect(text).not.toMatch(/vídeo|imágenes/)
  })

  it('la de animaciones no bloquea, respeta «reducir movimiento», avisa de que la nota es criterio y no copia transitions.dev', () => {
    const text = BUILTIN_SKILLS['animaciones-que-se-sienten-bien']
    expect(text).toContain('name: animaciones-que-se-sienten-bien')
    expect(text).toContain('Una animación no tapa una espera')
    expect(text).toContain('prefers-reduced-motion: reduce')
    expect(text).toContain('no una medida objetiva')
    for (let n = 1; n <= 10; n++) expect(text.split('## 5.')[1]).toContain(`\n${n}. `)
    // Solo el enlace oficial: ni sus órdenes ni su código (la licencia no deja redistribuir la colección).
    expect(text).toContain('https://transitions.dev')
    expect(text).not.toMatch(/npx (transitions|skills)|--t-|t-[a-z]+-(open|close)/)
    // Cabe entera en el encargo de un agente (10 000 caracteres por habilidad).
    expect(text.length).toBeLessThan(10_000)
  })

  it('la de APIs y servicios gratis lee las dos listas en su sitio y pide comprobar cada opción', () => {
    const text = BUILTIN_SKILLS['apis-y-servicios-gratis']
    expect(text).toContain('raw.githubusercontent.com/public-apis/public-apis/master/README.md')
    expect(text).toContain('raw.githubusercontent.com/ripienaar/free-for-dev/master/README.md')
    expect(text).toContain('Comprueba cada una')
    expect(text).toContain('/secreto NOMBRE valor')
  })

  it('la de acelerar con Rust pide permiso, fija la versión y no activa nada sin la prueba', () => {
    const text = BUILTIN_SKILLS['acelerar-con-rust']
    expect(text).toContain('name: acelerar-con-rust')
    expect(text).toContain('npm i -g @el4cteo/fast-anything@' + FAST_ANYTHING_VERSION)
    expect(text).toContain('pide permiso antes de instalar')
    expect(text).toContain('Nunca actives un port que no pasó')
    expect(text).toContain('fast-anything verify')
    expect(text).toContain('MIT')
    expect(text).not.toMatch(/<(?:IP|XXX|NOMBRE)>/)
  })

  it('trae los especialistas de tienda, negocio y vídeo de referencia, cada uno con lo que no le toca', () => {
    const ws = mkdtempSync(join(tmpdir(), 'aicw-ws-'))
    initSkills(ws)
    const names = listSkills().map((s) => s.name)
    for (const name of Object.keys(SPECIALIST_SKILLS)) expect(names).toContain(name)
    expect(SPECIALIST_SKILLS['tienda-operar']).toContain('Nunca simules un cambio')
    expect(SPECIALIST_SKILLS['tienda-operar']).toContain('nunca repitas a ciegas un\n   reembolso')
    for (const text of Object.values(SPECIALIST_SKILLS)) expect(text).toMatch(/^---\nname: [a-z-]+\ndescription: Úsala /)
  })
})
