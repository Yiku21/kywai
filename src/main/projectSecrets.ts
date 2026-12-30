// Secretos de cada proyecto (pestaña «Secretos»): claves de API, tokens y contraseñas que los agentes pueden USAR
// pero no LEER. Se guardan cifrados en la carpeta de datos de este equipo (nunca en la carpeta del proyecto, ni en
// config.json, ni en git). A la interfaz solo llegan el nombre y la nota, nunca el valor: ni por IPC, ni por el
// acceso web, ni por la API móvil. A las tareas les llegan como variables de entorno del programa del agente, y todo
// lo que el agente devuelve (respuesta, pasos, errores) pasa por redactSecrets(), que tapa cualquier valor guardado.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { ProjectSecretInfo, ProjectSecretInput } from '@shared/types'
import { tr } from '@shared/i18n'
import { cannotEncryptError, type KeyCipher } from './secrets'
import { applyMasks, reportSecretMasks, scanMasksStreaming, type SecretStreamRedactor } from './agents/secretScope'

export const MAX_SECRETS = 50
export const MAX_SECRET_VALUE = 8 * 1024
export const MAX_SECRET_NOTE = 200
/** Valores más cortos que esto no se tapan en el texto (taparían palabras normales), así que no se admiten. */
export const MIN_SECRET_VALUE = 4

/** Nombre de variable de entorno: mayúsculas, números y _, empezando por letra. */
export const SECRET_NAME_RE = /^[A-Z][A-Z0-9_]{0,63}$/

/**
 * Variables que no se pueden pisar: las del sistema y las que kywai usa para lanzar a los agentes (cuenta, cuota,
 * configuración). Un secreto con ese nombre cambiaría cómo arranca el programa, no solo lo que lee.
 */
const RESERVED = new Set([
  'PATH', 'HOME', 'USER', 'USERNAME', 'SHELL', 'PWD', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'TERM', 'NODE_OPTIONS',
  'NODE_PATH', 'NO_COLOR', 'FORCE_COLOR', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'SYSTEMROOT', 'COMSPEC',
  'PATHEXT', 'DYLD_INSERT_LIBRARIES', 'LD_PRELOAD', 'LD_LIBRARY_PATH', 'PYTHONPATH', 'PYTHONHOME',
  'CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'GEMINI_CLI_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'ELECTRON_RUN_AS_NODE'
])
const RESERVED_PREFIX = /^(?:KYWAI_|COWORK_|AICOWORK_|ELECTRON_|NPM_CONFIG_)/

/** El nombre limpio (en mayúsculas, espacios y guiones a _) o un error en español. */
export function cleanSecretName(raw: unknown): string {
  const name = (typeof raw === 'string' ? raw : '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_')
  if (!SECRET_NAME_RE.test(name)) throw new Error(tr('El nombre solo puede llevar letras sin acentos, números y _, y empezar por una letra (por ejemplo GHL_PIT)'))
  if (RESERVED.has(name) || RESERVED_PREFIX.test(name)) throw new Error(tr('{name} es un nombre reservado: elige otro', { name }))
  return name
}

/**
 * La web de un secreto, tal como se guarda: solo el nombre del servidor en minúsculas («api.openai.com», con su puerto
 * si lo lleva). Acepta que se pegue la dirección entera. Vacío si no hay; error si no es un nombre de servidor.
 */
export function cleanSecretHost(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!text) return ''
  const host = text.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0].replace(/^[^@]*@/, '')
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/.test(host)) throw new Error(tr('Pon solo la web, por ejemplo api.openai.com'))
  return host
}

interface Stored {
  value: string
  encrypted: boolean
  note?: string
  host?: string
  /** «Todas las tareas»: va al entorno de cada tarea aunque no lo nombre (ver secretosDeTarea.ts). */
  always?: boolean
  updatedAt: number
}

type Data = Record<string, Record<string, Stored>>

/** Lo que se tapa: cada valor y sus formas escapadas (JSON y URL), de más largo a más corto. */
interface Mask {
  needle: string
  name: string
}

export class ProjectSecrets {
  private masks: Mask[] = []
  private loaded = false

  constructor(
    private readonly file: string,
    private readonly cipher: KeyCipher
  ) {}

  private read(): Data {
    try {
      const data = JSON.parse(readFileSync(this.file, 'utf8')) as Data
      return data && typeof data === 'object' ? data : {}
    } catch {
      return {}
    }
  }

  private write(data: Data): void {
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, this.file)
    this.refresh(data)
  }

  private open(s: Stored): string | null {
    if (!s || typeof s.value !== 'string') return null
    return s.encrypted ? this.cipher.decrypt(s.value) : s.value
  }

  /** Vuelve a montar la lista de lo que se tapa (todos los proyectos: un valor no se enseña en ningún sitio). */
  private refresh(data = this.read()): void {
    const masks: Mask[] = []
    for (const project of Object.values(data)) {
      for (const [name, s] of Object.entries(project ?? {})) {
        const value = this.open(s)
        if (!value || value.length < MIN_SECRET_VALUE) continue
        const forms = new Set([value, JSON.stringify(value).slice(1, -1), encodeURIComponent(value)])
        for (const needle of forms) if (needle.length >= MIN_SECRET_VALUE) masks.push({ needle, name })
      }
    }
    masks.sort((a, b) => b.needle.length - a.needle.length)
    this.masks = masks
    this.loaded = true
  }

  /** Nombre, nota y fecha de los secretos de un proyecto. Nunca el valor. */
  list(projectId: string): ProjectSecretInfo[] {
    const project = this.read()[projectId] ?? {}
    return Object.entries(project)
      .map(([name, s]) => ({ name, ...(s.note ? { note: s.note } : {}), ...(s.host ? { host: s.host } : {}), ...(s.always && !s.host ? { always: true } : {}), updatedAt: s.updatedAt ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  /**
   * Crea o cambia un secreto. Sin `value` (o vacío) al cambiar uno que ya existe, solo se cambia la nota o el nombre
   * (`previous`): así se puede renombrar sin volver a pegar la clave.
   */
  set(projectId: string, input: ProjectSecretInput): ProjectSecretInfo[] {
    const name = cleanSecretName(input.name)
    const previous = input.previous ? cleanSecretName(input.previous) : name
    const note = typeof input.note === 'string' ? input.note.replace(/\s+/g, ' ').trim().slice(0, MAX_SECRET_NOTE) : ''
    const raw = typeof input.value === 'string' ? input.value.replace(/\r\n/g, '\n') : ''
    // Lo pegado suele traer un salto de línea o espacios de más al final; dentro se respeta (un JSON de credenciales).
    const value = raw.includes('\n') && raw.trim().includes('\n') ? raw.replace(/^\s+|\s+$/g, '') : raw.trim()
    if (value.includes('\0')) throw new Error(tr('El valor no puede llevar caracteres nulos'))
    if (value.length > MAX_SECRET_VALUE) throw new Error(tr('El valor es demasiado largo (máximo 8 KB)'))
    if (value && value.length < MIN_SECRET_VALUE) throw new Error(tr('El valor es demasiado corto (mínimo {n} caracteres)', { n: MIN_SECRET_VALUE }))
    const data = this.read()
    const project = (data[projectId] ??= {})
    const old = project[previous]
    if (!value && !old) throw new Error(tr('Pega el valor del secreto'))
    if (name !== previous && project[name]) throw new Error(tr('Ya hay un secreto llamado {name}', { name }))
    if (!old && Object.keys(project).length >= MAX_SECRETS) throw new Error(tr('Máximo {n} secretos por proyecto', { n: MAX_SECRETS }))
    let stored: Stored
    if (value) {
      if (!this.cipher.available()) throw cannotEncryptError()
      stored = { value: this.cipher.encrypt(value), encrypted: true, updatedAt: Date.now() }
    } else {
      stored = { value: old!.value, encrypted: old!.encrypted, updatedAt: old!.updatedAt }
    }
    if (note) stored.note = note
    // La web a la que va: sin el campo se queda la que tenía; vacío la quita.
    const host = input.host === undefined ? old?.host : cleanSecretHost(input.host)
    if (host) stored.host = host
    // «Todas las tareas»: sin el campo se queda como estaba. Uno «Solo para esta web» no va a ninguna.
    const always = typeof input.always === 'boolean' ? input.always : !!old?.always
    if (always && !host) stored.always = true
    if (name !== previous) delete project[previous]
    project[name] = stored
    this.write(data)
    return this.list(projectId)
  }

  remove(projectId: string, rawName: unknown): ProjectSecretInfo[] {
    const name = cleanSecretName(rawName)
    const data = this.read()
    if (data[projectId]) {
      delete data[projectId][name]
      if (!Object.keys(data[projectId]).length) delete data[projectId]
      this.write(data)
    }
    return this.list(projectId)
  }

  /** Al eliminar un proyecto, sus secretos se van con él. */
  forgetProject(projectId: string): void {
    const data = this.read()
    if (!data[projectId]) return
    delete data[projectId]
    this.write(data)
  }

  /**
   * Las variables de entorno que recibe una tarea del proyecto (solo las que se pueden descifrar). Las que son solo
   * para una web no van: el agente no las ve nunca (ver bound).
   */
  env(projectId: string): Record<string, string> {
    const out: Record<string, string> = {}
    for (const [name, s] of Object.entries(this.read()[projectId] ?? {})) {
      if (s.host) continue
      const value = this.open(s)
      if (value) out[name] = value
    }
    // Lo cifrado con un sistema anterior (el llavero del Mac) se vuelve a cifrar con el actual.
    this.reseal()
    return out
  }

  /** Los marcados «Todas las tareas» (los demás solo van a las tareas que los nombran: secretosDeTarea.ts). */
  alwaysNames(projectId: string): string[] {
    return Object.entries(this.read()[projectId] ?? {})
      .filter(([, s]) => s.always && !s.host)
      .map(([name]) => name)
  }

  /** Los secretos que son solo para una web: su valor y su web. Solo los usa kywai (coworkMcp: peticion_api). */
  bound(projectId: string): Record<string, { value: string; host: string }> {
    const out: Record<string, { value: string; host: string }> = {}
    for (const [name, s] of Object.entries(this.read()[projectId] ?? {})) {
      if (!s.host) continue
      const value = this.open(s)
      if (value) out[name] = { value, host: s.host }
    }
    return out
  }

  private reseal(): void {
    if (!this.cipher.available()) return
    const data = this.read()
    let changed = false
    for (const project of Object.values(data)) {
      for (const s of Object.values(project)) {
        // Lo guardado sin cifrar (versiones anteriores, en un Linux sin llavero) se cifra.
        if (s.encrypted) continue
        const plain = s.value
        s.value = this.cipher.encrypt(plain)
        s.encrypted = true
        changed = true
      }
    }
    if (changed) {
      try {
        this.write(data)
      } catch {
        /* se reintenta la próxima vez */
      }
    }
  }

  /** Tapa en un texto cualquier valor guardado (de cualquier proyecto) con «[secreto NOMBRE]». */
  redact(text: string): string {
    if (!this.loaded) this.refresh()
    reportSecretMasks(this.masks)
    if (!text || !this.masks.length) return text
    return applyMasks(text, this.masks)
  }

  /** Redactor incremental para respuestas en streaming: tapa secretos incluso partidos entre trozos. */
  createStreamRedactor(): SecretStreamRedactor {
    let buf = ''
    return {
      push: (chunk: string): string => {
        if (!chunk) return ''
        if (!this.loaded) this.refresh()
        buf += chunk
        const scanned = scanMasksStreaming(buf, this.masks)
        buf = scanned.rest
        return scanned.emitted
      },
      flush: (): string => {
        if (!this.loaded) this.refresh()
        const out = applyMasks(buf, this.masks)
        buf = ''
        return out
      }
    }
  }
}

/** Lo que se le dice al agente en cada encargo: qué variables tiene y cómo tratarlas. */
export function secretsPromptNote(names: string[], bound: Record<string, string> = {}, left: string[] = []): string {
  const only = Object.entries(bound)
  if (!names.length && !only.length && !left.length) return ['', '## Secretos del proyecto', MISSING_SECRET_LINE].join('\n')
  if (!names.length) return ['', '## Secretos del proyecto', ...leftLines(left), ...boundLines(only), MISSING_SECRET_LINE].join('\n')
  return [
    '',
    '## Secretos del proyecto',
    `Tienes estas variables de entorno con claves y tokens que el usuario guardó en la pestaña «Secretos»: ${names.map((n) => `$${n}`).join(', ')}.`,
    'Úsalas por su nombre en las órdenes y en el código (por ejemplo `curl -H "Authorization: Bearer $NOMBRE"`, `process.env.NOMBRE`, `os.environ["NOMBRE"]`).',
    'Nunca escribas su valor: ni en la respuesta, ni en archivos del proyecto, ni en registros, ni con echo/print/env para comprobarlas. Si un archivo necesita la clave, que la lea del entorno al ejecutarse.',
    'Para escribir uno en un campo del navegador de kywai, pon {{secreto:NOMBRE}} en el texto de navegador_escribir: se cambia por el valor al escribir.',
    ...leftLines(left),
    ...boundLines(only),
    MISSING_SECRET_LINE
  ].join('\n')
}

/** Los que el proyecto tiene pero esta tarea no recibe (no los nombra ni los usa el código: secretosDeTarea.ts). */
function leftLines(left: string[]): string[] {
  if (!left.length) return []
  return [`El proyecto tiene además estos secretos, que esta tarea no recibe porque no los necesita: ${left.join(', ')}. Si de verdad te hace falta uno, termina tu respuesta con la línea «SECRETO: NOMBRE — para qué»: como ya está guardado, kywai te retoma al momento con él en tu entorno (no se le vuelve a pedir al usuario).`]
}

/**
 * Qué hacer si falta una clave (15 dic 2026): nunca pedirla en el chat ni mandar al usuario a crearla a mano; kywai
 * le enseña un cuadro para escribirla y la guarda en los Secretos (pedirSecreto.ts).
 */
export const MISSING_SECRET_LINE =
  'Si te falta una clave de API, un token, una contraseña o cualquier otro dato que dé acceso a algo del usuario (cadena de conexión, cabecera, usuario y host de una base de datos, dirección con clave), nunca la pidas en el chat ni mandes al usuario a crearla a mano: llama a la herramienta pedir_secreto de kywai (nombre en MAYÚSCULAS, para qué y la página https donde se saca) si la tienes, o termina tu respuesta con la línea «SECRETO: NOMBRE — para qué sirve y la página https donde se saca». Con la página, el usuario tiene un botón para abrirla, iniciar sesión y copiarla. kywai le enseña al usuario un cuadro para escribirla, la guarda cifrada en los Secretos del proyecto y te retoma en esta misma sesión con ella en tu entorno como $NOMBRE. Si son varios datos, pide todos, uno detrás de otro. Un servidor MCP lo conectas tú con conectar_mcp; no mandes al usuario a Ajustes, a la pestaña «Secretos» ni a «/secreto».'

/** Los que son solo para una web: no están en el entorno; se usan con peticion_api y {{secreto:NOMBRE}}. */
function boundLines(only: [string, string][]): string[] {
  if (!only.length) return []
  return [
    `Estos secretos son solo para una web y no están en tu entorno: ${only.map(([n, h]) => `${n} (solo ${h})`).join(', ')}.`,
    'Para usarlos, llama a la herramienta peticion_api de kywai con {{secreto:NOMBRE}} en la dirección, las cabeceras o el cuerpo (por ejemplo la cabecera «Authorization: Bearer {{secreto:NOMBRE}}»): kywai pone el valor solo si la petición va a esa web, por https, y nunca lo ves. En el navegador de kywai también puedes escribirlos con navegador_escribir, solo en páginas de esa web.'
  ]
}
