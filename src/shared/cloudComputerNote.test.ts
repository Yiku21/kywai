// Lo que oye un agente de kywai cloud sobre el PC del usuario (30 nov 2026): nunca «no tengo acceso a tu Windows» a secas.
import { describe, expect, it } from 'vitest'
import { cloudComputerNote, needsComputerControl } from './cloudComputerNote'

describe('cloudComputerNote', () => {
  it('sin PC conectado, en una tarea y en una consulta rápida: dice que kywai sí puede y qué encender', () => {
    for (const mode of ['task', 'quick'] as const) {
      const [line, ...rest] = cloudComputerNote({ list: [] }, mode)
      expect(rest).toEqual([])
      expect(line).toContain('«Conectar kywai cloud con este PC»')
      expect(line).toContain('⚙ → Ajustes → Este PC')
      expect(line).toContain('NO digas «no tengo acceso a tu Windows»')
    }
  })

  it('con PC conectado, en una consulta rápida: responde «ACTUAR:» con los equipos nombrados', () => {
    const [line, ...rest] = cloudComputerNote({ list: ['Windows · PC-Salon', 'Mac mini'], here: 'Windows · PC-Salon' }, 'quick')
    expect(rest).toEqual([])
    expect(line).toContain('Windows · PC-Salon, Mac mini')
    expect(line).toContain('«ACTUAR:»')
    expect(line).toContain('NO digas que no tienes acceso')
  })

  it('con PC conectado, en una tarea: nada (ya lo cuenta la línea de «ordenador_…»)', () => {
    expect(cloudComputerNote({ list: ['Windows · PC-Salon'] }, 'task')).toEqual([])
  })

  it('con PC conectado, en un mensaje directo: usa las herramientas «ordenador_…»', () => {
    const [line] = cloudComputerNote({ list: ['Windows · PC-Salon'] }, 'direct')
    expect(line).toContain('tienes las herramientas «ordenador_…»')
    expect(line).toContain('Windows · PC-Salon')
    expect(line).not.toContain('ACTUAR')
  })

  it('sin PC conectado, en un mensaje directo: lo mismo que en una tarea', () => {
    expect(cloudComputerNote({ list: [] }, 'direct')).toEqual(cloudComputerNote({ list: [] }, 'task'))
  })
})

describe('needsComputerControl', () => {
  it.each([
    'abre mi navegador y entra en GoHighLevel',
    'controla mi PC y cierra la ventana de Chrome',
    'Haz clic en el botón de enviar',
    'usa el ratón para arrastrar el archivo',
    'open my browser and take a screenshot of my screen',
    'maneja el ordenador un momento'
  ])('«%s» pide manejar el PC', (text) => expect(needsComputerControl(text)).toBe(true))

  it.each(['hola, ¿qué tal?', 'resume el README del proyecto', 'cambia el color del botón en la web', 'explícame cómo funciona el ordenador cuántico'])('«%s» no', (text) =>
    expect(needsComputerControl(text)).toBe(false)
  )
})
