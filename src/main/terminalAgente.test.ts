import { describe, expect, it } from 'vitest'
import { clearTerminalHandoff, hasTerminalHandoff, markTerminalHandoff, resumeCommand, shQuote, terminalLaunch } from './terminalAgente'

describe('resumeCommand', () => {
  it('Claude Code y Codex', () => {
    expect(resumeCommand('claude', 'abc-123-def')).toEqual(['claude', '--resume', 'abc-123-def'])
    expect(resumeCommand('codex', '0199a7e1-2b3c-7d4e-8f90-123456789abc')).toEqual(['codex', 'resume', '0199a7e1-2b3c-7d4e-8f90-123456789abc'])
  })
  it('nada de ids raros ni de otros programas', () => {
    expect(resumeCommand('claude', 'x; rm -rf ~')).toBeNull()
    expect(resumeCommand('gemini', 'abc-123-def')).toBeNull()
  })
})

describe('terminalLaunch', () => {
  const orden = ['claude', '--resume', 'abc-123-def']
  it('Windows: una ventana de cmd que se queda abierta en la carpeta', () => {
    const l = terminalLaunch('win32', 'C:\\Mis proyectos\\web', orden)!
    expect(l.cmd).toBe('cmd.exe')
    expect(l.verbatim).toBe(true)
    expect(l.args.join(' ')).toBe('/d /c start "kywai" /D "C:\\Mis proyectos\\web" cmd.exe /k claude --resume abc-123-def')
  })
  it('Mac: Terminal con la carpeta entre comillas', () => {
    const l = terminalLaunch('darwin', "/Users/a/it's", orden)!
    expect(l.cmd).toBe('osascript')
    expect(l.args[1]).toContain(`cd '/Users/a/it'\\\\''s' && claude --resume abc-123-def`)
  })
  it('Linux: la terminal que haya, o null', () => {
    expect(terminalLaunch('linux', '/p', orden, null)).toBeNull()
    const l = terminalLaunch('linux', '/p', orden, '/usr/bin/gnome-terminal')!
    expect(l.args).toEqual(['--', 'bash', '-lc', "cd '/p' && claude --resume abc-123-def; exec bash -l"])
  })
  it('shQuote', () => {
    expect(shQuote("a'b")).toBe(`'a'\\''b'`)
  })
})

describe('vuelta del terminal', () => {
  it('se marca por proyecto y agente y se quita al usarla', () => {
    markTerminalHandoff('p1', 'claude')
    expect(hasTerminalHandoff('p1', 'claude')).toBe(true)
    expect(hasTerminalHandoff('p2', 'claude')).toBe(false)
    clearTerminalHandoff('p1', 'claude')
    expect(hasTerminalHandoff('p1', 'claude')).toBe(false)
  })
})
