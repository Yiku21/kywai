// Asistente de configuración: detecta e instala los programas de cada agente, recarga el PATH y abre
// el inicio de sesión oficial de cada CLI. Nunca pide ni guarda contraseñas: cada CLI inicia sesión en
// su propia ventana (normalmente en el navegador). La única credencial que se escribe es la clave de API
// de Gemini, si el usuario la introduce, en el archivo donde la lee el propio Gemini CLI.
import { CLAUDE_MIN_VERSION, olderThan } from '@shared/claudeVersion'
import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os, { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import type { AgentConfig, SetupAuth, SetupInstallResult, SetupTool, SetupToolId } from '@shared/types'
import { emit } from './events'
import { runJob } from './longJob'
import { getConfig, saveConfig } from './config'
import { catalogEntry } from '@shared/agentCatalog'
import { deviceKey, withDeviceKey } from '@shared/agentKeys'
import { withoutEndpoint } from './agentEndpoint'
import { forgetProviders, keepProviders } from './agentProviders'
import { clearProviderPauses } from './agents/providerReserve'
import { agentKey, keys } from './keys'
import { TOKEN_LIFE_MS, endOfLogin } from './sesionPorCaducar'
import { lmsPath } from './agents/lmstudio'
import { readColibriSetup } from './agents/colibri'
import { airllmInstallCommand, airllmInstalled, writeAirllmServer } from './airllm'
import { strataInstallCommand, strataInstalled } from './strata'
import { isGeminiKey } from './agents/gemini'
import { asAdmin, detectPackageManager, findTerminal, LINUX_PACKAGES, nodeInstall, packageInstall, terminalArgs, which, withUserNpmPrefix, type LinuxPackageManager } from './linuxDesktop'
import { tr } from '@shared/i18n'
import { paqueteDe, type Pendiente } from './agentesAlDia'
import { platformOf } from '@shared/loginGuide'
import { writeLoginScript } from './loginScript'
import { accountDirOf, accountLaunch, prepareAccountDir, type AccountLaunch } from './agents/accounts'
import { isAccountProvider } from '@shared/accounts'
import { macLmStudioInstall, macNodeBin, macNodeInstall, macOllamaInstall, macPythonInstall, macUserBin, macUserPython } from './macTools'

const IS_WIN = process.platform === 'win32'
const IS_MAC = process.platform === 'darwin'
const IS_LINUX = process.platform === 'linux'
/** Mac con Apple silicon (también si kywai corre con Rosetta). LM Studio no tiene versión para los Mac Intel. */
const MAC_ARM = IS_MAC && (process.arch === 'arm64' || os.cpus().some((c) => /Apple/i.test(c.model)))
const HOME = homedir()

interface Output {
  code: number | null
  out: string
}

/**
 * Ejecuta una orden de consola (sin ventana) y devuelve su salida. `onLine` recibe cada línea. `account` cambia las
 * variables (la carpeta de sesión de una «otra cuenta»). Va con el vigilante común (longJob.ts): al pasarse del tiempo
 * se corta la orden con todo lo que lanzó (antes solo la consola: una instalación seguía sola por detrás).
 */
export async function sh(command: string, timeoutMs: number, onLine?: (line: string) => void, cwd?: string, account?: AccountLaunch | null): Promise<Output> {
  const env: NodeJS.ProcessEnv = account ? { ...process.env, ...account.env } : process.env
  if (account) for (const k of account.unsetEnv) if (!(k in account.env)) delete env[k]
  const r = await runJob(command, [], { shell: true, timeoutMs, onLine, cwd, env, keep: 20_000 })
  if (r.cut === 'timeout') return { code: null, out: tr('{out}\n(tiempo de espera agotado)', { out: r.out }) }
  return { code: r.code, out: r.out }
}

// ---------- PATH ----------

async function regValue(key: string, name: string): Promise<string> {
  const r = await sh(`reg query "${key}" /v ${name}`, 8000)
  const m = r.out.match(new RegExp(`${name}\\s+REG_(?:EXPAND_)?SZ\\s+(.*)`, 'i'))
  return m ? m[1].trim() : ''
}

const expandWin = (s: string): string => s.replace(/%([^%]+)%/g, (all, v: string) => process.env[v] ?? all)

/**
 * Vuelve a leer el PATH del sistema. Hace falta tras instalar algo (el proceso conserva el PATH con el
 * que arrancó) y en macOS siempre: una app abierta desde Finder no hereda el PATH de la terminal.
 */
export async function refreshPath(): Promise<void> {
  const found: string[] = []
  if (IS_WIN) {
    const machine = await regValue('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment', 'Path')
    const user = await regValue('HKCU\\Environment', 'Path')
    found.push(...expandWin(`${machine};${user}`).split(';'))
    const appData = process.env.APPDATA
    const local = process.env.LOCALAPPDATA
    found.push(join(HOME, '.local', 'bin'), join(HOME, '.lmstudio', 'bin'))
    if (appData) found.push(join(appData, 'npm'))
    if (local) found.push(join(local, 'hermes', 'bin'), join(local, 'Programs', 'Ollama'))
  } else {
    const shell = process.env.SHELL || (IS_MAC ? '/bin/zsh' : '/bin/bash')
    const r = await sh(`${shell} -ilc 'printf "__PATH__%s__PATH__" "$PATH"'`, 10000)
    const m = r.out.match(/__PATH__(.*?)__PATH__/)
    if (m) found.push(...m[1].split(':'))
    found.push('/opt/homebrew/bin', '/usr/local/bin', join(HOME, '.local', 'bin'), join(HOME, '.lmstudio', 'bin'), join(HOME, '.npm-global', 'bin'))
  }
  // En Mac, lo que kywai instala sin Homebrew (Node.js, Python 3.12, ffmpeg, ollama…) va delante: si no, «python3»
  // sería el 3.9 de macOS (o la ventana que pide las herramientas de desarrollo).
  const first = IS_MAC ? [macNodeBin(HOME), macUserBin(HOME)].filter((d) => existsSync(d)) : []
  const current = [...first, ...(process.env.PATH ?? '').split(delimiter).filter((p) => !first.includes(p))]
  const seen = new Set(current.map((p) => (IS_WIN ? p.toLowerCase() : p)))
  for (const p of found) {
    const dir = p.trim()
    const key = IS_WIN ? dir.toLowerCase() : dir
    if (dir && !seen.has(key) && existsSync(dir)) {
      seen.add(key)
      current.push(dir)
    }
  }
  process.env.PATH = current.filter(Boolean).join(delimiter)
}

// ---------- Programas ----------

interface InstallContext {
  brew: boolean
  winget: boolean
  node: boolean
  /** Linux: gestor de paquetes de la distribución, si se puede usar como administrador (con pkexec). */
  linuxPm: LinuxPackageManager | null
}

interface ToolDef {
  label: string
  /** Orden que imprime la versión (vacío: se comprueba de otra forma). */
  version: string
  url: string
  /** Orden de instalación en esta plataforma, o null si hay que descargarlo a mano. */
  install(ctx: InstallContext): { cmd: string; needs?: SetupToolId; timeoutMs?: number } | null
  /** Inicio de sesión interactivo (se abre en una terminal). */
  login?: string
}

/** La descarga del modelo de Colibri puede llevar horas: si se corta, volver a instalar la reanuda. */
const COLIBRI_INSTALL_TIMEOUT_MS = 6 * 60 * 60 * 1000
const COLIBRI_REPO = 'https://github.com/JustVugg/colibri'

/** Baja (o actualiza) Colibri en ~/colibri y ejecuta su instalación sin preguntas. */
export function colibriInstallCommand(brew: boolean, platform: NodeJS.Platform = process.platform): string {
  const flags = '--yes --background --no-browser'
  if (platform === 'win32') {
    // Sin depender de git: el zip del repositorio. Sin compilador, la instalación baja el motor ya hecho.
    return ps(
      [
        "$ErrorActionPreference='Stop'",
        "$d=Join-Path $env:USERPROFILE 'colibri'",
        `if (!(Test-Path (Join-Path $d 'c\\coli'))) { $z=Join-Path $env:TEMP 'colibri.zip'; Invoke-WebRequest '${COLIBRI_REPO}/archive/refs/heads/main.zip' -OutFile $z; Expand-Archive $z $env:TEMP -Force; Move-Item (Join-Path $env:TEMP 'colibri-main') $d; Remove-Item $z }`,
        `python (Join-Path $d 'c\\coli') setup ${flags}`
      ].join('; ')
    )
  }
  // En Mac: OpenMP para compilar el motor con varios hilos y un Python 3.10 o más nuevo (el de macOS es el 3.9).
  // Sin Homebrew, la instalación baja el motor ya hecho. start-here.sh busca él mismo el Python que sirve.
  const mac =
    platform === 'darwin' && brew
      ? "brew list libomp >/dev/null 2>&1 || brew install libomp; python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null || brew install python; "
      : ''
  return (
    `${mac}if [ -d "$HOME/colibri/.git" ]; then git -C "$HOME/colibri" pull --ff-only || true; ` +
    `else git clone --depth 1 ${COLIBRI_REPO}.git "$HOME/colibri"; fi && sh "$HOME/colibri/start-here.sh" ${flags}`
  )
}

const ps = (script: string): string => `powershell -NoProfile -ExecutionPolicy Bypass -Command "${script}"`
const winget = (id: string): string =>
  `winget install -e --id ${id} --accept-package-agreements --accept-source-agreements --disable-interactivity`

type FixedToolId = Exclude<SetupToolId, `cli:${string}` | `account:${string}`>

const TOOLS: Record<FixedToolId, ToolDef> = {
  python: {
    label: 'Python',
    version: IS_WIN ? 'python --version' : IS_MAC ? `"${macUserPython(HOME)}" --version 2>/dev/null || python3 --version` : 'python3 --version',
    url: 'https://www.python.org/downloads/',
    install: ({ brew, winget: wg, linuxPm }) =>
      IS_WIN
        ? wg
          ? { cmd: winget('Python.Python.3.12') }
          : null
        : linuxPm
          ? { cmd: asAdmin(packageInstall(linuxPm, LINUX_PACKAGES.python[linuxPm])) }
          : brew
            ? { cmd: 'brew install python' }
            : IS_MAC
              ? { cmd: macPythonInstall() }
              : null
  },
  uv: {
    label: 'uv',
    version: 'uv --version',
    url: 'https://docs.astral.sh/uv/getting-started/installation/',
    // Instalador oficial de Astral: deja uv y uvx en ~/.local/bin (o %USERPROFILE%\.local\bin), sin administrador.
    // Hace falta para los servidores MCP de Python que se lanzan con uvx (Fetch, Git, Time…).
    install: () => ({ cmd: IS_WIN ? ps('irm https://astral.sh/uv/install.ps1 | iex') : 'curl -LsSf https://astral.sh/uv/install.sh | sh' })
  },
  node: {
    label: 'Node.js',
    version: 'node --version',
    url: 'https://nodejs.org/',
    install: ({ brew, winget: wg, linuxPm }) =>
      IS_WIN ? (wg ? { cmd: winget('OpenJS.NodeJS.LTS') } : null) : linuxPm ? { cmd: asAdmin(nodeInstall(linuxPm)) } : brew ? { cmd: 'brew install node' } : IS_MAC ? { cmd: macNodeInstall() } : null
  },
  brew: {
    label: 'Homebrew',
    version: 'brew --version',
    url: 'https://brew.sh/',
    // Opcional: sin él, kywai baja los programas oficiales ya hechos (macTools.ts). Su instalador pide la contraseña del
    // Mac, así que si alguien lo quiere se instala a mano desde brew.sh. El asistente solo lo enseña si ya está.
    install: () => null
  },
  claude: {
    label: 'Claude Code',
    version: 'claude --version',
    url: 'https://docs.anthropic.com/claude-code',
    install: () => ({ cmd: IS_WIN ? ps('irm https://claude.ai/install.ps1 | iex') : 'curl -fsSL https://claude.ai/install.sh | bash' }),
    login: 'claude auth login'
  },
  codex: {
    label: 'Codex CLI',
    version: 'codex --version',
    url: 'https://github.com/openai/codex',
    // Instalador oficial de OpenAI: binario propio en ~/.local/bin (no necesita Node.js ni permisos de administrador).
    install: () => ({
      cmd: IS_WIN
        ? ps("$env:CODEX_NON_INTERACTIVE='1'; irm https://chatgpt.com/codex/install.ps1 | iex")
        : 'curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh'
    }),
    login: 'codex login'
  },
  gemini: {
    label: 'Gemini CLI',
    version: 'gemini --version',
    url: 'https://github.com/google-gemini/gemini-cli',
    install: ({ brew }) => (IS_MAC && brew ? { cmd: 'brew install gemini-cli' } : { cmd: 'npm install -g @google/gemini-cli', needs: 'node' }),
    // Abre Gemini: la primera vez pregunta cómo iniciar sesión (cuenta de Google o clave de API).
    login: 'gemini'
  },
  hermes: {
    label: 'Hermes Agent',
    version: 'hermes --version',
    url: 'https://github.com/NousResearch/hermes-agent',
    install: () => ({
      cmd: IS_WIN
        ? ps('& ([scriptblock]::Create((irm https://hermes-agent.nousresearch.com/install.ps1))) -NonInteractive')
        : 'curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash -s -- --skip-setup'
    }),
    // Asistente de Hermes: elegir proveedor y modelo (p. ej. OmniRoute o una cuenta propia).
    login: 'hermes setup'
  },
  muse: {
    label: 'Muse Code',
    version: 'muse --version',
    url: 'https://dev.meta.ai/docs/muse-code',
    // Instalador oficial de Meta: binario propio en ~/.local/bin (no necesita Node.js). Con bash: usa «set -o pipefail»,
    // que el sh de Linux (dash) no entiende y la instalación fallaba.
    install: () => ({ cmd: IS_WIN ? ps('irm https://dev.meta.ai/install.ps1 | iex') : 'curl -fsSL https://dev.meta.ai/install.sh | bash' }),
    // La primera vez pide iniciar sesión con el navegador (la suscripción de Muse Code); después, /login.
    login: 'muse'
  },
  lmstudio: {
    label: 'LM Studio',
    version: '',
    url: 'https://lmstudio.ai/',
    // Su CLI `lms` (lo que usa kywai) aparece la primera vez que se abre la app: se abre y se espera a que esté.
    install: ({ brew, winget: wg }) =>
      IS_WIN
        ? wg
          ? {
              cmd: `${winget('ElementLabs.LMStudio')} && ${ps("$e=Join-Path $env:LOCALAPPDATA 'Programs\\LM Studio\\LM Studio.exe'; if (Test-Path $e) { Start-Process $e }; $l=Join-Path $env:USERPROFILE '.lmstudio\\bin\\lms.exe'; for ($i=0; $i -lt 60 -and !(Test-Path $l); $i++) { Start-Sleep 2 }")}`
            }
          : null
        : brew
          ? { cmd: 'brew install --cask lm-studio && open -a "LM Studio" && for i in $(seq 60); do [ -x "$HOME/.lmstudio/bin/lms" ] && break; sleep 2; done' }
          : IS_MAC && MAC_ARM
            ? { cmd: macLmStudioInstall() }
            : null
  },
  ollama: {
    label: 'Ollama',
    version: 'ollama --version',
    url: 'https://ollama.com/download',
    // En Linux, el instalador oficial (deja Ollama como servicio del sistema; pide la contraseña con pkexec).
    install: ({ brew, winget: wg, linuxPm }) =>
      IS_WIN
        ? wg
          ? { cmd: winget('Ollama.Ollama') }
          : null
        : linuxPm
          ? { cmd: asAdmin('curl -fsSL https://ollama.com/install.sh | sh') }
          : brew
            ? { cmd: 'brew install ollama && brew services start ollama' }
            : IS_MAC
              ? { cmd: macOllamaInstall() }
              : null
  },
  colibri: {
    label: 'Colibri',
    version: '',
    url: 'https://github.com/JustVugg/colibri#quick-start',
    // Su propia instalación («coli setup --yes»): mira la RAM, el disco y la GPU, elige el modelo recomendado para
    // este equipo, prepara el motor (lo compila o baja el ya hecho), descarga el modelo (de 19 GB en adelante, se
    // reanuda si se corta) y lo deja encendido en segundo plano, sin abrir el navegador. Se queda en ~/colibri.
    install: ({ brew }) => ({ cmd: colibriInstallCommand(brew), needs: 'python', timeoutMs: COLIBRI_INSTALL_TIMEOUT_MS })
  },
  airllm: {
    label: 'AirLLM',
    version: '',
    url: 'https://github.com/lyogavin/airllm',
    // Su entorno de Python en ~/airllm y el servidor que le pone kywai (airllm.ts), que queda encendido. Con PyTorch
    // la descarga es grande: hasta 1 h. El modelo se baja después, la primera vez que se le pide algo.
    install: () => {
      writeAirllmServer()
      return { cmd: airllmInstallCommand(), needs: 'python', timeoutMs: 60 * 60 * 1000 }
    }
  },
  strata: {
    label: 'Strata',
    version: '',
    url: 'https://github.com/Niko1221/Strata',
    // Su instalador oficial y «strata launch» sin pantallas (strata.ts): la primera vez baja el motor de la tarjeta
    // gráfica y un modelo Qwen de varios GB, así que puede tardar. Si ya responde, no toca nada.
    install: () => ({ cmd: strataInstallCommand(), timeoutMs: 3 * 60 * 60 * 1000 })
  },
  skillspector: {
    label: 'SkillSpector',
    version: 'skillspector --version',
    url: 'https://github.com/NVIDIA/SkillSpector#installation',
    // Escáner de seguridad de NVIDIA (Apache-2.0) que revisa cada habilidad o plugin antes de que llegue a los agentes
    // (skillScan.ts). Con uv, en su propio entorno de Python 3.13 (uv lo baja si no está) y en una versión fija.
    install: () => ({ cmd: `uv tool install --force --python 3.13 "git+https://github.com/NVIDIA/skillspector.git@${SKILLSPECTOR_COMMIT}"`, needs: 'uv', timeoutMs: 15 * 60 * 1000 })
  },
  omniroute: {
    label: 'OmniRoute',
    version: 'omniroute --version',
    url: 'https://github.com/diegosouzapw/OmniRoute#quick-start',
    // La pasarela de modelos para Hermes (omniroute.ts): la instala «Instalar y preparar OmniRoute» de «Configura
    // Hermes», en una versión fija. Pide Node.js 22.22 o 24 (lo comprueba prepareOmniRoute antes).
    install: () => ({ cmd: `npm install -g --no-audit --no-fund omniroute@${OMNIROUTE_VERSION}`, needs: 'node', timeoutMs: 15 * 60 * 1000 })
  },
  agentbrowser: {
    label: 'agent-browser',
    version: 'agent-browser --version',
    url: 'https://github.com/vercel-labs/agent-browser#installation',
    // El navegador de los agentes por defecto (agentBrowser.ts): un programa de consola (Rust, Apache-2.0) que maneja Chrome
    // y devuelve la página como una lista de elementos con un código para cada uno. Versión fija; pide Node.js 22 o más.
    install: () => ({ cmd: `npm install -g --no-audit --no-fund agent-browser@${AGENT_BROWSER_VERSION}`, needs: 'node', timeoutMs: 10 * 60 * 1000 })
  },
  blood: {
    label: 'Blood Browser',
    version: 'blood-browser --version',
    url: 'https://github.com/context-dot-dev/blood-browser#install',
    // El navegador por defecto de los agentes para webs públicas (blood.ts). Programa ya hecho para Linux, Mac con chip de
    // Apple y Windows x64; en los demás equipos queda Obscura.
    install: () => {
      const cmd = bloodInstallCommand()
      return cmd ? { cmd } : null
    }
  },
  obscura: {
    label: 'Obscura',
    version: 'obscura --version',
    url: 'https://github.com/h4ckf0r0day/obscura#install',
    // Navegador sin ventana para agentes (servidor MCP «obscura mcp» de Extensiones): unos 35 MB de memoria frente a
    // los más de 200 de Chrome. Programa ya hecho para Mac, Linux y Windows (x64).
    install: () => {
      const cmd = obscuraInstallCommand()
      return cmd ? { cmd } : null
    }
  }
}

/** La versión de SkillSpector que se instala (v2.12.0, revisada con kywai el 17 nov 2026). */
export const SKILLSPECTOR_COMMIT = 'a09091e0ebf6c96ff327457529d7b0d372125884'

/** La versión de OmniRoute que se instala (revisada con kywai el 21 nov 2026; la misma en omniroute.ts). */
export const OMNIROUTE_VERSION = '3.8.54'

/** La versión de agent-browser que se instala (v0.45.0, revisada con kywai el 27 nov 2026; la misma que lleva la imagen de kywai Cloud). */
export const AGENT_BROWSER_VERSION = '0.45.0'

/** La versión de Obscura que se instala (revisada con kywai el 21 dic 2026; la misma que lleva la imagen de kywai Cloud). */
export const OBSCURA_VERSION = '0.2.9'
/** Huella (sha256) de cada archivo de esa versión: si lo descargado no coincide, no se instala. Cámbialas con la versión. */
export const OBSCURA_SHA256: Record<string, string> = {
  'obscura-aarch64-linux.tar.gz': 'ef709abd0ebe8f1c777c8bf6b143420a9469a4982e3426f3eb626adcf029a527',
  'obscura-aarch64-macos.tar.gz': '4b3dbc9326c935954c6e7f7f119d5e0919b7e9c8647e713f415b87bd036813ca',
  'obscura-x86_64-linux.tar.gz': 'c96b3997f6a9993b113d3f680d4c0799583dace51bc6329803b34d9ec9c71b25',
  'obscura-x86_64-macos.tar.gz': '0d5a69b6a6cdecb3632df354962fe539f51640b8e0b8f79476a9134ceab817ef',
  'obscura-x86_64-windows.zip': '3f0b770e5eee4aa2f3de8c0fff871cab47f5ec3c315312f7659b420acc9554e9'
}
const OBSCURA_RELEASES = `https://github.com/h4ckf0r0day/obscura/releases/download/v${OBSCURA_VERSION}`

/**
 * Baja el programa oficial de Obscura (sin modo sigilo) sin administrador: en Mac y Linux, «obscura» y su ayudante
 * «obscura-worker» a ~/.local/bin; en Windows, a %LOCALAPPDATA%\Programs\obscura, que se añade al PATH del usuario.
 * Se baja a una carpeta temporal y se coloca al final: si la descarga se corta, el que ya hubiera sigue funcionando.
 * null donde no hay programa ya hecho (Windows de 32 bits o ARM).
 */
export function obscuraInstallCommand(platform: NodeJS.Platform = process.platform, arch: string = process.arch): string | null {
  if (platform === 'win32') {
    if (arch !== 'x64') return null
    const script = [
      "$ErrorActionPreference='Stop'",
      "$d=Join-Path $env:LOCALAPPDATA 'Programs\\obscura'",
      "$z=Join-Path $env:TEMP 'kywai-obscura.zip'",
      `Invoke-WebRequest -UseBasicParsing -Uri '${OBSCURA_RELEASES}/obscura-x86_64-windows.zip' -OutFile $z`,
      `if ((Get-FileHash -Algorithm SHA256 $z).Hash -ne '${OBSCURA_SHA256['obscura-x86_64-windows.zip']}') { Remove-Item -Force $z; throw 'La descarga de Obscura no coincide con su huella' }`,
      'New-Item -ItemType Directory -Force -Path $d | Out-Null',
      'Expand-Archive -Path $z -DestinationPath $d -Force',
      'Remove-Item -Force $z',
      "$p=[string][Environment]::GetEnvironmentVariable('Path','User'); if (-not (($p -split ';') -contains $d)) { [Environment]::SetEnvironmentVariable('Path', (($p.TrimEnd(';') + ';' + $d).TrimStart(';')), 'User') }",
      "& (Join-Path $d 'obscura.exe') --version"
    ].join('; ')
    return ps(script)
  }
  const sys = platform === 'darwin' ? 'macos' : platform === 'linux' ? 'linux' : null
  if (!sys) return null
  const asset = `obscura-${arch === 'arm64' ? 'aarch64' : 'x86_64'}-${sys}.tar.gz`
  const bin = '"$HOME/.local/bin'
  return [
    'mkdir -p "$HOME/.local/bin"',
    'T="$(mktemp -d)"',
    `curl -fL --retry 3 -o "$T/o.tgz" ${OBSCURA_RELEASES}/${asset}`,
    `echo "${OBSCURA_SHA256[asset]}  $T/o.tgz" | ${sys === 'macos' ? 'shasum -a 256 -c -' : 'sha256sum -c -'}`,
    'tar xzf "$T/o.tgz" -C "$T"',
    'chmod +x "$T/obscura" "$T/obscura-worker"',
    `mv -f "$T/obscura-worker" ${bin}/obscura-worker"`,
    `mv -f "$T/obscura" ${bin}/obscura"`,
    'rm -rf "$T"',
    `${bin}/obscura" --version`
  ].join(' && ')
}

/** La versión de Blood Browser que se instala (revisada con kywai el 27 dic 2026; la misma que lleva la imagen de kywai Cloud). */
export const BLOOD_VERSION = '0.1.11'
/** Huella (sha256) del paquete oficial de npm de cada sistema: si lo descargado no coincide, no se instala. Cámbialas con la versión. */
export const BLOOD_SHA256: Record<string, string> = {
  'linux-x64': 'bdd1e854fb8af4255fb8e0ca91551d80b7b5d2837b5b8281863ffc20c703b160',
  'linux-arm64': 'fa60c4470cff63c9d430deb1ccd35b53399a2c6d4036f4f784be587482c02b9e',
  'darwin-arm64': 'a6d390091cefb791b828b14a88a51b00e2db27ed15684e49c308ab8c015cb1e1',
  'win32-x64': '8f807cf350ecf096f00cbc62aae9efdc42b461fd1ca51f7db4101abb105c71ca'
}

/**
 * Baja el programa oficial de Blood Browser sin administrador y sin Node.js (el paquete de npm de cada sistema lleva solo el
 * programa): en Mac y Linux a ~/.local/bin; en Windows a %LOCALAPPDATA%\Programs\blood-browser, que se añade al PATH.
 * Se prueba antes de colocarlo: en un procesador sin AVX2 no arranca y no se instala. null donde no hay programa ya hecho
 * (Mac con Intel, Windows ARM).
 */
export function bloodInstallCommand(platform: NodeJS.Platform = process.platform, arch: string = process.arch): string | null {
  const key = `${platform}-${arch}`
  const hash = BLOOD_SHA256[key]
  if (!hash) return null
  const url = `https://registry.npmjs.org/@context-dot-dev/blood-browser-${key}/-/blood-browser-${key}-${BLOOD_VERSION}.tgz`
  if (platform === 'win32') {
    const script = [
      "$ErrorActionPreference='Stop'",
      "$d=Join-Path $env:LOCALAPPDATA 'Programs\\blood-browser'",
      "$t=Join-Path $env:TEMP 'kywai-blood'",
      'if (Test-Path $t) { Remove-Item -Recurse -Force $t }',
      'New-Item -ItemType Directory -Force -Path $t | Out-Null',
      "$z=Join-Path $t 'b.tgz'",
      `Invoke-WebRequest -UseBasicParsing -Uri '${url}' -OutFile $z`,
      `if ((Get-FileHash -Algorithm SHA256 $z).Hash -ne '${hash}') { Remove-Item -Recurse -Force $t; throw 'La descarga de Blood Browser no coincide con su huella' }`,
      "& (Join-Path $env:SystemRoot 'System32\\tar.exe') -xzf $z -C $t",
      "$e=Join-Path $t 'package\\bin\\blood-browser.exe'",
      '& $e --version',
      "if ($LASTEXITCODE -ne 0) { Remove-Item -Recurse -Force $t; throw 'Blood Browser no funciona en este equipo' }",
      'New-Item -ItemType Directory -Force -Path $d | Out-Null',
      "Copy-Item -Force $e (Join-Path $d 'blood-browser.exe')",
      'Remove-Item -Recurse -Force $t',
      "$p=[string][Environment]::GetEnvironmentVariable('Path','User'); if (-not (($p -split ';') -contains $d)) { [Environment]::SetEnvironmentVariable('Path', (($p.TrimEnd(';') + ';' + $d).TrimStart(';')), 'User') }"
    ].join('; ')
    return ps(script)
  }
  return [
    'mkdir -p "$HOME/.local/bin"',
    'T="$(mktemp -d)"',
    `curl -fL --retry 3 -o "$T/b.tgz" ${url}`,
    `echo "${hash}  $T/b.tgz" | ${platform === 'darwin' ? 'shasum -a 256 -c -' : 'sha256sum -c -'}`,
    'tar xzf "$T/b.tgz" -C "$T"',
    'chmod +x "$T/package/bin/blood-browser"',
    '"$T/package/bin/blood-browser" --version',
    'mv -f "$T/package/bin/blood-browser" "$HOME/.local/bin/blood-browser"',
    'rm -rf "$T"'
  ].join(' && ')
}

/**
 * Lo que se sabe de un programa: los de fábrica y, con el prefijo «cli:», el de un agente de catálogo (su ficha dice
 * cómo se comprueba, se instala y se inicia sesión).
 */
/** El agente de una «otra cuenta» (`account:<id>`), si sigue en el equipo. */
function accountAgent(id: SetupToolId): AgentConfig | null {
  if (!id.startsWith('account:')) return null
  const a = getConfig().agents.find((x) => x.id === id.slice(8))
  return a && a.accountId && isAccountProvider(a.provider) ? a : null
}

function toolDef(id: SetupToolId): ToolDef | null {
  if (id.startsWith('account:')) {
    // El mismo programa que el de siempre, con el nombre de esta cuenta.
    const a = accountAgent(id)
    const base = a ? (TOOLS as Record<string, ToolDef>)[a.provider] : undefined
    return a && base ? { ...base, label: a.name } : null
  }
  if (!id.startsWith('cli:')) return (TOOLS as Record<string, ToolDef>)[id] ?? null
  const agent = getConfig().agents.find((a) => a.id === id.slice(4))
  const spec = agent?.cli
  if (!agent || !spec) return null
  const how = spec.install ? (IS_WIN ? spec.install.windows : IS_MAC ? spec.install.mac : spec.install.linux) : undefined
  return {
    label: agent.name,
    version: [spec.command, ...spec.versionArgs].join(' '),
    url: spec.url ?? '',
    install: () => (how ? { cmd: how, needs: spec.install?.needs } : null),
    login: spec.login
  }
}

const VERSION_RE = /\d+\.\d+(?:\.\d+)?/

/** ¿Está SkillSpector en este equipo? (la revisión de seguridad de habilidades y plugins de Extensiones). */
export async function skillScanStatus(): Promise<{ installed: boolean; version?: string }> {
  return probe('skillspector')
}

/** ¿Está agent-browser en este equipo? (el navegador de los agentes por defecto, agentBrowser.ts). */
export async function detectAgentBrowser(): Promise<boolean> {
  return (await probe('agentbrowser')).installed
}

/** ¿Está Blood Browser en este equipo? (el navegador por defecto de los agentes para webs públicas, blood.ts). */
export async function detectBlood(): Promise<boolean> {
  return (await probe('blood')).installed
}

/** ¿Está Obscura en este equipo? (el navegador ligero con el que los agentes leen webs, obscura.ts). */
export async function detectObscura(): Promise<boolean> {
  return (await probe('obscura')).installed
}

async function probe(id: SetupToolId): Promise<{ installed: boolean; version?: string }> {
  if (id === 'lmstudio') {
    const lms = lmsPath()
    return { installed: !!lms }
  }
  if (id === 'colibri') return { installed: !!readColibriSetup() }
  if (id === 'airllm') return { installed: airllmInstalled() }
  if (id === 'strata') return { installed: strataInstalled() }
  const def = toolDef(id)
  if (!def) return { installed: false }
  const r = await sh(def.version, 20000)
  if (r.code !== 0) return { installed: false }
  return { installed: true, version: r.out.match(VERSION_RE)?.[0] }
}

/**
 * Linux: se instala como administrador con pkexec, que enseña la ventana del sistema para la contraseña. Hace falta
 * un escritorio (sin pantalla no hay quien la conteste); si no, esos programas se instalan desde su web.
 */
function linuxAdminPm(): LinuxPackageManager | null {
  if (!IS_LINUX || !which('pkexec') || !(process.env.DISPLAY || process.env.WAYLAND_DISPLAY)) return null
  return detectPackageManager()
}

/** Linux con el Node.js del sistema: la carpeta global de npm es de root, así que `npm -g` va a ~/.npm-global. */
async function npmGlobalWritable(): Promise<boolean> {
  const r = await sh('npm prefix -g', 10000)
  const prefix = r.out.trim().split(/\r?\n/).pop() ?? ''
  if (r.code !== 0 || !prefix) return true
  try {
    accessSync(existsSync(join(prefix, 'lib')) ? join(prefix, 'lib') : prefix, constants.W_OK)
    return true
  } catch {
    return false
  }
}

async function context(): Promise<InstallContext> {
  const [brew, wg, node] = await Promise.all([
    IS_MAC ? probe('brew') : Promise.resolve({ installed: false }),
    IS_WIN ? sh('winget --version', 10000).then((r) => ({ installed: r.code === 0 })) : Promise.resolve({ installed: false }),
    probe('node')
  ])
  return { brew: brew.installed, winget: wg.installed, node: node.installed, linuxPm: linuxAdminPm() }
}

const PLATFORM_TOOLS: SetupToolId[] = IS_MAC
  ? ['brew', 'node', 'claude', 'codex', 'gemini', 'hermes', 'muse', 'lmstudio', 'ollama', 'colibri']
  : ['node', 'claude', 'codex', 'gemini', 'hermes', 'muse', 'lmstudio', 'ollama', 'colibri']

/** Estado de todos los programas que puede necesitar kywai en este equipo. */
export async function detectTools(): Promise<SetupTool[]> {
  await refreshPath()
  const ctx = await context()
  // Los programas de fábrica y los de los agentes de catálogo que haya en este equipo.
  const cliAgents = getConfig().agents.filter((a) => a.provider === 'cli' && a.cli)
  const catalog: SetupToolId[] = cliAgents.map((a) => `cli:${a.id}` as SetupToolId)
  // Python solo se mira si algún agente de catálogo lo necesita (Mistral Vibe, gptme…): sin él en la lista, el
  // asistente no lo enseñaba ni lo instalaba y esos agentes se quedaban en «Primero instala Python». No se mira
  // siempre porque, en un Mac sin herramientas de desarrollo, «python3» abre una ventana para instalarlas.
  const python: SetupToolId[] = cliAgents.some((a) => a.cli?.install?.needs === 'python') ? ['python'] : []
  return Promise.all(
    [...PLATFORM_TOOLS, ...python, ...catalog].map(async (id) => {
      const t = toolDef(id)!
      const p = await probe(id)
      const plan = t.install(ctx)
      // Claude Code anterior a la mínima: se puede actualizar con el mismo instalador (deja la última versión).
      const updateTo = id === 'claude' && p.installed && !!plan && olderThan(p.version) ? CLAUDE_MIN_VERSION : undefined
      return { id, label: t.label, installed: p.installed, version: p.version, canInstall: !!plan, needs: plan?.needs, url: t.url, ...(updateTo ? { updateTo } : {}) }
    })
  )
}

let installing: Promise<SetupInstallResult> | null = null

/** Instala un programa mostrando su salida en el asistente (una instalación a la vez). */
export async function installTool(id: SetupToolId): Promise<SetupInstallResult> {
  const def = toolDef(id)
  if (!def) throw new Error(tr('Programa desconocido'))
  if (installing) throw new Error(tr('Ya hay una instalación en curso; espera a que termine'))
  const run = async (): Promise<SetupInstallResult> => {
    const ctx = await context()
    const plan = def.install(ctx)
    if (!plan) return { ok: false, message: tr('{label} se instala desde su web', { label: def.label }) }
    if (plan.needs === 'node' && !ctx.node) return { ok: false, message: tr('Primero instala Node.js') }
    if (plan.needs === 'python' && !(await probe('python')).installed) return { ok: false, message: tr('Primero instala Python') }
    if (plan.needs === 'uv' && !(await probe('uv')).installed) return { ok: false, message: tr('Primero instala uv') }
    const log = (line: string) => emit({ kind: 'setup.log', toolId: id, line: line.slice(0, 400) })
    const cmd = IS_LINUX && /\bnpm (install|i) -g\b/.test(plan.cmd) && !(await npmGlobalWritable()) ? withUserNpmPrefix(plan.cmd) : plan.cmd
    log(`$ ${cmd}`)
    if (cmd.startsWith('pkexec ')) log(tr('Escribe tu contraseña en la ventana del sistema para continuar…'))
    const r = await sh(cmd, plan.timeoutMs ?? 25 * 60 * 1000, log)
    await refreshPath()
    const after = await probe(id)
    if (after.installed) {
      log(`✓ ${def.label} instalado${after.version ? ` (${after.version})` : ''}`)
      return { ok: true, message: tr('{label} instalado', { label: def.label }) }
    }
    const reason = r.code === 0 ? tr('terminó, pero no aparece todavía (puede que haga falta reiniciar la app)') : tr('falló (código {v1})', { v1: r.code ?? '—' })
    log(`✗ La instalación ${reason}`)
    return { ok: false, message: tr('La instalación de {label} {reason}', { label: def.label, reason }) }
  }
  installing = run()
  try {
    return await installing
  } finally {
    installing = null
  }
}

// ---------- Agentes al día (agentesAlDia.ts) ----------

/** Los paquetes de npm con los que se instalaron los agentes encendidos de este equipo. */
export function agentPackages(): string[] {
  const out = new Set<string>()
  for (const a of getConfig().agents) {
    if (!a.enabled) continue
    if (a.provider === 'gemini') out.add('@google/gemini-cli')
    else if (a.provider === 'codex') out.add('@openai/codex')
    else if (a.provider === 'claude') out.add('@anthropic-ai/claude-code')
    else if (a.provider === 'cli') {
      const how = a.cli?.install
      const p = paqueteDe(IS_WIN ? how?.windows : IS_MAC ? how?.mac : how?.linux)
      if (p) out.add(p)
    }
  }
  return [...out]
}

export async function npmOutdated(): Promise<string> {
  await refreshPath()
  return (await sh('npm outdated -g --json', 60_000)).out
}

/** Codex puesto con su instalador oficial (~/.local/bin o ~/.codex); el de npm va con los demás y el de Homebrew no se toca. */
export async function codexOutdated(): Promise<{ actual: string; nueva: string } | null> {
  if (!getConfig().agents.some((a) => a.enabled && a.provider === 'codex')) return null
  const where = (await sh(IS_WIN ? 'where codex' : 'command -v codex', 10_000)).out.trim().split(/\r?\n/)[0] ?? ''
  if (!/[\\/](\.local|\.codex|OpenAI)[\\/]/i.test(where)) return null
  const here = await probe('codex')
  if (!here.version) return null
  const r = await fetch('https://registry.npmjs.org/@openai/codex/latest', { signal: AbortSignal.timeout(20_000) })
  const nueva = r.ok ? ((await r.json()) as { version?: unknown }).version : null
  return typeof nueva === 'string' ? { actual: here.version, nueva } : null
}

/** Pone la versión nueva de un agente. Va por el mismo turno que las instalaciones: nunca dos a la vez. */
export async function updateAgentProgram(p: Pendiente): Promise<boolean> {
  if (p.paquete === 'codex') return (await installTool('codex')).ok
  if (installing) return false
  const run = async (): Promise<SetupInstallResult> => {
    const base = `npm install -g ${p.paquete}@${p.nueva}`
    const cmd = IS_LINUX && !(await npmGlobalWritable()) ? withUserNpmPrefix(base) : base
    const r = await sh(cmd, 10 * 60_000)
    return { ok: r.code === 0, message: '' }
  }
  installing = run()
  try {
    return (await installing).ok
  } finally {
    installing = null
  }
}

// ---------- Inicio de sesión ----------

/**
 * Abre una terminal visible con la orden de inicio de sesión del CLI (el usuario la completa allí). La ventana empieza
 * explicando los pasos de ese agente y termina diciendo si salió bien (loginScript.ts).
 */
export async function openLogin(id: SetupToolId): Promise<void> {
  const def = toolDef(id)
  const cmd = def?.login
  if (!def || !cmd) throw new Error(tr('Este agente no necesita iniciar sesión'))
  const title = `kywai - ${def.label}`
  const platform = platformOf(process.platform)
  // «Otra cuenta»: la ventana entra con su carpeta de sesión y explica los pasos de su programa.
  const acc = accountAgent(id)
  const launch = acc ? accountLaunch(acc) : null
  if (acc && !launch) throw new Error(tr('No se encontró la carpeta de esta cuenta'))
  const file = writeLoginScript(acc ? (acc.provider as SetupToolId) : id, def.label, platform, cmd, undefined, launch ?? undefined, !!acc)
  if (IS_WIN) {
    // «start» abre una ventana nueva; «cmd /k» la deja abierta al terminar para que se lea el final.
    const child = spawn('cmd.exe', ['/d', '/c', `start "${title}" cmd /k ""${file}""`], {
      detached: true,
      stdio: 'ignore',
      windowsVerbatimArguments: true
    })
    child.unref()
  } else if (IS_MAC) {
    const run = `bash '${file.replace(/'/g, `'\\''`)}'`.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    const script = `tell application "Terminal" to do script "${run}"\ntell application "Terminal" to activate`
    const child = spawn('osascript', ['-e', script], { detached: true, stdio: 'ignore' })
    child.unref()
  } else {
    // Linux: la terminal del escritorio ($TERMINAL, x-terminal-emulator, GNOME, KDE, Xfce…).
    const terminal = findTerminal()
    if (!terminal) throw new Error(tr('No se encontró ninguna terminal. Abre una y ejecuta: {cmd}', { cmd }))
    const child = spawn(terminal, terminalArgs(terminal, `bash '${file.replace(/'/g, `'\\''`)}'`), { detached: true, stdio: 'ignore' })
    child.on('error', () => undefined)
    child.unref()
  }
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(readFileSync(file, 'utf8')) as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function envFileHas(file: string, name: string): boolean {
  try {
    return new RegExp(`^\\s*(export\\s+)?${name}\\s*=\\s*\\S`, 'm').test(readFileSync(file, 'utf8'))
  } catch {
    return false
  }
}

async function geminiKeyConfigured(home = HOME): Promise<boolean> {
  // Otra cuenta: solo cuenta su propia clave (la de siempre no se le pasa).
  if (home !== HOME) return envFileHas(join(home, '.gemini', '.env'), 'GEMINI_API_KEY')
  if (process.env.GEMINI_API_KEY) return true
  if (envFileHas(join(HOME, '.gemini', '.env'), 'GEMINI_API_KEY') || envFileHas(join(HOME, '.env'), 'GEMINI_API_KEY')) return true
  return IS_WIN ? !!(await regValue('HKCU\\Environment', 'GEMINI_API_KEY')) : false
}

/** ¿Tiene sesión iniciada? Sin llamadas de pago: cada CLI informa de su estado o se leen sus archivos. */
export async function checkAuth(id: SetupToolId): Promise<SetupAuth> {
  const canLogin = !!toolDef(id)?.login
  const res = (ok: boolean, detail: string): SetupAuth => ({ id, ok, detail, canLogin })
  const configured = id.startsWith('cli:') ? id.slice(4) : id
  if (process.env.KYWAI_CLOUD === '1' && agentKey('cloud:' + configured)) return res(true, tr('Clave de API guardada'))
  if (id.startsWith('cli:')) {
    // Agente de catálogo: su orden de comprobación, si la tiene; si no, no se puede saber sin hacer una consulta.
    const spec = getConfig().agents.find((a) => a.id === id.slice(4))?.cli
    if (spec?.apiKey) {
      if (agentKey(id.slice(4))) return res(true, tr('Clave de API guardada'))
      if (process.env[spec.apiKey.env]) return res(true, tr('Usa la variable {env} de este equipo', { env: spec.apiKey.env }))
      // Sin clave, vale también la sesión de su programa si sabe decir que la tiene (Kiro: kiro-cli login).
      if (spec.authCheck) {
        const r = await sh(spec.authCheck, 30000)
        if (r.code === 0) return res(true, tr('Sesión iniciada'))
      }
      return res(false, tr('Falta la clave de API ({label})', { label: spec.apiKey.label }))
    }
    if (spec?.authCheck) {
      const r = await sh(spec.authCheck, 30000)
      return r.code === 0 ? res(true, tr('Sesión iniciada')) : res(false, tr('Sin sesión'))
    }
    return res(true, tr('No se puede comprobar de antemano: si pide iniciar sesión, ábrelo una vez en una terminal'))
  }
  if (id.startsWith('account:')) {
    const a = accountAgent(id)
    const launch = a ? accountLaunch(a) : null
    const dir = a?.accountId ? accountDirOf(a.accountId) : null
    if (!a || !launch || !dir) return res(false, tr('Esta cuenta ya no está en tu equipo'))
    return builtinAuth(a.provider as 'claude' | 'codex' | 'gemini', res, launch, dir)
  }
  return builtinAuth(id, res)
}

/**
 * Cuándo caduca la sesión de Claude de este agente, si se sabe (sesionPorCaducar.ts). Con una clave de API no caduca; con el
 * token de kywai Cloud, un año desde que se guardó.
 */
export async function claudeLoginEnd(agent: AgentConfig): Promise<number | null> {
  const cloudId = 'cloud:' + agent.id
  if (agentKey(cloudId)?.startsWith('sk-ant-oat')) {
    const at = keys().savedAt(cloudId)
    return at === null ? null : at + TOKEN_LIFE_MS
  }
  if (agentKey(cloudId) || (!agent.accountId && agentKey(agent.id))) return null
  const launch = agent.accountId ? accountLaunch(agent) : undefined
  if (launch === null) return null
  return endOfLogin((await sh('claude auth status --json', 20000, undefined, undefined, launch)).out)
}

/** La sesión de un programa de fábrica; con `account`, la de una «otra cuenta» (su carpeta y, en Gemini, su home). */
async function builtinAuth(id: SetupToolId, res: (ok: boolean, detail: string) => SetupAuth, account?: AccountLaunch, home = HOME): Promise<SetupAuth> {
  switch (id) {
    case 'claude': {
      const r = await sh('claude auth status --json', 20000, undefined, undefined, account)
      const m = r.out.match(/\{[\s\S]*\}/)
      try {
        const j = m ? (JSON.parse(m[0]) as { loggedIn?: boolean; email?: string; authMethod?: string }) : null
        if (j?.loggedIn) return res(true, j.email ? tr('Sesión iniciada: {email}', { email: j.email }) : tr('Sesión iniciada'))
      } catch {
        // Salida inesperada: se trata como sin sesión.
      }
      return res(false, r.code === null || r.code === -1 ? tr('Claude Code no responde') : tr('Sin sesión'))
    }
    case 'codex': {
      const r = await sh('codex login status', 20000, undefined, undefined, account)
      // Un config.toml con opciones antiguas o mal escritas impide arrancar a Codex: se muestra el motivo.
      const broken = r.out.match(/(Error loading configuration[^\n]*|invalid type[^\n]*)(\n[^\n]+)?/i)
      if (broken) return res(false, tr('Configuración de Codex con errores (~/.codex/config.toml): {v1}', { v1: broken[0].replace(/\s+/g, ' ').trim() }))
      return /logged in/i.test(r.out) && !/not logged in/i.test(r.out)
        ? res(true, r.out.trim().split(/\r?\n/).pop()?.replace(/^Logged in using/i, tr('Sesión iniciada con')) ?? tr('Sesión iniciada'))
        : res(false, tr('Sin sesión'))
    }
    case 'gemini': {
      const s = readJson(join(home, '.gemini', 'settings.json'))
      const security = (s?.security as { auth?: { selectedType?: string } } | undefined)?.auth?.selectedType
      const type = security ?? (typeof s?.selectedAuthType === 'string' ? s.selectedAuthType : undefined)
      if (type === 'oauth-personal' && existsSync(join(home, '.gemini', 'oauth_creds.json'))) return res(true, tr('Sesión iniciada con Google'))
      if (type === 'gemini-api-key' && (await geminiKeyConfigured(home))) return res(true, tr('Usa una clave de API de Gemini'))
      if (type === 'vertex-ai') return res(true, tr('Usa Vertex AI'))
      return res(false, tr('Sin sesión'))
    }
    case 'hermes': {
      const r = await sh('hermes status', 60000)
      const provider = r.out.match(/Provider:\s*(\S+)/i)?.[1]
      const model = r.out.match(/Model:\s*(\S+)/i)?.[1]
      if (provider && !/^(none|—|-|not)/i.test(provider)) return res(true, `Proveedor: ${provider}${model ? ` · ${model}` : ''}`)
      return res(false, r.code === 0 ? tr('Sin proveedor de modelos configurado') : tr('Hermes no responde'))
    }
    case 'muse': {
      // Muse Code no tiene una orden de «estado de sesión»: se mira si ya se ha usado en este equipo (guarda
      // ahí su configuración y sus sesiones). Si la sesión caduca, la primera tarea lo detecta y lo dice.
      const used = [join(HOME, '.config', 'muse'), join(HOME, '.local', 'share', 'muse')].some((d) => existsSync(d))
      return used ? res(true, tr('Muse Code ya se ha usado en este equipo')) : res(false, tr('Sin usar todavía: ábrelo para iniciar sesión'))
    }
    default:
      return res(true, tr('No necesita iniciar sesión'))
  }
}

/** Guarda la clave de API de un agente de catálogo (cifrada, en este equipo) y comprueba su estado. */
export async function saveAgentKey(agentId: string, key: string): Promise<SetupAuth> {
  const cfg = getConfig()
  const agent = cfg.agents.find((a) => a.id === agentId)
  // Hermes guarda aquí la clave de su proveedor (connectHermesEndpoint): «Quitar cuenta o clave» la borra.
  if (agent?.provider === 'hermes' && !key) {
    keys().set(agentId, '')
    return checkAuth('hermes')
  }
  const secret = typeof key === 'string' ? key.trim() : ''
  // Claude y Codex con clave en vez de la cuenta: la guarda este equipo y va solo a su programa (builtinKeyEnv).
  if (agent && BUILTIN_KEY_ENV[agent.provider] && !agent.accountId) {
    if (secret && !/^[A-Za-z0-9_.-]{20,300}$/.test(secret)) throw new Error(tr('Esa clave no parece válida'))
    storeKey(agentId, secret)
    return secret ? { id: agent.provider as SetupToolId, ok: true, detail: tr('Clave de API guardada'), canLogin: true } : checkAuth(agent.provider as SetupToolId)
  }
  if (secret && !/^[\w.\-:/+=!~*]{8,400}$/.test(secret)) throw new Error(tr('Esa clave no parece válida'))
  // Con «Otra dirección»: guardar otra clave o quitarla lo devuelve a su forma normal de conectarse.
  if (agent?.cli?.endpoint || agent?.cli?.providers) {
    // Con otra clave, sus proveedores se quedan guardados; al quitarla, se olvidan también.
    const providers = secret ? keepProviders(agent, agentId, keys()) : undefined
    if (!secret) forgetProviders(agent, agentId, keys())
    Object.assign(agent, withoutEndpoint(agent))
    if (agent.cli) agent.cli = { ...agent.cli, providers }
    clearProviderPauses(agentId)
    saveConfig()
  }
  // Los de terminal sin clave en su ficha (Cursor, Goose, Qwen Code…): la de la tabla común con la nube.
  const preset = agent?.cli?.presetId ?? agentId
  const table = agent?.cli && !catalogEntry(preset)?.cli?.apiKey ? deviceKey(preset) : undefined
  if (!agent?.cli?.apiKey && !table) throw new Error(tr('Este agente no usa una clave de API'))
  if (table && agent) {
    Object.assign(agent, withDeviceKey(agent, table, !!secret))
    saveConfig()
    if (secret && table.setup && !table.stdin) {
      // Cline: su clave también queda en su configuración (como en la nube), sin pasar por una terminal.
      const args = table.setup.slice(1).map((arg) => (arg === '{key}' ? secret : arg))
      await new Promise<void>((done) => {
        const child = spawn(table.setup![0], args, { stdio: 'ignore', timeout: 60_000, shell: IS_WIN })
        child.once('error', () => done())
        child.once('close', () => done())
      })
    }
  }
  storeKey(agentId, secret)
  return checkAuth(`cli:${agentId}`)
}

/** Guarda la clave o, si viene vacía («Quitar cuenta o clave»), la borra. */
function storeKey(agentId: string, secret: string): void {
  if (secret) keys().set(agentId, secret)
  else keys().clear(agentId)
}

/** La variable en la que Claude Code y Codex leen una clave de API (en vez de la sesión de la cuenta). */
export const BUILTIN_KEY_ENV: Record<string, string[]> = {
  claude: ['ANTHROPIC_API_KEY'],
  codex: ['CODEX_API_KEY', 'OPENAI_API_KEY']
}

/** Lo que reciben Claude Code o Codex de este equipo si se les guardó una clave (y no tienen «otra cuenta»). */
export function builtinKeyEnv(agent: AgentConfig): Record<string, string> {
  const names = BUILTIN_KEY_ENV[agent.provider]
  if (!names || agent.accountId) return {}
  const secret = agentKey(agent.parentId ?? agent.id)
  return secret ? Object.fromEntries(names.map((name) => [name, secret])) : {}
}

/** Guarda la clave de API de Gemini donde la lee Gemini CLI y la selecciona como método de acceso. */
export async function saveGeminiKey(key: string, agentId?: string): Promise<SetupAuth> {
  const clean = typeof key === 'string' ? key.trim() : ''
  if (!isGeminiKey(clean)) throw new Error(tr('Esa clave no parece válida'))
  // «Otra cuenta» de Gemini: su clave va a su carpeta (la de siempre no se toca).
  const acc = agentId ? accountAgent(`account:${agentId}` as SetupToolId) : null
  if (agentId && (!acc || acc.provider !== 'gemini')) throw new Error(tr('Esa cuenta de Gemini no está en tu equipo'))
  const home = acc?.accountId ? accountDirOf(acc.accountId) : HOME
  if (!home) throw new Error(tr('No se encontró la carpeta de esta cuenta'))
  if (acc) prepareAccountDir('gemini', home)
  const dir = join(home, '.gemini')
  mkdirSync(dir, { recursive: true })
  const envFile = join(dir, '.env')
  let env = ''
  try {
    env = readFileSync(envFile, 'utf8')
  } catch {
    // Archivo nuevo.
  }
  const line = `GEMINI_API_KEY=${clean}`
  env = /^\s*(export\s+)?GEMINI_API_KEY\s*=.*$/m.test(env)
    ? env.replace(/^\s*(export\s+)?GEMINI_API_KEY\s*=.*$/m, line)
    : `${env}${env && !env.endsWith('\n') ? '\n' : ''}${line}\n`
  writeFileSync(envFile, env, { encoding: 'utf8', mode: 0o600 })
  const settingsFile = join(dir, 'settings.json')
  const settings = readJson(settingsFile) ?? {}
  const security = (settings.security && typeof settings.security === 'object' ? settings.security : {}) as Record<string, unknown>
  const auth = (security.auth && typeof security.auth === 'object' ? security.auth : {}) as Record<string, unknown>
  settings.security = { ...security, auth: { ...auth, selectedType: 'gemini-api-key' } }
  writeFileSync(settingsFile, JSON.stringify(settings, null, 2), 'utf8')
  if (acc) return checkAuth(`account:${acc.id}` as SetupToolId)
  process.env.GEMINI_API_KEY = clean
  return checkAuth('gemini')
}
