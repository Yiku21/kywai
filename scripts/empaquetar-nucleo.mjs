// kywai 2.0: prepara lo que el instalador de Tauri lleva dentro para que kywai funcione en un equipo sin Node ni el
// repo (src-tauri/src/lib.rs: nucleo_empaquetado). Deja en src-tauri/nucleo/:
//   node/node(.exe)  el Node con el que se ejecuta este script (el mismo con el que se probó el núcleo)
//   app/             out/nucleo + out/renderer + package.json + las dependencias de producción (npm ci --omit=dev)
// Hay que compilar antes: `npm run build:nucleo` y `npm run build:interfaz` (la interfaz). Lo hace todo `npm run instalador`.
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const destino = join(repo, 'src-tauri', 'nucleo')
const app = join(destino, 'app')

function falta(ruta, como) {
  if (!existsSync(join(repo, ruta))) {
    console.error(`Falta ${ruta}: ejecuta antes «${como}».`)
    process.exit(1)
  }
}
falta('out/nucleo/index.js', 'npm run build:nucleo')
falta('out/renderer/index.html', 'npm run build:interfaz')

rmSync(destino, { recursive: true, force: true })
mkdirSync(join(destino, 'node'), { recursive: true })
mkdirSync(join(app, 'out'), { recursive: true })

for (const parte of ['nucleo', 'renderer']) cpSync(join(repo, 'out', parte), join(app, 'out', parte), { recursive: true })

// package.json y package-lock tal cual (npm ci exige que coincidan), pero sin scripts: nada de postinstall aquí.
const paquete = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'))
delete paquete.scripts
writeFileSync(join(app, 'package.json'), JSON.stringify(paquete, null, 2) + '\n')
copyFileSync(join(repo, 'package-lock.json'), join(app, 'package-lock.json'))

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
console.log('Instalando las dependencias de producción (puede tardar unos minutos)…')
execFileSync(npm, ['ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: app, stdio: 'inherit', shell: process.platform === 'win32' })
rmSync(join(app, 'package-lock.json'), { force: true })

// Linux: algunas dependencias traen también la versión para musl (Alpine). No sirve en un AppImage y linuxdeploy se
// para al no encontrar libc.musl (8 dic 2026). Fuera todo lo que lleve «musl» en el nombre.
if (process.platform === 'linux') {
  const quitar = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ruta = join(dir, e.name)
      if (/musl/i.test(e.name)) rmSync(ruta, { recursive: true, force: true })
      else if (e.isDirectory() && !e.isSymbolicLink()) quitar(ruta)
    }
  }
  quitar(join(app, 'node_modules'))
}

// El motor de reglas de comandos (npm run reglas), donde lo busca reglasComandos.ts: <app>/rust/reglas-comandos/…
const reglas = join('rust', 'reglas-comandos', 'target', 'release', process.platform === 'win32' ? 'kywai-reglas.exe' : 'kywai-reglas')
// Compilado para otro procesador (Mac Intel desde el Mac mini: CARGO_BUILD_TARGET) queda en target/<destino>/release.
const otroDestino = process.env.CARGO_BUILD_TARGET?.trim()
const reglasCompiladas = otroDestino ? reglas.replace(join('target', 'release'), join('target', otroDestino, 'release')) : reglas
if (existsSync(join(repo, reglasCompiladas))) {
  mkdirSync(dirname(join(app, reglas)), { recursive: true })
  copyFileSync(join(repo, reglasCompiladas), join(app, reglas))
} else console.warn('Aviso: no está kywai-reglas (npm run reglas): el instalador irá sin reglas de comandos.')

const node = join(destino, 'node', process.platform === 'win32' ? 'node.exe' : 'node')
copyFileSync(process.execPath, node)
console.log(`Listo: ${destino} con Node ${process.version}.`)
