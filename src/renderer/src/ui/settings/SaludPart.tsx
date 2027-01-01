import { useEffect, useMemo, useState } from 'react'
import { filasDeSalud, type ConexionDeSalud, type DatosDeSalud, type FilaDeSalud, type GrupoDeSalud } from '@shared/salud'
import { useData } from '@/store/cowork'
import { api, clientBridge } from '@/lib/api'
import { relativeTime } from '@/lib/format'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import s from './SaludPart.module.css'

const GRUPO: Record<GrupoDeSalud, string> = { agents: t('Agentes'), sync: t('Lo que se sincroniza'), connections: t('Conexiones'), devices: t('Dispositivos') }
const VACIO: Omit<DatosDeSalud, 'agents'> = { cuentas: [], carpetas: [], conexiones: [], mcp: [], dispositivos: [] }

/** Lo que falle o no exista en este kywai no quita lo demás. */
const o = <T,>(p: Promise<T> | undefined, si: T): Promise<T> => (p ? p.catch(() => si) : Promise.resolve(si))

async function leer(): Promise<Omit<DatosDeSalud, 'agents'>> {
  const [cal, carpetas, mcp, dispositivos, tg, sl, te, wa] = await Promise.all([
    o(api?.googleCalendario?.(), null as never),
    o(clientBridge()?.syncList?.(), []),
    o(api?.listMcpServers(), []),
    o(api?.listDevices(), []),
    o(api?.telegramStatus?.(), null as never),
    o(api?.slackStatus?.(), null as never),
    o(api?.teamsStatus?.(), null as never),
    o(api?.whatsappStatus?.(), null as never)
  ])
  const conexiones: ConexionDeSalud[] = []
  if (tg?.configured) conexiones.push({ id: 'telegram', nombre: 'Telegram', running: tg.running, error: tg.error })
  if (sl?.configured) conexiones.push({ id: 'slack', nombre: 'Slack', running: sl.running, error: sl.error })
  if (te?.signedIn) conexiones.push({ id: 'teams', nombre: 'Microsoft Teams', running: te.running, error: te.error })
  if (wa?.enabled) conexiones.push({ id: 'whatsapp', nombre: 'WhatsApp', running: wa.state === 'open', error: wa.error })
  return { cuentas: cal?.cuentas ?? [], carpetas, mcp, dispositivos, conexiones }
}

function texto(f: FilaDeSalud): string {
  if (f.detalle) return f.detalle
  const cuando = f.at ? relativeTime(f.at) : ''
  if (f.grupo === 'devices') return t('Visto {when}', { when: cuando })
  if (f.atrasada) return t('Sin sincronizar desde {when}', { when: cuando })
  if (f.grupo === 'sync' && f.estado !== 'off') return cuando ? t('Al día, {when}', { when: cuando }) : t('Aún sin sincronizar')
  if (f.estado === 'ok') return t('Funciona')
  if (f.estado === 'error') return t('Falla')
  return f.id.startsWith('mcp:') ? t('Sin probar') : t('Parado')
}

/** «Salud»: todo lo que kywai tiene conectado y cómo está. Solo lee lo que ya sabe; se refresca cada minuto mientras se ve. */
export function SaludPart() {
  const agents = useData((d) => d.agents)
  const order = useData((d) => d.agentOrder)
  const runtimes = useData((d) => d.runtimes)
  const [resto, setResto] = useState(VACIO)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let vivo = true
    const mirar = (): void => void leer().then((x) => {
      if (!vivo) return
      setResto(x)
      setNow(Date.now())
    })
    mirar()
    const id = window.setInterval(mirar, 60_000)
    return () => {
      vivo = false
      window.clearInterval(id)
    }
  }, [])
  const filas = useMemo(
    () => filasDeSalud({ ...resto, agents: order.map((id) => agents[id]).filter((a) => a?.enabled && !a.isSubagent).map((a) => ({ agent: a!, runtime: runtimes[a!.id] })) }, now),
    [resto, agents, order, runtimes, now]
  )
  const mal = filas.filter((f) => f.estado === 'error' || f.estado === 'warn').length
  return (
    <div className={s.salud}>
      <p className={cx(s.total, mal > 0 && s.totalMal)} role="status">
        {mal === 0 ? t('Todo lo conectado funciona') : mal === 1 ? t('1 cosa necesita un vistazo') : t('{n} cosas necesitan un vistazo', { n: mal })}
      </p>
      {(Object.keys(GRUPO) as GrupoDeSalud[]).map((g) => {
        const suyas = filas.filter((f) => f.grupo === g)
        return (
          suyas.length > 0 && (
            <section key={g} aria-label={GRUPO[g]}>
              <h4 className={s.grupo}>{GRUPO[g]}</h4>
              <ul className={s.lista}>
                {suyas.map((f) => (
                  <li key={f.id} className={s.fila}>
                    <span className={cx(s.punto, s[f.estado])} aria-hidden="true" />
                    <span className={s.nombre}>{f.nombre}</span>
                    <span className={s.detalle}>{texto(f)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        )
      })}
    </div>
  )
}
