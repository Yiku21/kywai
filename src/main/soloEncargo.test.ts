import { describe, expect, it } from 'vitest'
import { deliveryLanguageRule, requestLanguage, soloCandidate } from './soloEncargo'

const GRANO_NORTE =
  'Crea una página web de una sola pantalla para una cafetería ficticia llamada Grano Norte: portada con titular, menú con 6 productos y precios, formulario de reserva que valide el correo, y que se vea bien en el móvil. Después escribe 3 publicaciones para Instagram que la promocionen, cada una con su texto y la idea de imagen. Entrégame los archivos listos para abrir.'

describe('soloCandidate', () => {
  it('una web con varias secciones y publicaciones ya no va a un solo agente: se reparte (15 dic 2026)', () => {
    expect(soloCandidate(GRANO_NORTE)).toBe(false)
  })

  it('encargos pequeños de crear algo: una sola pieza', () => {
    for (const ok of [
      'escribe un correo de bienvenida para los clientes nuevos de la tienda',
      'escríbeme un correo corto para avisar al cliente de que el lanzamiento se retrasa una semana',
      'crea un script que haga copia de seguridad de la carpeta docs',
      'escribe un texto de 200 palabras sobre el café de especialidad',
      'hazme un logo para una cafetería que se llama Luna',
      'write a short poem about the sea'
    ])
      expect(soloCandidate(ok), ok).toBe(true)
  })

  it('varias piezas o un trabajo con partes van al plan, sin que el usuario pida «a fondo» (15 dic 2026)', () => {
    for (const no of [
      'hazme 5 propuestas de logo distintas para la cafetería Luna',
      'hazme tres logos para la panadería',
      'hazme dos opciones de portada para el libro',
      'crea una landing page para la cafetería Luna con menú, horarios y formulario de contacto',
      'crea una landing con menú y formulario de contacto',
      'hazme una landing para mi taller de bicis con precios y contacto',
      'Create a one-page site for a bakery with a contact form',
      'hazme un informe de la competencia de kywai',
      'crea una app de tareas con login',
      'arregla el login y además escribe el README',
      'escribe la portada, el índice y el primer capítulo del manual'
    ])
      expect(soloCandidate(no), no).toBe(false)
  })

  it('lo que pide el equipo completo o tiene su propia vía sigue con el plan', () => {
    for (const no of [
      'crea una web para mi cafetería a fondo',
      'crea una web para mi cafetería con revisión',
      'crea una web para mi cafetería en equipo',
      'crea un vídeo para Instagram de mi cafetería',
      'crea una rutina cada lunes que me resuma las ventas',
      'refactoriza todo el proyecto y crea pruebas',
      'crea la web y publícala en Instagram',
      '/video crea un reel',
      'hola',
      '¿qué tal va lo de ayer?',
      // 15 dic 2026: un sistema que hay que montar y conectar, con la pregunta de cómo hacerlo.
      'quiero crear un revisor de los PRs que se suben en GitHub, que cuando tengan la etiqueta listo-revision los revise y les ponga con-hallazgos o revisado. Como podemos configurar esto',
      'crea un bot que conteste los mensajes de Telegram',
      'hazme un webhook que avise cuando entra un pedido'
    ])
      expect(soloCandidate(no), no).toBe(false)
  })

  it('un adjunto que no es imagen o un texto largo van al plan', () => {
    expect(soloCandidate(GRANO_NORTE, { others: 1 })).toBe(false)
    expect(soloCandidate(`${GRANO_NORTE} ${GRANO_NORTE} ${GRANO_NORTE}`)).toBe(false)
  })
})

describe('requestLanguage', () => {
  it('reconoce el idioma del encargo', () => {
    expect(requestLanguage(GRANO_NORTE)).toBe('español')
    expect(requestLanguage('Create a one-page website for a coffee shop with the menu and a booking form for my customers')).toBe('inglés')
    expect(requestLanguage('Crie uma página para a minha cafeteria com o menu e um formulário de reserva para os clientes')).toBe('portugués')
    expect(requestLanguage('Crée une page pour mon café avec le menu et un formulaire de réservation pour les clients')).toBe('francés')
  })

  it('sin seguridad no adivina', () => {
    expect(requestLanguage('ok')).toBeNull()
    expect(requestLanguage('landing page coffee')).toBeNull()
  })
})

describe('reglas de la entrega', () => {
  it('el idioma es el del encargo, no el de la app', () => {
    expect(deliveryLanguageRule(GRANO_NORTE, 'inglés')).toContain('Idioma de lo que entregas: español')
    expect(deliveryLanguageRule('ok', 'francés')).toContain('Idioma de lo que entregas: francés')
  })
})
