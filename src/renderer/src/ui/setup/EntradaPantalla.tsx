import { useEffect, useState } from 'react'
import { ExternalLink, LoaderCircle } from 'lucide-react'
import type { NubeClienteEstado } from '@shared/types'
import { api, isEscritorio, isNubeEnLaApp, nubeClienteApi } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { t } from '@/lib/i18n'
import { errorText } from '../common/util'
import { openSpaceHere, problemText } from '../settings/CloudClientDialog'
import { correoValido, esInstalacionNueva, guardarEleccion, leerEleccion, type PistaEntrada } from './entrada'
import simbolo from '@/assets/kywai/simbolo.svg'
import s from './EntradaPantalla.module.css'

const almacen = (): Storage | null => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * ¿Toca enseñar «Inicia sesión»? Solo en la app de escritorio (Tauri), fuera de tu espacio en la nube, la primera vez
 * (nada elegido aún) y en una instalación recién hecha. Quien ya usaba kywai aquí queda como «este equipo» sin verla.
 */
function useMostrarEntrada(): [boolean, () => void] {
  const listo = useCowork((st) => st.hasBackend && st.configLoaded)
  const [ver, setVer] = useState(false)
  useEffect(() => {
    if (!listo || !isEscritorio || isNubeEnLaApp || !nubeClienteApi() || leerEleccion(almacen())) return
    let vivo = true
    void (async () => {
      const proyectos = await api!.listProjects()
      const detalle = await Promise.all(proyectos.slice(0, 2).map((p) => api!.loadProject(p.id)))
      if (!vivo) return
      if (esInstalacionNueva(detalle.map((d) => ({ messages: d.messages.length, tasks: d.tasks.length })))) setVer(true)
      else guardarEleccion(almacen(), 'este-equipo')
    })().catch(() => {})
    return () => {
      vivo = false
    }
  }, [listo])
  return [ver, () => setVer(false)]
}

function LogoGoogle() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={s.marca}>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  )
}

function LogoMicrosoft() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={s.marca}>
      <path fill="#F25022" d="M1 1h10.5v10.5H1z" />
      <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" />
      <path fill="#00A4EF" d="M1 12.5h10.5V23H1z" />
      <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
    </svg>
  )
}

/**
 * «Inicia sesión» (19 dic 2026): lo primero que ve quien abre la app recién instalada, como en ChatGPT o Claude.
 * Con el correo, como Claude, llega un enlace y un código: el enlace abierto en este equipo vuelve solo a la app y el
 * código se escribe aquí; o, si lo prefiere, contraseña. Google o Microsoft pasan por su página y vuelven solos. En
 * todos los casos la app queda enlazada con su cuenta de kywai Cloud, sin código que confirmar, y pasa a su espacio. Abajo, en gris, «alojarlo en mi propio ordenador»
 * sigue con kywai en este equipo, como hasta ahora.
 */
export function EntradaPantalla() {
  const [ver, ocultar] = useMostrarEntrada()
  const nube = nubeClienteApi()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [conClave, setConClave] = useState(false)
  const [codigo, setCodigo] = useState('')
  // Segundos hasta poder pedir otro correo (Mi cuenta deja uno por minuto).
  const [espera, setEspera] = useState(0)
  const [st, setSt] = useState<NubeClienteEstado | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const alEspacio = (next: NubeClienteEstado): boolean => {
    if (!next.origin || next.waiting || next.problem) return false
    guardarEleccion(almacen(), 'nube')
    openSpaceHere(next.enter ?? next.origin)
    return true
  }

  useEffect(() => {
    if (!nube || !st?.waiting) return
    const id = setInterval(() => {
      void nube.estado().then((next) => {
        setSt(next)
        alEspacio(next)
      })
    }, 1500)
    return () => clearInterval(id)
  }, [st?.waiting])

  useEffect(() => {
    if (espera <= 0) return
    const id = setTimeout(() => setEspera((n) => n - 1), 1000)
    return () => clearTimeout(id)
  }, [espera])

  if (!ver || !nube) return null

  const conProveedor = (pista: PistaEntrada): void => {
    setError(null)
    setBusy(true)
    void nube.enlazar(pista).then(
      (next) => {
        setSt(next)
        setBusy(false)
      },
      (e) => {
        setError(errorText(e))
        setBusy(false)
      }
    )
  }

  const enviarCorreo = (): void => {
    if (!correoValido(correo)) return setError(t('Introduce un correo válido.'))
    setError(null)
    setCodigo('')
    setBusy(true)
    void nube.enviarCorreo(correo.trim()).then(
      (next) => {
        setSt(next)
        if (next.waiting) setEspera(60)
        setBusy(false)
      },
      (e) => {
        setError(errorText(e))
        setBusy(false)
      }
    )
  }

  const conCodigo = (): void => {
    setError(null)
    setBusy(true)
    void nube.entrarConCodigo(codigo).then(
      (next) => {
        setSt(next)
        if (!alEspacio(next)) setBusy(false)
      },
      (e) => {
        setError(errorText(e))
        setBusy(false)
      }
    )
  }

  const conCorreo = (): void => {
    if (!correoValido(correo)) return setError(t('Introduce un correo válido.'))
    if (!clave) return setError(t('Escribe tu contraseña.'))
    setError(null)
    setBusy(true)
    void nube.entrarConCorreo(correo.trim(), clave).then(
      (next) => {
        setSt(next)
        setCodigo('')
        if (next.waiting) setEspera(60)
        if (!alEspacio(next)) setBusy(false)
      },
      (e) => {
        setError(errorText(e))
        setBusy(false)
      }
    )
  }

  const miCuenta = (que: 'crear' | 'contrasena' | 'cuenta'): void => {
    void nube.abrirMiCuenta(que, correoValido(correo) ? correo.trim() : undefined)
  }

  const cancelar = (): void => {
    void nube.cancelar()
    setSt(null)
    setBusy(false)
  }

  // «Iniciar sesión con contraseña» despliega el campo de contraseña en la pantalla inicial (19 dic).
  const usarClave = (): void => {
    if (st?.waiting) cancelar()
    setConClave(true)
    setError(null)
  }

  const campoClave = (
    <>
      <label htmlFor="entrada-clave" className={s.oculto}>
        {t('Contraseña')}
      </label>
      <input
        id="entrada-clave"
        className={s.campo}
        type="password"
        autoComplete="current-password"
        placeholder={t('Contraseña')}
        value={clave}
        disabled={busy}
        autoFocus
        onChange={(e) => {
          setClave(e.target.value)
          setError(null)
        }}
      />
    </>
  )

  const esteEquipo = (): void => {
    if (st?.waiting) void nube.cancelar()
    guardarEleccion(almacen(), 'este-equipo')
    ocultar()
  }

  const esperando = !!st?.waiting
  const revisaCorreo = esperando && !!st?.correo
  const abriendo = !!st && !st.waiting && !st.problem && !!st.origin
  const problema = st?.problem ? textoProblema(st.problem) : null
  // Lo que se arregla en Mi cuenta: un botón para ir allí directamente.
  const irAMiCuenta = st?.problem === 'no_space' || st?.problem === 'terms' || st?.problem === 'unconfirmed'

  return (
    <div className={s.pantalla} role="dialog" aria-modal="true" aria-labelledby="entrada-titulo">
      <div className={s.brillo} aria-hidden="true" />
      <main className={s.columna}>
        <img src={simbolo} alt="" className={s.logo} width={56} height={56} />
        <h1 id="entrada-titulo" className={s.titulo}>
          {revisaCorreo ? t('Revisa tu correo') : esperando ? t('Sigue en tu navegador') : t('Te damos la bienvenida a kywai')}
        </h1>

        {revisaCorreo ? (
          <>
            <p className={s.lema}>
              {conClave
                ? t('Para confirmar que eres tú, te enviamos un código a {correo}. Escríbelo aquí o abre el enlace del correo en este ordenador.', { correo: st.correo ?? '' })
                : t('Te enviamos un enlace a {correo}. Ábrelo en este ordenador y kywai se abre aquí solo, o escribe el código que viene en el correo.', { correo: st.correo ?? '' })}
            </p>
            <form
              className={s.botones}
              onSubmit={(e) => {
                e.preventDefault()
                conCodigo()
              }}
            >
              <label htmlFor="entrada-codigo" className={s.oculto}>
                {t('Código del correo')}
              </label>
              <input
                id="entrada-codigo"
                className={`${s.campo} ${s.campoCodigo}`}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={12}
                placeholder={t('Código del correo')}
                value={codigo}
                disabled={busy}
                autoFocus
                onChange={(e) => {
                  setCodigo(e.target.value.replace(/[^0-9 ]/g, ''))
                  setError(null)
                }}
              />
              <button type="submit" className={s.principal} disabled={busy || codigo.replace(/\s/g, '').length < 6}>
                {busy ? <LoaderCircle size={16} className={s.gira} aria-hidden="true" /> : null} {t('Entrar')}
              </button>
            </form>
            {problema && <p className={s.aviso}>{problema}</p>}
            <p className={s.espera}>{t('¿No te llega? Mira en la carpeta de spam.')}</p>
            <div className={s.fila}>
              <button type="button" className={s.boton} disabled={busy || espera > 0} onClick={enviarCorreo}>
                {espera > 0 ? t('Reenviar en {n} s', { n: espera }) : t('Reenviar el correo')}
              </button>
              <button type="button" className={s.botonFino} onClick={cancelar}>
                {t('Usar otro correo')}
              </button>
            </div>
            {!conClave && (
              <p className={s.enlaces}>
                <button type="button" className={s.enlace} onClick={usarClave}>
                  {t('Iniciar sesión con contraseña')}
                </button>
              </p>
            )}
          </>
        ) : esperando ? (
          <>
            {st.vuelta ? (
              <p className={s.lema}>{t('Inicia sesión en la pestaña que se abrió. Al terminar, kywai se abre aquí solo.')}</p>
            ) : (
              <>
                <p className={s.lema}>{t('Se abrió Mi cuenta en tu navegador. Inicia sesión y comprueba que muestra este mismo código:')}</p>
                <p className={s.codigo}>{st.code}</p>
              </>
            )}
            <p className={s.espera}>
              <LoaderCircle size={14} className={s.gira} aria-hidden="true" /> {t('Esperando a que inicies sesión…')}
            </p>
            <div className={s.fila}>
              <button type="button" className={s.boton} onClick={() => void nube.abrirOtraVez()}>
                <ExternalLink size={16} aria-hidden="true" /> {t('Volver a abrir la pestaña')}
              </button>
              <button type="button" className={s.botonFino} onClick={cancelar}>
                {t('Cancelar')}
              </button>
            </div>
          </>
        ) : abriendo ? (
          <p className={s.espera}>
            <LoaderCircle size={14} className={s.gira} aria-hidden="true" /> {t('Abriendo tu espacio…')}
          </p>
        ) : (
          <>
            <p className={s.lema}>{t('Inicia sesión con tu cuenta de kywai Cloud y la app se conecta sola a tu espacio.')}</p>
            <div className={s.botones}>
              <button type="button" className={s.boton} disabled={busy} onClick={() => conProveedor({ con: 'google' })}>
                <LogoGoogle /> {t('Continuar con {name}', { name: 'Google' })}
              </button>
              <button type="button" className={s.boton} disabled={busy} onClick={() => conProveedor({ con: 'azure' })}>
                <LogoMicrosoft /> {t('Continuar con {name}', { name: 'Microsoft' })}
              </button>
            </div>
            <div className={s.o} role="separator">
              <span>{t('o')}</span>
            </div>
            <form
              className={s.botones}
              onSubmit={(e) => {
                e.preventDefault()
                if (conClave) conCorreo()
                else enviarCorreo()
              }}
            >
              <label htmlFor="entrada-correo" className={s.oculto}>
                {t('Correo electrónico')}
              </label>
              <input
                id="entrada-correo"
                className={s.campo}
                type="email"
                autoComplete="username"
                placeholder={t('Tu correo electrónico')}
                value={correo}
                disabled={busy}
                onChange={(e) => {
                  setCorreo(e.target.value)
                  setError(null)
                }}
              />
              {conClave && campoClave}
              <button type="submit" className={s.principal} disabled={busy || !correo.trim() || (conClave && !clave)}>
                {busy ? <LoaderCircle size={16} className={s.gira} aria-hidden="true" /> : null} {conClave ? t('Iniciar sesión') : t('Continuar con correo')}
              </button>
            </form>
            {problema && <p className={s.aviso}>{problema}</p>}
            {irAMiCuenta && (
              <button type="button" className={s.botonFino} onClick={() => miCuenta('cuenta')}>
                <ExternalLink size={16} aria-hidden="true" /> {t('Abrir Mi cuenta')}
              </button>
            )}
            <p className={s.enlaces}>
              {!conClave && (
                <>
                  <button type="button" className={s.enlace} onClick={usarClave}>
                    {t('Iniciar sesión con contraseña')}
                  </button>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <button type="button" className={s.enlace} onClick={() => miCuenta('crear')}>
                {t('Crear cuenta')}
              </button>
            </p>
          </>
        )}
        {error && <p className={s.aviso}>{error}</p>}
      </main>
      <footer className={s.pie}>
        <button type="button" className={s.enlaceGris} onClick={esteEquipo}>
          {t('Prefiero alojar kywai en mi propio ordenador')}
        </button>
      </footer>
    </div>
  )
}

/** Qué decir si no se pudo entrar (los de correo y contraseña, y los del enlace de siempre). */
function textoProblema(p: NonNullable<NubeClienteEstado['problem']>): string {
  if (p === 'credentials') return t('El correo o la contraseña no son correctos.')
  if (p === 'no_space') return t('Tu cuenta aún no tiene su espacio listo en kywai Cloud. Termina de prepararlo en Mi cuenta y vuelve a iniciar sesión.')
  if (p === 'unconfirmed') return t('Confirma primero tu correo con el enlace que te enviamos al crear la cuenta.')
  if (p === 'code') return t('El código no es correcto o caducó. Revísalo o pide otro correo.')
  if (p === 'email') return t('Introduce un correo válido.')
  if (p === 'terms') return t('Antes de entrar tienes que aceptar los términos nuevos en Mi cuenta.')
  return problemText(p)
}
