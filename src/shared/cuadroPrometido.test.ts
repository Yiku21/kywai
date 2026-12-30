import { expect, it } from 'vitest'
import { guessSecretName, secretAsking, wantsBox } from './cuadroPrometido'

const asks = (x: string, asked = ''): boolean => !!secretAsking(x, asked)

it('nota cuándo anuncia el cuadro o pide una clave en el chat', () => {
  for (const x of [
    'Escríbela en el cuadro seguro y sigo.',
    'Te abro el cuadro seguro para la contraseña.',
    'Te aparecerá un cuadro seguro para pegarla.',
    'No la pegues en el chat: escríbela en el cuadro seguro.',
    'Pásame el código en el cuadro seguro de kywai, no en el chat.',
    'Pásame la contraseña de Gmail.',
    'Necesito tu token de acceso de GitHub para seguir.',
    '¿Cuál es tu contraseña de WordPress?',
    '¿Me das la API key de OpenAI?',
    'Escribe aquí tu contraseña.',
    'Please paste it in the secure box.',
    'Send me your API key.',
    // La sesión de Vera, 24 dic 2026.
    'Vale, un agente te abre ahora el cuadro seguro para que metas el usuario, la contraseña, el puerto, el host y el nombre de la base.',
    'Cuando llegue el momento, el cuadro seguro de kywai te pedirá cada dato, incluida la contraseña, y ahí es donde debes meterlos.',
    'Ya está el cuadro seguro abierto en tu pantalla. Ahí es donde puedes meter los datos de la conexión.',
    'Cuando AWS pida un código, lo pegas solo en la tarjeta segura, nunca en el chat.',
    'Necesito la clave API de OpenAI.',
    'Me falta la API key de OpenAI.',
    'Falta la contraseña de Gmail para seguir.',
    'Introduce tu contraseña de Gmail.',
    'Dame la clave.',
    'Listo, el cuadro seguro está en tu pantalla.',
    'Te lanzo el cuadro seguro.',
    'Te paso el cuadro seguro ahora.',
    'Un agente va a abrirte el cuadro seguro.',
    'Abriendo el cuadro seguro…',
    'El cuadro seguro debería aparecer ahora.',
    'I need your Gmail password.',
    'I need your OpenAI API key.',
    'What is your Gmail password?',
    'Please provide your OpenAI API key.',
    'Please provide your API key.',
    'Pásame la clave y sigo.',
    'Te abro un cuadro para que escribas la contraseña.',
    'Escribe la contraseña en el cuadro de abajo.',
    'Usa el cuadro seguro para darme la clave.',
    'El cuadro seguro ya está abierto.',
    '¿Puedes pasarme la contraseña de Gmail?',
    'Me hace falta la contraseña de Gmail.',
    'Necesito que introduzcas la contraseña.',
    'Necesito tu usuario y contraseña de Instagram.',
    'Necesito la clave de OpenAI, porque no hay ninguna guardada.',
    'Necesito tu contraseña de Gmail, no la de tu ordenador.'
  ])
    expect(asks(x), x).toBe(true)
})

it('no se confunde con lo que solo habla de claves', () => {
  for (const x of [
    'He arreglado el cuadro seguro y ya pasan las pruebas.',
    'Abre la app, escribe tu contraseña y pulsa Entrar.',
    'No hace falta el cuadro seguro para esto.',
    'No me pases la contraseña por el chat.',
    'La clave del éxito es la constancia.',
    'Ya guardé la contraseña y entré en tu correo.',
    'El formulario pide la contraseña dos veces.',
    'Necesito un título para la web.',
    'El agente dice «pásame la contraseña».',
    'He terminado la página de acceso. Dime si quieres que añada la recuperación de contraseña.',
    'Dime si prefieres entrar con contraseña o con Google.',
    'Indícame si quieres que cambie los tokens de color.',
    'Necesito la confirmación de que quieres borrar el token.',
    'Tell me the color you want for the password field.',
    'La ventana de seguridad se abre al pulsar el botón.',
    'No necesito tu contraseña.',
    'He usado la clave que escribiste en el cuadro seguro.',
    'Listo, con la clave que usted escribió en el cuadro seguro.',
    'Done with the key you put in the secure box.',
    'Pagos leídos con la clave que guardaste en el cuadro seguro: 45 cobros.',
    'Sí: la clave que escribiste en el cuadro seguro ya está guardada.',
    'Conectado. La clave que pegaste en el cuadro seguro funciona bien.',
    'What is an API key? It identifies your app.',
    'I need a password field in the form.',
    'Necesitamos contraseñas más fuertes.',
    'Solo faltan tokens de color por migrar.',
    'Paste your API key in Settings and click Save.',
    'En el formulario falta la contraseña mínima de 8 caracteres.',
    'Falta la API key de OpenAI en el .env.example, la he añadido.',
    'Cuando un agente necesita una clave, se abre el cuadro seguro y la escribes ahí.',
    '¿Cuál es la clave para vender más? Escuchar al cliente.',
    'Si hace falta alguna clave de la base, te la pedirá en la tarjeta segura.',
    'Nunca te pediremos ni necesitamos tu contraseña.',
    'He puesto un campo seguro para el pago: se abre al pulsar Pagar.',
    'Give your password to nobody.',
    'Provide your API key in the config file.',
    'Te dejo un cuadro con las ventas del mes.'
  ])
    expect(asks(x), x).toBe(false)
  expect(asks('La escribes en el cuadro seguro y se guarda cifrada.', '¿cómo se guarda una contraseña?')).toBe(false)
  expect(asks('La escribes en el cuadro seguro.', '¿cómo hago si no me sale el cuadro?')).toBe(true)
})

it('le pone nombre a lo que pide', () => {
  expect(guessSecretName('Pásame la contraseña de Gmail y entro').name).toBe('GMAIL_PASSWORD')
  expect(guessSecretName('Necesito tu token de acceso de GitHub').name).toBe('GITHUB_TOKEN')
  expect(guessSecretName('¿Me das la API key de OpenAI?').name).toBe('OPENAI_API_KEY')
  expect(guessSecretName('Escríbela en el cuadro seguro').name).toBe('CLAVE')
  expect(guessSecretName('Necesito la contraseña de tu cuenta de Instagram').name).toBe('INSTAGRAM_PASSWORD')
  expect(guessSecretName('Dame tu contraseña para entrar en Gmail').name).toBe('GMAIL_PASSWORD')
  expect(guessSecretName('Dame la contraseña de administrador')).toEqual({ name: 'PASSWORD', kind: 'PASSWORD' })
})

it('la clave es la de la frase que la pide, no la primera que nombra', () => {
  const a = secretAsking('Ya entré con la contraseña de Gmail. Ahora necesito la contraseña de Instagram.')!
  expect(guessSecretName(a.said).name).toBe('INSTAGRAM_PASSWORD')
  expect(secretAsking('Hola, ¿cuál es tu contraseña? preguntó el mago.\nY se fue.\nFin del cuento.')!.last).toBe(false)
})

it('un texto que pidió redactar no le pide nada a él', () => {
  expect(asks('Hola, para seguir necesitamos la contraseña de su WordPress.', 'Redáctame un correo para mi cliente')).toBe(false)
  expect(asks('Necesito tu contraseña de WordPress.', 'publica el artículo')).toBe(true)
  expect(asks('Necesito tu contraseña de Gmail.', 'resume mis correos de hoy')).toBe(true)
  expect(asks('Necesito tu contraseña de Gmail.', 'manda un correo a Marta')).toBe(true)
  expect(asks('Hola, Juan. Necesito la contraseña de WordPress. Gracias.', 'escríbele a Juan pidiéndole la contraseña')).toBe(false)
})

it('explicar qué es el cuadro o una clave no abre nada', () => {
  for (const x of ['¿Cómo funciona el cuadro seguro?', '¿Qué es el cuadro seguro?', '¿Qué API key necesito para usar OpenAI?', 'What is an API key?', '¿Dónde se guardan mis claves?', 'explícame lo del cuadro seguro']) {
    expect(asks('Te sale el cuadro seguro y la escribes ahí. Necesitas la API key de OpenAI.', x), x).toBe(false)
    expect(wantsBox(x), x).toBe(false)
  }
  expect(asks('Necesito tu contraseña de Gmail.', '¿Qué es lo que falta?')).toBe(true)
  expect(guessSecretName('I need your Gmail password.').name).toBe('GMAIL_PASSWORD')
})

it('nota cuándo la persona pide el cuadro', () => {
  for (const x of [
    'Vale, entonces muéstrame el cuadro seguro para pasarte estos datos.',
    'Pero no veo que hayas lanzado un agente para darme el cuadro.',
    'No que ibas a lanzar un cuadro, un agente para que me dé el cuadro seguro, no veo que me lo estés dando.',
    'no me sale el cuadro de seguridad',
    'Abre la tarjeta segura',
    '¿Me puedes abrir el cuadro seguro?',
    '¿Puedes abrirme el cuadro seguro?',
    'puedes mostrarme el cuadro seguro',
    'vuelve a abrir el cuadro seguro',
    'ponme el cuadro seguro',
    'lánzame el cuadro seguro',
    'el cuadro seguro no sale',
    'el cuadro no aparece',
    'ya no me sale el cuadro seguro',
    'where is the secure box?',
    "I don't see the secure box",
    'the secure box is not showing',
    'pásame el cuadro seguro',
    'dame el cuadro para escribir la contraseña',
    'No quiero escribirla en el chat, ábreme el cuadro seguro'
  ])
    expect(wantsBox(x), x).toBe(true)
  for (const x of ['Hazme un cuadro con las ventas del mes', 'Muéstrame el cuadro de ventas', 'Quiero el cuadro de mandos nuevo', 'revisa la base de datos', 'quiero comprar el cuadro', 'Muéstrame los gastos en un cuadro.', 'dame un cuadro, con ventas por mes', 'Saca un cuadro para la reunión', 'pon un recuadro, con borde azul', 'Muéstrame el cuadro.', 'el cuadro no se ve bien en móvil, ajusta el margen', 'no quiero el cuadro seguro', 'ya no necesito el cuadro seguro', 'deja de mostrarme el cuadro seguro', '']) expect(wantsBox(x), x).toBe(false)
})
