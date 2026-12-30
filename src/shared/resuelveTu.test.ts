// Que lo resuelva el equipo y no la persona (24 dic 2026: Orca instaló lo de AWS; kywai le pasó los pasos).
import { describe, expect, it } from 'vitest'
import { handsBack, resolveTaskLines, saysNoTools, wantsHowTo } from './resuelveTu'

const PIDE = 'conéctame con AWS usando aws login'

describe('handsBack', () => {
  it('no lo tienes instalado y estos son los pasos: devuelve el trabajo', () => {
    for (const r of [
      'No tienes instalado el CLI de AWS. Te voy a dar los pasos para que lo instales:\n1. Abre la terminal.',
      'AWS CLI no está instalado en tu equipo. Instálalo con:\n```bash\nbrew install awscli\n```',
      'Para eso tendrías que instalar la CLI. Ejecuta este comando en tu terminal.',
      'No puedo instalarlo yo. Abre PowerShell como administrador y escribe el comando.',
      'The AWS CLI is not installed. Here are the steps to install it.',
      'You need to install the AWS CLI first. Open PowerShell as administrator and run it.',
      'O AWS CLI não está instalado. Siga estes passos.',
      'AWS CLI n’est pas installé. Voici les étapes.'
    ])
      expect(handsBack(r, PIDE), r).toBe(true)
  })

  it('no salta si lo hizo, si lo intentó, si solo queda entrar en la cuenta o si es otra cosa', () => {
    for (const r of [
      'No estaba instalado, así que lo he instalado. Ya está abierta la página de AWS: entra con tu cuenta.',
      'Instalé AWS CLI. Abre este enlace, entra y pégame aquí el código.',
      'He intentado instalarlo con winget y pide la contraseña de administrador. Escríbela en la ventana que se ha abierto.',
      'La web ya está publicada en artifacts/index.html.',
      'Para arrancarla, ejecuta `npm start` en la terminal.',
      'No tienes instalado ningún mod.',
      ''
    ])
      expect(handsBack(r, PIDE), r).toBe(false)
  })

  it('si pidió que se lo expliquen, los pasos son la respuesta', () => {
    const pasos = 'No tienes instalado el CLI. Estos son los pasos para instalarlo.'
    for (const q of ['¿Cómo instalo el CLI de AWS?', 'dame los pasos para instalar AWS', 'explícame qué hace falta', 'how do I install it?', 'escribe una guía']) {
      expect(wantsHowTo(q), q).toBe(true)
      expect(handsBack(pasos, q), q).toBe(false)
    }
    for (const q of [PIDE, 'quiero conectar mi cuenta de AWS', 'deja el menú como estaba', 'add a comment to the code']) expect(wantsHowTo(q), q).toBe(false)
  })
})

// 29 dic 2026: con su «sí» a subir la rama, quien coordina contestó que no tenía terminal ni GitHub.
describe('saysNoTools', () => {
  it('quien coordina dice que él no tiene con qué: lo hace un agente', () => {
    for (const r of [
      'No he podido subir la rama ni abrir el pull request: en esta sesión no tengo herramienta para ejecutar comandos de terminal (git) ni para usar GitHub.',
      'Solo dispongo de la lista de tareas y de los cargadores de herramientas, y ninguna de ellas hace git.',
      'Lo que falta: una sesión con acceso a terminal y a GitHub.',
      'No tengo acceso a la terminal desde aquí.',
      'I don’t have access to a terminal in this session.',
      "I don't have any tools to run git commands."
    ])
      expect(saysNoTools(r), r).toBe(true)
  })

  it('no salta con lo que falta de verdad, con lo hecho ni si pidió que se lo expliquen', () => {
    for (const r of [
      'La rama ya está subida y el PR en borrador, abierto.',
      'No tengo claro qué rama quieres. ¿La del hilo de la voz?',
      'No tienes acceso a ese repositorio: pide al dueño que te invite.',
      'El proyecto no tiene herramientas de prueba.',
      ''
    ])
      expect(saysNoTools(r), r).toBe(false)
    expect(saysNoTools('No tengo terminal aquí. Se hace con git push.', '¿cómo subo una rama?')).toBe(false)
  })
})

describe('resolveTaskLines', () => {
  const pc = { terminal: true, access: 'full', cloud: false, platform: 'win32' } as const
  it('en un PC dice con qué instalar en ese sistema; en la nube eso ya lo dice su regla', () => {
    expect(resolveTaskLines(pc).join('\n')).toContain('winget')
    expect(resolveTaskLines({ ...pc, platform: 'darwin' }).join('\n')).toContain('Homebrew')
    expect(resolveTaskLines({ ...pc, cloud: true, platform: 'linux' }).join('\n')).not.toContain('Si falta un programa, instálalo tú')
  })
  it('conserva los límites: permisos, contraseñas y lo que no se ha pedido', () => {
    const all = resolveTaskLines({ ...pc, access: 'ask' }).join('\n')
    expect(all).toContain('pídelo como dice la regla de permisos')
    expect(all).toContain('Nunca le pidas contraseñas')
    expect(all).toContain('no lo rodees')
  })
  it('nada para quien no tiene terminal o solo puede tocar la carpeta', () => {
    expect(resolveTaskLines({ ...pc, terminal: false })).toEqual([])
    expect(resolveTaskLines({ ...pc, access: 'project' })).toEqual([])
  })
})
