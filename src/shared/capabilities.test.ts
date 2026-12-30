// «¿Se puede aquí?»: de los hechos comprobados del equipo, la tabla que leen quien coordina y el chat.
import { describe, expect, it } from 'vitest'
import { capabilityMarkdown, capabilityPrompt, capabilityTable, wantsCapabilities, type CapFacts, type CapId, type CapRow } from './capabilities'

/** Un Mac con todo: voz y acceso completo. */
const mac: CapFacts = { cloud: false, access: 'full', voice: 'kokoro', computer: true, local: 'on' }
/** Una cuenta de kywai cloud recién creada: sin equipo conectado. */
const cloud: CapFacts = { cloud: true, access: 'full', voice: 'kokoro', computer: false, local: 'none' }

const row = (f: CapFacts, id: CapId): CapRow => {
  const r = capabilityTable(f).find((x) => x.id === id)
  if (!r) throw new Error(`falta la fila ${id}`)
  return r
}
const same = (text: string, vars?: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? `{${k}}`))

describe('capabilityTable: una fila por capacidad, con su estado de verdad', () => {
  it('en un equipo con todo, todo es «sí»', () => {
    const rows = capabilityTable(mac)
    expect(rows.map((r) => r.id)).toEqual(['voice', 'computer', 'install', 'local'])
    expect(rows.every((r) => r.state === 'yes')).toBe(true)
    expect(rows.every((r) => !r.offer)).toBe(true)
    expect(row(mac, 'voice').how).toEqual({ text: 'con {engine}', vars: { engine: 'Kokoro' } })
  })

  it('la nube no maneja pantalla ni apps; los permisos mandan sobre instalar', () => {
    expect(row(cloud, 'computer').state).toBe('no')
    expect(row({ ...mac, access: 'ask' }, 'install').state).toBe('ask')
    expect(row({ ...mac, access: 'limited' }, 'install').state).toBe('no')
  })

  it('los modelos locales solo salen si hay alguno, y dicen si su programa está cerrado', () => {
    expect(capabilityTable(cloud).some((r) => r.id === 'local')).toBe(false)
    expect(row({ ...mac, local: 'off' }, 'local').state).toBe('install')
    expect(row({ ...cloud, local: 'off' }, 'local').how.text).toContain('apagado')
    expect(row({ ...cloud, local: 'off' }, 'local').hint).toBe('Abre kywai en tu ordenador y pulsa «Usar los modelos de este ordenador» en Modelos → Modelos locales.')
    expect(row({ ...mac, local: 'off' }, 'local').hint).toBe('Abre Ollama o LM Studio.')
  })

  it('sin voz, en la nube se dice claro y en el equipo se instala sola', () => {
    expect(row({ ...cloud, voice: null }, 'voice').state).toBe('no')
    expect(row({ ...mac, voice: null }, 'voice').state).toBe('install')
  })
})

describe('capabilityPrompt: lo que lee quien coordina', () => {
  it('lleva el título, una línea por capacidad con su estado y la regla', () => {
    const lines = capabilityPrompt(capabilityTable(cloud))
    const text = lines.join('\n')
    expect(text).toContain('## Qué se puede hacer AQUÍ y AHORA')
    expect(text).toContain('- Manejar las apps y la pantalla del equipo: NO, ningún equipo del usuario tiene «Ratón y teclado» encendido.')
    expect(text).toContain('Nunca aceptes ni prometas lo que aquí pone que no se puede')
    expect(text).not.toMatch(/\{\w+\}/)
  })

  it('rellena los huecos con el nombre del equipo', () => {
    const text = capabilityPrompt(capabilityTable({ ...cloud, computer: true, computerPcs: ['PC de casa'] })).join('\n')
    expect(text).toContain('en los equipos conectados (PC de casa)')
    expect(text).toContain('por defecto en PC de casa')
  })

  it('sin tabla no añade nada: mejor callar que inventar', () => {
    expect(capabilityPrompt([])).toEqual([])
  })
})

describe('capabilityMarkdown: lo que ve el usuario con «/puedo»', () => {
  it('una línea por capacidad, con su marca y sin las instrucciones para quien coordina', () => {
    const text = capabilityMarkdown(capabilityTable(cloud), same)
    expect(text.split('\n')[0]).toBe('**Qué se puede hacer aquí ahora** (kywai lo acaba de comprobar en este equipo)')
    expect(text).toContain('- ✅ **Voz y lectura en voz alta**: Sí, con Kokoro.')
    expect(text).toContain('- ⛔ **Manejar las apps y la pantalla del equipo**: Aquí no, ningún equipo del usuario tiene «Ratón y teclado» encendido.')
    expect(text).not.toContain('Dilo claro')
    expect(text).not.toContain('Reparte a otro agente')
    expect(text).not.toMatch(/\{\w+\}/)
  })

  it('pasa cada texto por el traductor, también los nombres de motor que son una frase', () => {
    const seen: string[] = []
    const t = (text: string, vars?: Record<string, string | number>): string => {
      seen.push(text)
      return same(text, vars)
    }
    const text = capabilityMarkdown(capabilityTable({ ...mac, voice: 'system' }), t)
    expect(seen).toContain('la voz del sistema')
    expect(seen).toContain('Voz y lectura en voz alta')
    expect(seen).toContain('Sí')
    expect(text).toContain('**Voz y lectura en voz alta**: Sí, con la voz del sistema.')
  })
})

describe('wantsCapabilities: cuándo sale la tabla', () => {
  it('con la orden y con la pregunta directa', () => {
    for (const s of ['/puedo', '/puedes', '/se-puede', '/capacidades', '/can', '/puedo hacer vídeos', '¿Qué se puede hacer aquí?', 'que puedes hacer aqui ahora', '¿Qué puedo hacer aquí ahora?']) expect(wantsCapabilities(s), s).toBe(true)
  })

  it('no con una petición normal que empieza parecido', () => {
    for (const s of ['¿puedo subir un vídeo a YouTube desde aquí?', '/puedomas', 'dime qué se puede hacer aquí con el logo y hazlo', 'hola']) expect(wantsCapabilities(s), s).toBe(false)
  })
})

describe('«Tu ordenador» en kywai cloud', () => {
  it('dice en qué equipos y en cuál por defecto', () => {
    const here = row({ ...cloud, computer: true, computerPcs: ['DESKTOP-NOA (Windows)', 'MacBook-Pro (Mac)'], computerHere: 'DESKTOP-NOA (Windows)' }, 'computer')
    expect(here.state).toBe('yes')
    expect(here.how.vars).toEqual({ list: 'DESKTOP-NOA (Windows), MacBook-Pro (Mac)', here: 'DESKTOP-NOA (Windows)' })
    const phone = row({ ...cloud, computer: true, computerPcs: ['MacBook-Pro (Mac)'] }, 'computer')
    expect(phone.how.vars).toEqual({ list: 'MacBook-Pro (Mac)', first: 'MacBook-Pro (Mac)' })
  })
})


describe('capabilityTable: kywai Colab (escribir en una pizarra)', () => {
  it('sin dato de Colab no hay fila (los equipos de siempre no cambian)', () => {
    expect(capabilityTable(mac).some((r) => r.id === 'colab')).toBe(false)
  })

  it('con Colab disponible, quien coordina sabe que los agentes escriben en la pizarra y debe repartirlo', () => {
    const r = row({ ...cloud, colab: true }, 'colab')
    expect(r.state).toBe('yes')
    expect(r.how.text).toContain('colab_objetos_crear')
    expect(r.offer?.text).toContain('PLAN')
    expect(r.offer?.text).toContain('NUNCA digas que no hay herramienta')
    const prompt = capabilityPrompt(capabilityTable({ ...cloud, colab: true })).join('\n')
    expect(prompt).toContain('Escribir en una pizarra de kywai Colab: SÍ')
  })

  it('sin el servicio de Colab, se dice claro que aquí no se puede', () => {
    const r = row({ ...cloud, colab: false }, 'colab')
    expect(r.state).toBe('no')
    expect(r.offer?.text).toContain('aquí no se puede')
  })
})
