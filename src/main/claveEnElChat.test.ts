// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
vi.mock('./inbox', () => ({ addInbox: vi.fn(), onInboxAction: vi.fn(), openInbox: () => [], resolveInboxWhere: vi.fn() }))
import { pastedKeys } from './claveEnElChat'

const mask = (n?: string): string => `[${n ?? '?'}]`
const una = (text: string, name = 'API_KEY') => pastedKeys(text, [name], mask)
// Montadas por partes: son inventadas, y así ningún buscador de claves las toma por buenas.
const OPENAI = `sk-${'proj-'}Ab3dEf6hIj9kLm2nOp5q`
const RANDOM = `q7Rt2${'LmX9zPw4KdB8vNc3'}HsY6`
const PEM = ['-----BEGIN ', 'PRIVATE KEY-----\nMIIabc123\nDEF456==\n-----END ', 'PRIVATE KEY-----'].join('')
const CUENTA = `{\n  "type": "service_account",\n  "private_key": "${PEM.replace(/\n/g, '\\n')}",\n  "client_email": "a@b.iam.gserviceaccount.com"\n}`

describe('la clave pegada en el chat', () => {
  it('sola, con su nombre o dentro de una frase', () => {
    for (const [text, name, value, more = false] of [
      [OPENAI, 'API_KEY', OPENAI],
      [`  \`${RANDOM}\`  `, 'API_KEY', RANDOM],
      ['Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['c@sita-verde', 'DB_PASSWORD', 'c@sita-verde'],
      ['DB_PASSWORD=mi clave larga', 'DB_PASSWORD', 'mi clave larga'],
      ['db_password: perrogrande', 'DB_PASSWORD', 'perrogrande'],
      ['export DB_PASSWORD="abc 123"', 'DB_PASSWORD', 'abc 123'],
      [`aquí la tienes: ${OPENAI}, sigue`, 'API_KEY', OPENAI],
      ['la contraseña es Perro2024.', 'DB_PASSWORD', 'Perro2024'],
      ['la contraseña de la base es Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      [`este es el token ${RANDOM}`, 'API_KEY', RANDOM],
      ['postgres://ana:secreta1@db.miweb.com:5432/app', 'DATABASE_URL', 'postgres://ana:secreta1@db.miweb.com:5432/app'],
      ['db.miweb.com', 'DB_HOST', 'db.miweb.com'],
      ['482913', 'CODIGO_2FA', '482913'],
      ['DB_PASSWORD Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['DB_PASSWORD\nPerro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['contraseña: perrogrande', 'DB_PASSWORD', 'perrogrande'],
      ['la contraseña es perrogrande', 'DB_PASSWORD', 'perrogrande'],
      ['Contraseña:Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['password=Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      [`clave:${OPENAI}`, 'API_KEY', OPENAI],
      ['contraseña Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['te paso la clave Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['esta es: Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['Perro2024! es la contraseña', 'DB_PASSWORD', 'Perro2024!'],
      ['abcd efgh ijkl mnop', 'GMAIL_APP_PASSWORD', 'abcd efgh ijkl mnop'],
      ['GMAIL_APP_PASSWORD: abcd efgh ijkl mnop', 'GMAIL_APP_PASSWORD', 'abcd efgh ijkl mnop'],
      ['482 913', 'CODIGO_2FA', '482 913'],
      [`API_KEY=${OPENAI}.`, 'API_KEY', OPENAI],
      [`\`API_KEY=${OPENAI}\``, 'API_KEY', OPENAI],
      ['https://hooks.slack.com/services/' + 'T0/B0/xyz', 'SLACK_WEBHOOK', 'https://hooks.slack.com/services/' + 'T0/B0/xyz'],
      [PEM, 'PRIVATE_KEY', PEM],
      [`PRIVATE_KEY=${PEM}`, 'PRIVATE_KEY', PEM],
      [CUENTA, 'GOOGLE_CREDENTIALS', CUENTA],
      ['ana@miweb.com', 'GMAIL_USER', 'ana@miweb.com'],
      ['DB_PASS=Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      [`export OPENAI_KEY="${OPENAI}"`, 'OPENAI_API_KEY', OPENAI],
      [`OPENAI_KEY:${OPENAI}`, 'OPENAI_API_KEY', OPENAI],
      [`{"mcpServers":{"acme":{"url":"https://x.com/mcp","token":"${OPENAI}"}}}`, 'ACME_MCP_TOKEN', OPENAI, true],
      ['DB_URL=postgres://u:p4ss@h.com/db', 'DATABASE_URL', 'postgres://u:p4ss@h.com/db'],
      [`OPENAI=${OPENAI}`, 'OPENAI_API_KEY', OPENAI],
      [`openai_key=${OPENAI}`, 'OPENAI_API_KEY', OPENAI],
      [`openaiKey="${OPENAI}"`, 'OPENAI_API_KEY', OPENAI],
      ['DB_PASS=perrogrande', 'DB_PASSWORD', 'perrogrande'],
      ['DB_PASS=84729384', 'DB_PASSWORD', '84729384'],
      ['db_pass=Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['SMTP_PASS=abcd efgh ijkl mnop', 'SMTP_PASSWORD', 'abcd efgh ijkl mnop'],
      [`{"OPENAI_API_KEY": "${OPENAI}"}`, 'OPENAI_API_KEY', OPENAI],
      [`{"DB_PASSWORD":"Perro2024!"}`, 'DB_PASSWORD', 'Perro2024!'],
      [`{"GHL_API_KEY":"${OPENAI}"}`, 'GHL_PIT', OPENAI],
      [`new OpenAI({apiKey:"${OPENAI}"})`, 'OPENAI_API_KEY', OPENAI, true],
      ['la contraseña es **Perro2024!**', 'DB_PASSWORD', 'Perro2024!'],
      [`(${OPENAI})`, 'API_KEY', OPENAI],
      [`conecta openai (la clave es ${OPENAI})`, 'API_KEY', OPENAI, true],
      ['la contraseña es abc#123)', 'DB_PASSWORD', 'abc#123)'],
      ['base=Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['Perro2024! gracias', 'DB_PASSWORD', 'Perro2024!'],
      ['ok, Perro2024!', 'DB_PASSWORD', 'Perro2024!'],
      ['YWJjZGVmZ2hpamtsbW5vcHFy1234==', 'API_KEY', 'YWJjZGVmZ2hpamtsbW5vcHFy1234=='],
      ['3f0c1a52-7d1e-4b8a-9c55-0a1b2c3d4e5f', 'API_KEY', '3f0c1a52-7d1e-4b8a-9c55-0a1b2c3d4e5f']
    ] as const) {
      const r = una(text, name)
      expect(r?.fills, text).toEqual([{ name, value }])
      expect(r!.shown, text).not.toContain(value)
      expect(r!.more, text).toBe(more)
    }
  })

  it('lo que no es una clave sigue siendo un mensaje', () => {
    for (const x of [
      'continúa', 'gracias!!', 'WhatsApp', 'sí', 'no la tengo', 'opcion2', 'fase-3', '1 y 4', '2026-12-25', 'v1.460.1', 'index2.html', '@Claude',
      'https://platform.openai.com/api-keys', 'ana@miweb.com', 'src/main/hilos.ts', '¿dónde saco la clave?', 'la contraseña es incorrecta', 'la clave es la misma de ayer',
      'API_KEY: no la tengo', '¿para qué quieres API_KEY?', 'API_KEY es obligatoria?', 'revisa la sesión 3f0c1a52-7d1e-4b8a-9c55-0a1b2c3d4e5f', 'haz un logo azul para la web nueva',
      'la contraseña es errónea', 'la contraseña es fácil', 'DB_PASSWORD: dámela', 'arregla el código: falla', 'MAX_SIZE ya no hace falta', 'max_tokens=4096', 'debug=true', 'el código de descuento es VERANO2024', 'la contraseña es confidencial', 'no abre https://miweb.com/reset?token=abc123def456', 'usa SQLite3', 'OAuth2', 'añade el campo password: string', 'const token = getToken()', 'tokens: 4096', 'la contraseña está en 1Password', 'la clave es simplicidad', 'palabras clave: zapatos, bolsos, moda', 'la clave de la campaña es urgencia',
      'pon el código VERANO2024 en la web', 'código promocional: NAVIDAD25', 'aquí tienes el archivo informe2024', 'te paso el enlace: miweb2024.com/logo', 'Q3-2026', 'pon MAX_ITEMS=25 en la config', 'pon NODE_ENV=production en la config', 'la clave: primero medir, luego optimizar',
      'gpt-4o-mini', 'iPhone15', 'GPT-5.5', '1920x1080', '#ff8800', 'localhost:3000', '+13125550123', 'API_KEY: espera', 'API_KEY: ¿cuál?', 'la clave está caducada', 'la clave es para el iPhone15?',
      'no tengo la contraseña de ana2024', 'mira el commit 9f8e7d6c5b4a39281706f5e4d3c2b1a098765432 que cambia la clave', 'la contraseña es obligatoria', 'API_KEY ya está guardada', 'haz esto para hoy',
      '/secreto API_KEY abc12345', 'usa el modelo gpt-5-mini-2025-08-07 para esto', 'mira el archivo informe-final-2024-diciembre.pdf'
    ])
      expect(una(x), x).toBeNull()
    expect(pastedKeys(OPENAI, [], mask)).toBeNull()
    // El nombre se mira por trozos: GMAIL no es MAIL, ni PINTEREST es PIN.
    for (const [x, name] of [['ana@gmail.com', 'GMAIL_APP_PASSWORD'], ['12', 'PINTEREST_TOKEN'], ['300', 'SUPPORT_API_KEY'], ['miweb.com', 'GHOST_API_KEY']] as const) expect(una(x, name), x).toBeNull()
  })

  it('con una pregunta sin contestar, una palabra suelta es la respuesta', () => {
    expect(pastedKeys('miempresa2024', ['API_KEY'], mask, { strict: true })).toBeNull()
    for (const x of [OPENAI, 'la clave es Perro2024!', 'API_KEY=Perro2024!']) expect(pastedKeys(x, ['API_KEY'], mask, { strict: true })?.fills, x).toHaveLength(1)
  })

  it('si además pide otra cosa, lo dice', () => {
    const r = una(`la clave es ${OPENAI}, y además hazme un logo azul para la web`)!
    expect(r).toMatchObject({ more: true, shown: 'la clave es [API_KEY], y además hazme un logo azul para la web' })
    for (const x of [`usa ${OPENAI} para generar tres imágenes de perros`, `la clave es ${OPENAI}. Publica la web.`, `la clave es ${OPENAI}\nhaz el logo`, `¿vale esta clave ${OPENAI} o te saco otra?`, `API_KEY=${OPENAI} y sigue con la web`, `la clave es ${OPENAI}, no me la pidas más`]) {
      expect(una(x), x).toMatchObject({ fills: [{ name: 'API_KEY', value: OPENAI }], more: true })
    }
    expect(una(`aquí tienes la clave de la api de openai para que sigas: ${OPENAI}`)!.more).toBe(false)
  })

  it('con varios cuadros, cada valor va al suyo; si no se sabe cuál, no se adivina', () => {
    const boxes = ['DB_PASSWORD', 'API_KEY']
    expect(pastedKeys('DB_PASSWORD=uno1\nAPI_KEY=dos2', boxes, mask)).toMatchObject({ fills: [{ name: 'DB_PASSWORD', value: 'uno1' }, { name: 'API_KEY', value: 'dos2' }], shown: 'DB_PASSWORD=[DB_PASSWORD]\nAPI_KEY=[API_KEY]' })
    expect(pastedKeys('DB_PASSWORD=uno1 API_KEY=dos2', boxes, mask)!.fills).toEqual([{ name: 'DB_PASSWORD', value: 'uno1' }, { name: 'API_KEY', value: 'dos2' }])
    expect(pastedKeys(`para API_KEY usa ${OPENAI}`, boxes, mask)!.fills).toEqual([{ name: 'API_KEY', value: OPENAI }])
    expect(pastedKeys(OPENAI, boxes, mask)).toEqual({ fills: [], shown: '[?]', more: false, unsaved: true })
    expect(pastedKeys('DB_HOST=db.x.com\nDB_USER=ana\nDB_PASSWORD=Perro2024!\nDB_PORT=5432', boxes, mask)).toMatchObject({ shown: 'DB_HOST=db.x.com\nDB_USER=ana\nDB_PASSWORD=[DB_PASSWORD]\nDB_PORT=5432', unsaved: false })
    // Dos claves en un mensaje: ninguna se queda a la vista, se guarden o no.
    for (const x of [`la contraseña es Perro2024! y la api key es ${OPENAI}`, `contraseña: Perro2024!\napi key: ${OPENAI}`, `Perro2024!\n${OPENAI}`, `openai: ${OPENAI}\nbase de datos: Perro2024!`, `La de openai es ${OPENAI} y la de la base es Perro2024!`, `Perro2024! y ${OPENAI}`, `openai=${OPENAI}\nbase=Perro2024!`, `1. Perro2024!\n2. ${OPENAI}`,
      `la contraseña es perrogrande y la api key es ${OPENAI}`]) {
      const r = pastedKeys(x, boxes, mask)!
      expect(r.shown, x).not.toMatch(/Perro2024|perrogrande|sk-/)
      expect(r.unsaved, x).toBe(true)
    }
    expect(pastedKeys('Perro2024!\nGato2025!', boxes, mask)!.shown).toBe('[?]\n[?]')
    expect(pastedKeys(`DB_PASSWORD -> Perro2024!\nAPI_KEY -> ${OPENAI}`, boxes, mask)!.fills).toHaveLength(2)
    expect(pastedKeys('la clave de la base es Perro2024! y la de openai Gato2025!', boxes, mask)!.shown).not.toMatch(/2024|2025/)
    expect(pastedKeys(`la clave de openai es ${OPENAI}, y además hazme un logo azul`, boxes, mask)).toMatchObject({ fills: [], more: true })
  })

  it('un mensaje enorme no la hace lenta', () => {
    const t0 = performance.now()
    for (const x of ['a1-'.repeat(3900), 'clave es '.repeat(1300), 'a '.repeat(5900), '= '.repeat(5900), 'API_KEY '.repeat(1400), '{"password"'.repeat(1000), '-----BEGIN A-----'.repeat(700)]) una(x)
    expect(performance.now() - t0).toBeLessThan(1500)
  })
})
