// Si a un agente de kywai cloud le falta un programa, lo instala él (24 dic 2026).
import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { cloudMissingProgramLines, hasAwsCode, isAwsCode, KYWAI_AWS, wantsAwsLogin } from './cloudMissingProgram'

const nube = { cloud: true, terminal: true }

describe('cloudMissingProgramLines', () => {
  it('en la nube y con terminal: lo instala él, solo de la fuente oficial y fuera del proyecto', () => {
    const [line, ...rest] = cloudMissingProgramLines({ ...nube, text: 'Convierte este CSV' })
    expect(rest).toEqual([])
    expect(line).toContain('no le pases los comandos al usuario')
    expect(line).toContain('documentación oficial')
    expect(line).toContain('mktemp -d')
    expect(line).toContain('no lo rodees')
  })

  it('nada fuera de la nube ni para un agente sin terminal', () => {
    expect(cloudMissingProgramLines({ cloud: false, terminal: true, text: 'aws' })).toEqual([])
    expect(cloudMissingProgramLines({ cloud: true, terminal: false, text: 'aws' })).toEqual([])
  })

  it('lo de AWS solo si el encargo habla de AWS', () => {
    const aws = cloudMissingProgramLines({ ...nube, text: 'Necesito hacer conexión con mi cuenta de AWS' }).join('\n')
    for (const paso of ['instalar', 'entrar us-east-1', 'codigo']) expect(aws).toContain(`${KYWAI_AWS} ${paso}`)
    // El código, en el cuadro seguro y nunca en el chat (regla 3 del alma de kywai).
    expect(aws).toContain('SECRETO: AWS_LOGIN_CODE — ')
    expect(aws).toContain('Nunca lo pidas en el chat, ni su contraseña')
    expect(cloudMissingProgramLines({ ...nube, text: 'Dibuja unos lawsuits' })).toHaveLength(1)
    // El mensaje con el código no nombra AWS: cuenta el inicio de sesión a medias.
    expect(cloudMissingProgramLines({ ...nube, text: 'Q1w2E3', awsPending: true }).join('\n')).toContain(`${KYWAI_AWS} codigo`)
  })

  it('el programa que nombra el encargo existe: «build» va entero a /app en la imagen', () => {
    expect(existsSync(KYWAI_AWS.replace('python3 /app/', ''))).toBe(true)
  })
})

describe('wantsAwsLogin', () => {
  it('pide conectar o entrar en su cuenta', () => {
    for (const m of [
      'necesito tener conexion con mi cuenta de AWS a traves de aws login',
      'necesito hacer conexión con mi cuenta de AWS',
      'Conéctame con AWS',
      '¿puedes iniciar sesión en AWS?',
      'connect my AWS account',
      'log me into AWS',
      'I need access to my AWS account',
      'Autentícame en AWS',
      'quiero ingresar a mi cuenta de AWS',
      'entra en mi cuenta de AWS',
      'logéame en AWS',
      'haz aws login',
      'ejecuta aws login',
      'instala aws cli y conéctame',
      'conéctame con Amazon Web Services',
      '¿Cómo me conecto a mi cuenta de AWS con aws login?',
      '¿Qué necesitas para conectarte a mi AWS?'
    ])
      expect(wantsAwsLogin(m), m).toBe(true)
  })
  it('si pide algo más, no: va por la vía de siempre', () => {
    for (const m of [
      'entra en mi cuenta de AWS y apaga las instancias',
      'conéctate a AWS y apaga el servidor',
      'revoca el acceso de Juan a AWS',
      'cierra el acceso a AWS',
      'configura el acceso público al bucket de aws',
      'conecta la app con AWS S3',
      'me gustaría añadir login con AWS Cognito',
      'Revisa la conexión a AWS RDS que falla',
      'migra la conexión de MySQL a AWS',
      'ingresos de AWS en 2025',
      '¿es seguro conectar mi cuenta de AWS?',
      '¿qué es aws login?',
      'diferencia entre AWS y Vercel',
      'No quiero conectarme a AWS, usa Vercel',
      'Traduce al inglés: conéctate a AWS',
      'conéctame con Vercel',
      'conecta mi web con AWS',
      'haz una web con login en AWS',
      'haz una terminal web con acceso a AWS',
      'instala hermes en AWS y conéctate',
      'abre una cuenta de AWS y accede',
      'instala la CLI de AWS',
      'dame otro enlace'
    ])
      expect(wantsAwsLogin(m), m).toBe(false)
  })
  it('con el inicio de sesión a medias, también otro enlace', () => {
    for (const m of ['dame otro enlace', 'necesito un enlace nuevo', 'el enlace ha caducado', 'manda otro enlace', 'el código ha expirado']) expect(wantsAwsLogin(m, true), m).toBe(true)
    for (const m of ['gracias, luego seguimos', 'el enlace de la web no funciona', 'pon otro enlace en el menú']) expect(wantsAwsLogin(m, true), m).toBe(false)
  })
})

describe('hasAwsCode', () => {
  const code = btoa('state=3f0c1a52-7d1e-4b8a-9c55-0a1b2c3d4e5f&code=eyJraWQiOiJhYmMxMjMifQ.AbC-123_x')
  it('reconoce el código solo o dentro de una frase', () => {
    for (const m of [code, `el código es ${code}`, `${code}\n`, `«${code}»`]) expect(hasAwsCode(m), m).toBe(true)
  })
  it('no confunde archivos, correos, enlaces, hashes ni otro base64', () => {
    for (const m of ['revisa el archivo src/components/Header2.tsx', 'resume informe-ventas-2026-diciembre.pdf', 'mándalo a vera1985@example.com', 'https://aws.amazon.com/console123?state=1&code=2', 'b990f6af5c1f4d2e8a7b6c5d4e3f2a1b0c9d8e7f', btoa('hola, esto es un texto cualquiera')])
      expect(hasAwsCode(m), m).toBe(false)
  })
})

it('reconoce el código de AWS por su nombre y no una clave de verdad', () => {
  for (const n of ['AWS_LOGIN_CODE', 'AWS_CODE', 'AWS_AUTH_CODE', 'CODIGO_AWS']) expect(isAwsCode(n), n).toBe(true)
  for (const n of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_POSTAL_CODE', 'LOGIN_CODE']) expect(isAwsCode(n), n).toBe(false)
})
