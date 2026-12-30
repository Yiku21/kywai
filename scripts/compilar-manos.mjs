// Solo en la máquina que construye el núcleo. Tauri copia out/nucleo entero al instalador.
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

if (process.platform === 'win32') {
  const net = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319')
  const refs = ['UIAutomationClient', 'UIAutomationTypes', 'WindowsBase'].map(n => '/reference:' + join(net, 'WPF', n + '.dll'))
  mkdirSync('out/nucleo', { recursive: true })
  execFileSync(join(net, 'csc.exe'), [
    '/nologo', '/target:exe', '/optimize+', '/out:' + join('out', 'nucleo', 'kywai-manos.exe'), '/reference:System.Web.Extensions.dll',
    ...refs, join('src', 'main', 'ManosWindows.cs')
  ], { stdio: 'inherit', windowsHide: true })
}
