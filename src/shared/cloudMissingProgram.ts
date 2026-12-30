/**
 * Qué hace un agente de kywai cloud cuando a su terminal le falta un programa.
 *
 * (24 dic 2026) pidió conectar con AWS: el agente probó `aws --version`, salió «command not found» y le
 * devolvió los comandos a ella. Los comandos sí se ejecutan: lo que falta es el programa, y sin administrador también se
 * puede instalar en ~/.local, que está en el volumen del espacio y se conserva.
 */

/**
 * El programa de kywai para AWS (build/nube/kywai-aws.py; va en la imagen con «build»): instala su CLI y hace el inicio de
 * sesión en dos pasos. No son comandos sueltos porque la terminal de Hermes rechaza dejar algo al fondo desde el shell y,
 * sin nadie que apruebe (`hermes chat -Q`), también los borrados de carpetas y los «sh -c».
 */
export const KYWAI_AWS = 'python3 /app/build/nube/kywai-aws.py'

/** El nombre con el que se pide en el cuadro seguro el código de `aws login`. */
export const AWS_CODE = 'AWS_LOGIN_CODE'

/** ¿Pide ese código, con el nombre que le haya puesto el modelo (AWS_CODE, CODIGO_AWS…)? */
export function isAwsCode(name: string): boolean {
  return /^AWS_(LOGIN_|AUTH_|AUTHORIZATION_|VERIFICATION_|SIGNIN_)?(CODE|CODIGO)$|^CODIGO_(DE_)?AWS$/.test(name)
}

/**
 * Las líneas para el encargo (tarea o mensaje directo). [] fuera de la nube y para un agente sin terminal, que ya tiene
 * su regla («BLOQUEADA:» y lo hace otro). Lo de AWS solo si el encargo habla de AWS o hay un inicio de sesión a medias: el
 * mensaje en el que el usuario pega el código suele ser solo el código.
 */
export function cloudMissingProgramLines(opts: { cloud: boolean; terminal: boolean; text: string; awsPending?: boolean }): string[] {
  if (!opts.cloud || !opts.terminal) return []
  return [
    '- Tu terminal es la del servidor de kywai cloud (Linux, sin administrador: ni sudo ni apt). Si la tarea necesita un programa y sale «command not found», no le pases los comandos al usuario: instálalo tú en ~/.local (se conserva), llámalo por su ruta completa (~/.local/bin/…) y sigue. Usa solo el paquete o la descarga que indique la documentación oficial de su fabricante: no adivines el nombre (en npm y PyPI hay paquetes ajenos con nombres parecidos) ni ejecutes instaladores de otras webs. Descarga y descomprime en una carpeta de «mktemp -d», no en el proyecto, y bórrala al acabar (si no te dejan borrarla, sigue). Con npm: «npm install -g --prefix ~/.local paquete»; con Python: «UV_PYTHON_INSTALL_DIR=~/.local/share/uv/python uv tool install paquete». Si una regla de kywai o el usuario no lo permite, no lo rodees. Si no se puede instalar sin administrador, di el error exacto.',
    ...(opts.awsPending || /\baws\b|amazon web services/i.test(opts.text)
      ? [
          `- AWS: si falta «aws», «${KYWAI_AWS} instalar» lo deja en ~/.local/bin/aws. Si no hay sesión iniciada, «${KYWAI_AWS} entrar us-east-1» (con la región del usuario si la sabes) abre un inicio de sesión que espera el código que AWS le da al usuario. Entonces termina tu respuesta con la línea «SECRETO: ${AWS_CODE} — el código que da AWS al entrar» (la línea, no la herramienta pedir_secreto): kywai le enseña el enlace y un cuadro seguro para pegarlo, y te retoma con él en tu entorno. Nunca lo pidas en el chat, ni su contraseña ni sus claves. Con $${AWS_CODE} en tu entorno, ejecuta «${KYWAI_AWS} codigo», sin nada más: lo lee él de ahí. Si el usuario ya lo pegó en el chat, sin repetirlo en tu respuesta: «${KYWAI_AWS} codigo 'EL_CÓDIGO'». Vale una sola vez: si dice que ya no está abierto o que falló, usa «entrar» otra vez y vuelve a terminar con la línea «SECRETO: …».`
        ]
      : [])
  ]
}

/** Las palabras de una lista, para comparar sin tildes ni mayúsculas. */
const words = (s: string): Set<string> => new Set(s.trim().split(/\s+/))
/** Lo que pide entrar en la cuenta. */
const CONNECT = words(`conecta conectar conectame conectarme conectarte conectate conectarnos conectanos conecto conexion vincula vincular vinculame
  enlazar enlazame entra entrar entro accede acceder accedo acceso ingresa ingresar ingreso autentica autenticar autenticame autenticarme autenticate
  login loguea loguear logueame loguearme logueate logea logear logeame logearme sesion signin connect connection access authenticate`)
/** Lo que puede acompañarlo sin pedir otra cosa. */
const AROUND = words(`aws amazon cli cuenta cuentas account hola buenas hey por favor porfa please gracias necesito necesitas necesitamos
  quiero queremos quisiera me gustaria podrias puedes puedo podemos ayudame ayuda can could you i we need want would like help let s vamos hay que tener tengo
  hacer haz hazme hagas realizar establecer iniciar inicia inicies inicio ejecuta ejecutar corre run do does instala instalar instalame install
  una un la el las los mi mis tu nuestra my our the an a al en de del con traves via usando mediante desde por para y and to with into in log sign through using
  from como how what comando command otra vez nuevo again ahora now`)
/** Con un inicio de sesión a medias, pedir otro enlace: «dame otro enlace», «el código ha caducado». */
const LINK = words('enlace link codigo code')
const RENEW = words('otro nuevo new another caducado caduco expirado expiro expired vencido vencio')
const AROUND_LINK = words(`el un una la me ha han esta ya se este ese necesito quiero dame da manda mandame envia enviame pasa pasame saca sacame genera generame
  por favor porfa please de aws the has is a give send i need get`)

const plainWords = (t: string): string[] =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

/**
 * ¿Trae el código que da AWS? Es base64 de «state=…&code=…» (awscli, customizations/login/utils.py): se mira por dentro
 * para no confundirlo con un archivo, un correo o un hash.
 */
export function hasAwsCode(text: string): boolean {
  return !!awsCodeIn(text)
}

/** El código que da AWS dentro de un mensaje. */
export function awsCodeIn(text: string): string | undefined {
  return (text.match(/[A-Za-z0-9+/_-]{24,}={0,2}/g) ?? []).find((m) => {
    try {
      const inside = atob(m.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''))
      return /(^|&)state=/.test(inside) && /(^|&)code=/.test(inside)
    } catch {
      return false
    }
  })
}

/**
 * ¿Este mensaje pide conectar la cuenta de AWS, y nada más? En la nube no puede ir por la consulta rápida, que tiene
 * prohibido instalar y ejecutar: Vera pidió «necesito tener conexion con mi cuenta de AWS a traves de aws login» y
 * volvió a recibir los comandos (24 dic 2026). Como empieza sin visto bueno, tienen que encajar todas sus palabras: con
 * una sola de fuera («…y apaga las instancias», «el acceso de Juan», «con S3», «no quiero…») va por la vía de siempre.
 */
export function wantsAwsLogin(text: string, awsPending = false): boolean {
  if (text.length > 200) return false
  const w = plainWords(text.replace(/amazon web services/gi, 'aws'))
  if (awsPending && w.some((x) => LINK.has(x)) && w.some((x) => RENEW.has(x)) && w.every((x) => LINK.has(x) || RENEW.has(x) || AROUND_LINK.has(x))) return true
  const connects = w.some((x) => CONNECT.has(x)) || /\b(log|sign) (me )?in/i.test(text)
  return w.includes('aws') && connects && w.every((x) => CONNECT.has(x) || AROUND.has(x))
}

/** Para la consulta rápida, que solo mira: si hace falta un programa o ejecutar algo, lo pasa a una tarea que puede. */
export function cloudQuickLines(opts: { cloud: boolean; terminal: boolean }): string[] {
  if (!opts.cloud || !opts.terminal) return []
  return [
    '- Si el usuario pide conectar, iniciar sesión, instalar o ejecutar algo, o falta un programa («command not found»), no le des los pasos ni los comandos a él: en kywai cloud lo hace el equipo en su terminal. Responde solo «ACTUAR:» y qué hay que hacer.'
  ]
}
