import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, LoaderCircle, Plus, Server, Trash2 } from 'lucide-react'
import type { AgentConfig } from '@shared/types'
import { MAX_PROVIDERS, providerName, providersOf, takesProviders, type AgentProvider, type AgentProviderChange } from '@shared/agentProviders'
import { ENDPOINT_PRESETS, normalizeEndpoint } from '@shared/agentEndpoint'
import { KEY_PROVIDERS, chatModels, type KeyProvider } from '@shared/keyProviders'
import { api, enEsteEquipo, isCloud } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import type { OpenAgent } from './ModelosDialog'
import { AgentIcon } from './AgentIcon'
import { ModelPick, ProviderIcon } from './ModelPick'
import s from './Modelos.module.css'

type Option = Pick<KeyProvider, 'id' | 'name' | 'logo' | 'base' | 'keyUrl'> & { local?: boolean }

const LOCAL: Option[] = [
  { id: 'custom', name: 'OmniRoute', base: ENDPOINT_PRESETS.omniroute.url, local: true },
  { id: 'custom', name: 'Ollama', base: ENDPOINT_PRESETS.ollama.url, local: true }
]
const ONLINE: Option[] = KEY_PROVIDERS.filter((p) => p.via === 'endpoint')
// Desde kywai Cloud no se llega a lo que haya en tu equipo.
const OPTIONS: Option[] = isCloud ? ONLINE : [...ONLINE.filter((p) => p.base), ...LOCAL, ...ONLINE.filter((p) => !p.base)]

const optionOf = (base: string): Option => OPTIONS.find((p) => p.base === base) ?? { id: 'custom', name: providerName(base), base }

function AddProvider({ agent, onDone }: { agent: AgentConfig; onDone: () => void }) {
  const [at, setAt] = useState(0)
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [models, setModels] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const p = OPTIONS[at]!
  const base = p.base || (normalizeEndpoint(url) ?? '')
  const saved = providersOf(agent).find((x) => x.base === base)
  const needsKey = !!p.base && !p.local && !saved?.hasKey
  const reset = (): void => {
    setModels(null)
    setError('')
  }

  async function find(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (busy) return
    reset()
    setBusy(true)
    try {
      const r = await api!.agentEndpointModels!(agent.id, base, key.trim())
      if (r.ok) setModels(chatModels(r.models))
      else if (r.reason === 'auth') setError(t('Esa dirección no aceptó la clave. Revísala y vuelve a buscar.'))
      else if (r.reason === 'empty') setError(t('Esa dirección responde, pero no tiene modelos.'))
      else if (r.reason === 'offline') setError(t('No responde. Comprueba la conexión y vuelve a probar.'))
      else setError(t('Esa dirección no parece compatible con OpenAI (debe terminar en /v1).'))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function add(model: string): Promise<void> {
    setBusy(true)
    setError('')
    try {
      await api!.changeAgentProvider!(agent.id, { do: 'add', base, key: key.trim(), model })
      onDone()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <div className={s.panel}>
      <form className={s.form} onSubmit={(e) => void find(e)}>
        <div className={s.tiles} role="radiogroup" aria-label={t('Proveedor')}>
          {OPTIONS.map((x, i) => (
            <button
              key={x.name}
              type="button"
              role="radio"
              aria-checked={i === at}
              className={cx(s.tile, i === at && s.tileOn)}
              disabled={busy}
              onClick={() => {
                setAt(i)
                setKey('')
                reset()
              }}
            >
              <ProviderIcon p={x} />
              {x.base ? x.name : t('Otro servidor')}
            </button>
          ))}
        </div>
        {!p.base && (
          <input
            className={s.input}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              reset()
            }}
            placeholder="https://…/v1"
            aria-label={t('Dirección')}
            autoComplete="off"
            spellCheck={false}
          />
        )}
        <input
          className={s.input}
          type="password"
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            reset()
          }}
          placeholder={saved?.hasKey ? t('Clave guardada. Pega otra solo si quieres cambiarla.') : needsKey ? t('Pega aquí la clave de {name}', { name: p.name }) : t('Clave (si la pide)')}
          aria-label={t('Clave')}
          autoComplete="off"
          spellCheck={false}
        />
        <div className={s.formFoot}>
          {p.keyUrl && (
            <button type="button" className={s.link} onClick={() => void api?.openExternal(p.keyUrl!)}>
              {t('Conseguir una clave')} <ExternalLink size={12} aria-hidden="true" />
            </button>
          )}
          <span className={s.sub}>{!p.local && t('Se guarda cifrada. Con clave, el proveedor te cobra lo que uses.')}</span>
          <button type="button" className={cx(u.btn, u.btnGhost)} onClick={onDone}>
            {t('Cancelar')}
          </button>
          <button type="submit" className={cx(u.btn, u.btnPrimary)} disabled={busy || !base || (needsKey && !key.trim())}>
            {busy && <LoaderCircle size={14} className={u.spin} aria-hidden="true" />}
            {t('Buscar modelos')}
          </button>
        </div>
      </form>
      {error && (
        <p className={s.bad} role="alert">
          {error}
        </p>
      )}
      {models && (
        <div className={s.pickModel}>
          <p className={s.sub}>{t('Elige con qué modelo trabaja {name} en este proveedor.', { name: agent.name })}</p>
          <ModelPick models={models} disabled={busy} onPick={(m) => void add(m)} />
        </div>
      )}
    </div>
  )
}

function AgentProviders({ agent }: { agent: AgentConfig }) {
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const list = providersOf(agent)
  const inUse = agent.cli?.endpoint
  const change = async (c: AgentProviderChange): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      await api!.changeAgentProvider!(agent.id, c)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const row = (p: AgentProvider, i: number) => {
    const o = optionOf(p.base)
    const using = p.base === inUse
    const first = inUse ? 1 : 0
    return (
      <li key={p.base} className={s.row}>
        <ProviderIcon p={o} />
        <span className={s.rowText}>
          <strong>
            {o.name} {using && <span className={s.tag}>{t('En uso')}</span>}
          </strong>
          <span className={s.sub}>{p.model}</span>
        </span>
        {!using && (
          <span className={s.provActs}>
            <button type="button" role="switch" aria-checked={!p.manual} aria-label={t('Usar {name} si falla otro', { name: o.name })} className={s.reserve} disabled={busy} onClick={() => void change({ do: 'reserve', base: p.base, on: !!p.manual })}>
              {t('De reserva')}
              <span className={cx(u.switch, !p.manual && u.switchOn)} aria-hidden="true" />
            </button>
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Subir {name}', { name: o.name })} title={t('Subir')} disabled={busy || i <= first} onClick={() => void change({ do: 'move', base: p.base, by: -1 })}>
              <ArrowUp size={15} />
            </button>
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Bajar {name}', { name: o.name })} title={t('Bajar')} disabled={busy || i === list.length - 1} onClick={() => void change({ do: 'move', base: p.base, by: 1 })}>
              <ArrowDown size={15} />
            </button>
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Quitar {name}', { name: o.name })} title={t('Quitar')} disabled={busy} onClick={() => void change({ do: 'remove', base: p.base })}>
              <Trash2 size={15} />
            </button>
            <button type="button" className={cx(u.btn, u.btnSm)} disabled={busy} aria-label={t('Usar {name}', { name: o.name })} onClick={() => void change({ do: 'use', base: p.base })}>
              {t('Usar')}
            </button>
          </span>
        )}
      </li>
    )
  }

  return (
    <section className={s.section} aria-label={agent.name}>
      <div className={s.sectionHead}>
        <AgentIcon agent={agent} size={24} program />
        <h3>{agent.name}</h3>
        {!adding && list.length < MAX_PROVIDERS && (
          <button type="button" className={cx(u.btn, u.btnSm, s.push)} aria-label={t('Añadir un proveedor a {name}', { name: agent.name })} onClick={() => setAdding(true)}>
            <Plus size={13} aria-hidden="true" /> {t('Añadir proveedor')}
          </button>
        )}
      </div>
      {!inUse && <p className={s.sub}>{list.length ? t('Ahora va con su cuenta o su propia clave. Pulsa «Usar» para trabajar con uno de estos.') : t('Va con su cuenta o su propia clave. Añade un proveedor para poder cambiar con un clic.')}</p>}
      {list.length > 0 && <ul className={s.rows}>{list.map(row)}</ul>}
      {error && (
        <p className={s.bad} role="alert">
          {error}
        </p>
      )}
      {adding && <AddProvider agent={agent} onDone={() => setAdding(false)} />}
    </section>
  )
}

/** «Proveedores»: los que tiene guardados cada agente, cuál usa y con cuál sigue si ese falla. */
export function ProveedoresTab({ openAgent }: { openAgent: OpenAgent }) {
  const all = useCowork((st) => st.config.agents)
  const agents = all.filter(takesProviders)
  // Desde la web de un equipo no se escriben claves; en la app de ese equipo y en kywai Cloud, sí.
  const here = enEsteEquipo || isCloud
  if (!here || !agents.length) {
    return (
      <div className={cx(u.empty, s.panel)}>
        <span className={u.emptyIcon} aria-hidden="true">
          <Server size={20} />
        </span>
        <span className={u.emptyTitle}>{here ? t('Aún no tienes un agente que cambie de proveedor') : t('Cambia de proveedor desde la app de ese equipo')}</span>
        <span className={u.emptyText}>{here ? t('Qwen Code, Aider, Goose y gptme pueden trabajar con varios proveedores y pasar al siguiente si uno falla.') : t('Los proveedores llevan clave, y las claves solo se cambian en el equipo donde están guardadas.')}</span>
        {here && (
          <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => openAgent()}>
            <Plus size={14} aria-hidden="true" /> {t('Añadir un agente')}
          </button>
        )}
      </div>
    )
  }
  return (
    <>
      <p className={s.sub}>{t('Cambia de proveedor con un clic. Si el que está en uso falla, el agente sigue con el siguiente que tenga «De reserva» encendido, por orden, y te avisa. Esos proveedores pueden cobrarte lo que use.')}</p>
      {agents.map((a) => (
        <AgentProviders key={a.id} agent={a} />
      ))}
    </>
  )
}
