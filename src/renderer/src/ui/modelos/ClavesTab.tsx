import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CircleCheck, ExternalLink, Eye, EyeOff, KeyRound, LoaderCircle, Plus } from 'lucide-react'
import type { AgentConfig, AgentId, EndpointModels } from '@shared/types'
import { normalizeEndpoint } from '@shared/agentEndpoint'
import { KEY_PROVIDERS, agentForProvider, chatModels, providerOfAgent, type KeyProvider } from '@shared/keyProviders'
import { installOrder, programToolOf } from '@shared/setupTool'
import { api, enEsteEquipo } from '@/lib/api'
import { lang, t } from '@/lib/i18n'
import { applyConfig, useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import type { OpenAgent } from './ModelosDialog'
import { AgentIcon } from './AgentIcon'
import { ModelPick, ProviderIcon } from './ModelPick'
import s from './Modelos.module.css'

function why(r: Exclude<EndpointModels, { ok: true }>, p: KeyProvider): string {
  if (r.reason === 'auth') return t('{name} no aceptó esa clave. Revisa que esté entera y vuelve a probar.', { name: p.id === 'custom' ? t('Ese servidor') : p.name })
  if (r.reason === 'empty') return t('Esa dirección responde, pero no tiene modelos.')
  if (r.reason === 'offline') return t('No responde. Comprueba la conexión y vuelve a probar.')
  return p.id === 'custom' ? t('Esa dirección no parece compatible con OpenAI (debe terminar en /v1).') : t('Esa clave no parece válida')
}

/** Instala el programa del agente (y lo que necesite antes) si no está en este equipo. */
async function installProgram(agent: AgentConfig): Promise<void> {
  const tool = programToolOf(agent)
  const tools = await api!.setupDetect()
  const main = tools.find((x) => x.id === tool)
  if (!main || main.installed) return
  const before = main.needs ? tools.find((x) => x.id === main.needs) : undefined
  for (const x of installOrder([...(before ? [before] : []), main])) {
    if (x.installed) continue
    if (!x.canInstall) throw new Error(t('No se pudo instalar {name}.', { name: x.label }))
    const r = await api!.setupInstall(x.id)
    if (!r.ok) throw new Error(r.message)
  }
}

/** Añade el agente del proveedor (o usa el que ya va con él) y le guarda la clave. Devuelve el agente. */
async function saveKey(p: KeyProvider, base: string, key: string, model: string): Promise<AgentConfig> {
  const a = api!
  const team = useCowork.getState().config.agents
  let agent = agentForProvider(p, team, base)
  const isNew = !agent
  if (!agent) {
    const before = new Set(team.map((x) => x.id))
    const name = p.via === 'endpoint' ? (p.id === 'custom' ? new URL(base).hostname.slice(0, 24) : p.name) : undefined
    const cfg = await a.addAgent({ presetId: p.preset, ...(name ? { name } : {}) })
    applyConfig(cfg)
    agent = cfg.agents.find((x) => !before.has(x.id))
    if (!agent) throw new Error(t('Error desconocido'))
  }
  try {
    if (p.via === 'gemini') await a.setupGeminiKey(key)
    else if (p.via === 'preset') await a.setAgentKey(agent.id, key)
    else await a.setAgentEndpoint!(agent.id, base, key, model)
  } catch (e) {
    // Sin su clave no sirve: no se deja a medias en el equipo.
    if (isNew) await a.removeAgent(agent.id).then(applyConfig, () => undefined)
    throw e
  }
  return agent
}

type Step = 'check' | 'add' | 'install' | 'try'
const STEP: Record<Step, string> = {
  check: t('Comprobando la clave…'),
  add: t('Añadiendo el agente…'),
  install: t('Instalando su programa…'),
  try: t('Probando que contesta…')
}

function AddKey({ openAgent, onSaved }: { openAgent: OpenAgent; onSaved: () => void }) {
  const [p, setP] = useState<KeyProvider>(KEY_PROVIDERS[0])
  const [key, setKey] = useState('')
  const [url, setUrl] = useState('')
  const [show, setShow] = useState(false)
  const [step, setStep] = useState<Step | null>(null)
  const [models, setModels] = useState<string[] | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string; agentId?: AgentId } | null>(null)
  const base = p.base || (normalizeEndpoint(url) ?? '')

  const reset = (): void => {
    setModels(null)
    setMsg(null)
  }
  const choose = (next: KeyProvider): void => {
    setP(next)
    setKey('')
    reset()
  }

  async function add(model: string): Promise<void> {
    let agent: AgentConfig | undefined
    setMsg(null)
    try {
      setStep('add')
      agent = await saveKey(p, base, key.trim(), model)
      setKey('')
      setModels(null)
      onSaved()
      setStep('install')
      await installProgram(agent)
      setStep('try')
      const r = await api!.checkAgent(agent.id, lang())
      setMsg(
        r.ok
          ? { ok: true, text: t('Listo: {name} ya está en tu equipo y contesta.', { name: agent.name }) }
          : { ok: false, agentId: agent.id, text: t('La clave está guardada, pero {name} no contestó: {why}', { name: agent.name, why: r.error ?? '' }) }
      )
    } catch (e) {
      setMsg({ ok: false, agentId: agent?.id, text: errorText(e) })
    } finally {
      setStep(null)
    }
  }

  async function check(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!api?.tryProviderKey || step) return
    reset()
    setStep('check')
    let r: EndpointModels
    try {
      r = await api.tryProviderKey(p.id, key.trim(), base)
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) })
      setStep(null)
      return
    }
    setStep(null)
    if (!r.ok) return setMsg({ ok: false, text: why(r, p) })
    // Con Gemini y Anthropic su programa ya trae modelo; en los demás se elige de la lista.
    if (p.via !== 'endpoint') return add('')
    setModels(chatModels(r.models))
  }

  const ready = p.id === 'custom' ? !!base : !!key.trim()
  return (
    <section className={s.section} aria-labelledby="modelos-nueva">
      <div className={s.sectionHead}>
        <h3 id="modelos-nueva">{t('Añadir una clave')}</h3>
      </div>
      <div className={s.tiles} role="radiogroup" aria-label={t('Proveedor')}>
        {KEY_PROVIDERS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={x.id === p.id} className={cx(s.tile, x.id === p.id && s.tileOn)} disabled={!!step} onClick={() => choose(x)}>
            <ProviderIcon p={x} />
            {x.id === 'custom' ? t('Otro servidor') : x.name}
          </button>
        ))}
      </div>
      <form className={s.form} onSubmit={(e) => void check(e)}>
        {p.id === 'custom' && (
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
        <span className={cx(s.input, s.keyBox)}>
          <input
            type={show ? 'text' : 'password'}
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              reset()
            }}
            placeholder={p.id === 'custom' ? t('Clave (si la pide)') : t('Pega aquí la clave de {name}', { name: p.name })}
            aria-label={t('Clave')}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={show ? t('Ocultar la clave') : t('Ver la clave')} title={show ? t('Ocultar la clave') : t('Ver la clave')} onClick={() => setShow(!show)}>
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </span>
        <div className={s.formFoot}>
          {p.keyUrl && (
            <button type="button" className={s.link} onClick={() => void api?.openExternal(p.keyUrl!)}>
              {t('Conseguir una clave')} <ExternalLink size={12} aria-hidden="true" />
            </button>
          )}
          <span className={s.sub}>{t('Se guarda cifrada en este equipo. Con clave, {name} te cobra lo que uses.', { name: p.id === 'custom' ? t('ese servidor') : p.name })}</span>
          <button type="submit" className={cx(u.btn, u.btnPrimary, s.push)} disabled={!ready || !!step}>
            {step && <LoaderCircle size={14} className={u.spin} aria-hidden="true" />}
            {step ? STEP[step] : p.via === 'endpoint' ? t('Comprobar y ver modelos') : t('Comprobar y añadir')}
          </button>
        </div>
      </form>
      {msg && (
        <div className={cx(s.notice, !msg.ok && s.noticeBad)} role={msg.ok ? 'status' : 'alert'}>
          <span className={s.noticeText}>
            {msg.ok && <CircleCheck size={14} aria-hidden="true" />} {msg.text}
          </span>
          {msg.agentId && (
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => openAgent(msg.agentId)}>
              {t('Configurar')}
            </button>
          )}
        </div>
      )}
      {models && (
        <div className={s.pickModel}>
          <p className={s.sub}>
            <CircleCheck size={14} aria-hidden="true" className={s.okIcon} /> {t('Conectado. Elige con qué modelo trabaja; luego puedes cambiarlo.')}
          </p>
          <ModelPick models={models} disabled={!!step} onPick={(m) => void add(m)} />
        </div>
      )}
    </section>
  )
}

export function ClavesTab({ openAgent }: { openAgent: OpenAgent }) {
  const agents = useCowork((st) => st.config.agents)
  const [ids, setIds] = useState<AgentId[] | null>(null)
  const load = useCallback(() => {
    if (!enEsteEquipo) return
    api?.savedAgentKeys?.().then(setIds, () => setIds([]))
  }, [])
  // También al volver de «Configurar», donde se puede cambiar o quitar una clave (cambia la configuración).
  useEffect(load, [load, agents])
  const mine = useMemo(() => agents.filter((a) => ids?.includes(a.id)), [agents, ids])

  // En la web, el móvil o la nube las claves se escriben en «Añadir un agente», que sabe dónde guardarlas en cada caso.
  if (!enEsteEquipo) {
    return (
      <div className={cx(u.empty, s.panel)}>
        <span className={u.emptyIcon} aria-hidden="true">
          <KeyRound size={20} />
        </span>
        <span className={u.emptyTitle}>{t('Añade la clave junto con su agente')}</span>
        <span className={u.emptyText}>{t('Elige el agente y kywai te dice dónde poner su clave. Las que ya tienes no se enseñan desde aquí.')}</span>
        <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => openAgent()}>
          <Plus size={14} aria-hidden="true" /> {t('Añadir un agente')}
        </button>
      </div>
    )
  }
  return (
    <div className={s.split}>
      <section className={s.section} aria-labelledby="modelos-claves">
        <div className={s.sectionHead}>
          <h3 id="modelos-claves">{t('Tus claves')}</h3>
        </div>
        <ul className={s.rows}>
          {mine.map((a) => {
            const p = providerOfAgent(a)
            return (
              <li key={a.id} className={s.row}>
                {p ? <ProviderIcon p={p} /> : <AgentIcon agent={a} size={24} />}
                <span className={s.rowText}>
                  <strong>{a.name}</strong>
                  <span className={s.sub}>{[a.cli?.endpoint && !p ? a.cli.endpoint : null, a.modelLabel || a.model].filter(Boolean).join(' · ') || t('El de su programa')}</span>
                </span>
                <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => openAgent(a.id)} aria-label={t('Configurar {name}', { name: a.name })}>
                  {t('Configurar')}
                </button>
              </li>
            )
          })}
          {ids && mine.length === 0 && (
            <li className={u.empty}>
              <span className={u.emptyIcon} aria-hidden="true">
                <KeyRound size={20} />
              </span>
              <span className={u.emptyTitle}>{t('Aún no tienes claves')}</span>
              <span className={u.emptyText}>{t('No hacen falta si usas tus suscripciones. Con una clave puedes sumar modelos de otros proveedores.')}</span>
            </li>
          )}
        </ul>
      </section>
      <AddKey openAgent={openAgent} onSaved={load} />
    </div>
  )
}
