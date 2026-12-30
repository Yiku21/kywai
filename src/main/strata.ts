// Strata (github.com/Niko1221/Strata, MIT): corre modelos Qwen en la tarjeta gráfica del equipo y sirve en
// http://127.0.0.1:8080 una API compatible con OpenAI (/v1/chat/completions) y con Anthropic (/v1/messages). kywai lo
// instala con su instalador oficial y lo enciende con «strata launch» sin pantallas; el agente «Modelo local» lo usa
// por la dirección de Colibri y «Claude Code + Strata» habla con él directamente. Datos de su README y de
// docs/TERMINAL_LAUNCH.md (dic. de 2026).
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { STRATA_URL } from '@shared/localEngines'

const RELEASE = 'https://github.com/Niko1221/Strata/releases/latest/download'

/**
 * El modelo con el que se enciende la primera vez: Qwen3.8-Flash-Next de ISTA-DASLab en Q2_0, el más pequeño de la
 * familia que Strata recomienda primero (el que usa su propio ejemplo de «strata launch» sin pantallas).
 */
export const STRATA_LAUNCH_ARGS = 'launch --family qwen --model q2_0 --yes --no-tui'

/** Dónde deja el programa «strata» su instalador oficial. */
export function strataBin(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  if (platform === 'win32') return join(env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'Strata', 'terminal', 'current', 'bin', 'strata.cmd')
  return join(env.STRATA_BIN_DIR ?? join(home, '.local', 'bin'), 'strata')
}

export function strataInstalled(): boolean {
  return existsSync(strataBin())
}

/**
 * Deja Strata sirviendo: si ya responde no toca nada; si no, lo instala con su instalador oficial (sin permisos de
 * administrador) cuando falta y lo enciende con «strata launch», que baja el motor de la tarjeta gráfica y el modelo la
 * primera vez, lo sirve y vuelve. Se puede repetir: es también el «Encender» de Strata.
 */
export function strataInstallCommand(platform: NodeJS.Platform = process.platform): string {
  const models = `${STRATA_URL}/v1/models`
  if (platform === 'win32') {
    const script = [
      "$ErrorActionPreference='Stop'",
      "$s=Join-Path $env:LOCALAPPDATA 'Strata\\terminal\\current\\bin\\strata.cmd'",
      `$up=$false; try { Invoke-WebRequest '${models}' -UseBasicParsing -TimeoutSec 2 | Out-Null; $up=$true } catch {}`,
      `if (-not $up) { if (!(Test-Path $s)) { irm -TimeoutSec 120 ${RELEASE}/install.ps1 | iex }; & $s ${STRATA_LAUNCH_ARGS}; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }`
    ].join('; ')
    return `powershell -NoProfile -ExecutionPolicy Bypass -Command "${script}"`
  }
  const bin = '"${STRATA_BIN_DIR:-$HOME/.local/bin}/strata"'
  return (
    `if ! curl -fsS --max-time 2 ${models} >/dev/null 2>&1; then ` +
    `{ [ -x ${bin} ] || { d=$(mktemp -d) && curl -fsSL --connect-timeout 15 --max-time 120 ${RELEASE}/install.sh -o "$d/install.sh" && sh "$d/install.sh"; }; } && ` +
    `${bin} ${STRATA_LAUNCH_ARGS}; fi`
  )
}
