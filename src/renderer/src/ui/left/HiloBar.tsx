// Hilos en el chat: la cabecera de un hilo abierto y las
// tarjetas que salen en el chat principal. Un hilo es una conversación hija del chat principal
// (src/main/hilos.ts): abrirlo es abrir esa conversación; escribir en ella es escribirle al hilo.
import { useState } from 'react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import type { ChatMessage, ConversationSummary } from '@shared/types'
import type { HiloMember, HiloState } from '@shared/hilos'
import { api } from '@/lib/api'
import { useCowork, useData } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import { useHilos } from './useHilos'
import { useWorkspace } from './workspaceStore'
import { AgentAvatar } from '../common/AgentBits'
import { useAgentLookup } from '../common/agents'
import s from './HiloBar.module.css'
import { t } from '@/lib/i18n'

export function hiloStateLabel(state: HiloState): string {
  switch (state) {
    case 'te_necesita':
      return t('Te necesita')
    case 'trabajando':
      return t('Trabajando')
    case 'fallo':
      return t('Falló')
    case 'listo':
      // Terminado pero sin cerrar: espera que lo mires (como «Ready for review» en Claude).
      return t('Para revisar')
    case 'resuelto':
      return t('Resuelto')
  }
}

export function Dot({ state }: { state: HiloState }) {
  return <span className={cx(s.dot, s[`dot_${state}`])} aria-hidden="true" />
}

/**
 * El equipo de un hilo, sin abrirlo (mejora 2, 25 dic): cada agente con sus partes, quién lo revisa y, si kywai
 * cambió el agente que puso el orquestador, por qué. Lo que está corriendo ahora lleva un punto.
 */
export function useAgentName(): (id: string) => string {
  const agents = useCowork((st) => st.config.agents)
  const live = useData((d) => d.agents)
  // Una copia o un becario («codex-becario-1») se nombra como lo ve el espacio mientras vive («Codex 2»); ya retirado,
  // por el agente del que salió, nunca con su id.
  return (id: string): string => {
    const found = live[id] ?? agents.find((a) => a.id === id)
    if (found?.name) return found.name
    const cut = id.indexOf('-becario-')
    const owner = cut > 0 ? agents.find((a) => a.id === id.slice(0, cut)) : undefined
    return owner ? t('Ayudante de {name}', { name: owner.name }) : cut > 0 ? t('Ayudante') : id
  }
}

export function HiloTeam({ team }: { team?: HiloMember[] }) {
  const name = useAgentName()
  const lookup = useAgentLookup()
  if (!team?.length) return null
  return (
    <ul className={s.team} data-testid="hilo-team" aria-label={t('Equipo del hilo')}>
      {team.map((m) => {
        const why = m.why ?? t('Lo eligió el orquestador')
        const parts = m.parts.join(' · ')
        const instead = m.instead ? t('en lugar de {name}', { name: name(m.instead) }) : ''
        const review = m.reviewer ? t('revisa {name}', { name: name(m.reviewer) }) : ''
        return (
          <li key={m.agentId} className={s.member} title={`${name(m.agentId)}: ${parts}${review ? ` (${review})` : ''}. ${why}`}>
            {/* El icono de cada agente (26 dic 2026); el que trabaja ahora lleva el punto azul encima. */}
            <span className={s.memberIcon}>
              <AgentAvatar look={lookup(m.agentId)} size={18} />
              {m.working && <span className={cx(s.dot, s.dot_trabajando, s.memberLive)} aria-label={t('Trabajando')} />}
            </span>
            <strong>{name(m.agentId)}</strong>
            <span className={s.memberParts}>{parts}</span>
            {instead && <span className={s.memberReview}>{instead}</span>}
            {review && <span className={s.memberReview}>{review}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Lo que se está haciendo ahora en un hilo (26 dic 2026): cada agente que trabaja en él, con su icono, y la parte
 * que lleva. Nada si no hay nadie trabajando.
 */
export function HiloNow({ team, compact }: { team?: HiloMember[]; compact?: boolean }) {
  const lookup = useAgentLookup()
  const name = useAgentName()
  const working = (team ?? []).filter((m) => m.working)
  if (!working.length) return null
  // Una línea por cada parte en marcha: un agente puede llevar varias a la vez con copias suyas.
  const rows = working.flatMap((m) => (m.now?.length ? m.now.map((part) => ({ agentId: m.agentId, part })) : [{ agentId: m.agentId, part: m.parts.join(' · ') }]))
  // En la tarjeta de la lista va dentro de un botón, donde una lista no cabe (se lee mal): ahí son líneas de texto.
  const List = compact ? 'span' : 'ul'
  const Item = compact ? 'span' : 'li'
  return (
    <List className={cx(s.now, compact && s.nowCompact)} data-testid="hilo-now" {...(compact ? {} : { 'aria-label': t('Trabajando ahora') })}>
      {rows.length > 1 && <Item className={s.nowCount}>{t('{n} tareas a la vez', { n: rows.length })}</Item>}
      {rows.map((m, i) => {
        const who = name(m.agentId)
        const part = m.part
        return (
          <Item key={`${m.agentId}-${i}`} className={s.nowItem} title={part ? `${who}: ${part}` : who}>
            <AgentAvatar look={lookup(m.agentId)} size={compact ? 16 : 20} />
            <strong className={s.nowName}>{who}</strong>
            {part && <span className={s.nowPart}>{part}</span>}
          </Item>
        )
      })}
    </List>
  )
}

/** Abre la conversación de un hilo (o la del chat principal) en el chat. */
export async function openChat(projectId: string, conversationId: string): Promise<void> {
  if (!api) return
  useCowork.getState().loadProjectState(await api.openConversation(projectId, conversationId))
  useCowork.getState().setLeftTab('chat')
}

/** Arriba del chat cuando lo que tienes abierto es un hilo: volver al chat principal, y cómo va (se cierra solo). */
export function HiloHeader() {
  const project = useCowork((st) => st.live.project)
  const conversation = useCowork((st) => st.live.conversation)
  const hilos = useHilos(project?.id)
  const info = conversation?.hilo
  if (!api || !project || !conversation || !info) return null
  const me = hilos.find((c) => c.id === conversation.id)
  // Sin botón de cerrar (27 dic 2026): lo cierra quien coordina cuando está terminado y se reabre si le escribes.
  const state: HiloState = me?.hilo?.state ?? (info.resolved ? 'resuelto' : 'listo')
  return (
    <div className={s.header} data-testid="hilo-header">
      {info.parentId && (
        <button type="button" className={s.back} onClick={() => void openChat(project.id, info.parentId!)} title={t('Volver al chat principal')}>
          <ArrowLeft size={14} aria-hidden="true" />
          {t('Chat principal')}
        </button>
      )}
      <span className={s.headerTitle}>{conversation.title}</span>
      <span className={cx(s.badge, s[`badge_${state}`])}>{hiloStateLabel(state)}</span>
      {me?.hilo?.team?.length ? (
        <div className={s.headerTeam}>
          <HiloTeam team={me.hilo.team} />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Un aviso de hilos en el chat principal (como en Claude, el equipo 27 dic 2026): una frase entera por hilo y un enlace para
 * abrirlo, sin repetir su tarjeta (la tarjeta sale una sola vez, cuando se abre el hilo).
 */
export function HiloNoticeLines({ projectId, items, linksOnly = false }: { projectId: string; items: NonNullable<ChatMessage['hilos']>; linksOnly?: boolean }) {
  const hilos = useHilos(projectId)
  const showHilo = useWorkspace((w) => w.showHilo)
  return (
    <span className={s.noticeLines}>
      {items.map((h) => {
        const c = hilos.find((x) => x.id === h.conversationId)
        // El punto va al día (si ya le contestaste, deja de decir «te necesita»); sin hilo (borrado), sin enlace.
        const state: HiloState | undefined = c?.hilo?.state
        return (
          <span key={h.conversationId} className={s.noticeLine}>
            {state && <span className={cx(s.dot, s[`dot_${state}`], s.noticeDot)} role="img" aria-label={hiloStateLabel(state)} title={hiloStateLabel(state)} />}
            <span>
              {/* Con voz de quien coordina, su frase ya va en el mensaje: aquí solo el hilo y su enlace. */}
              {linksOnly ? c?.title ?? t('Hilo') : h.note ?? c?.title ?? t('Hilo')}{' '}
              {c && (
                <button type="button" className={s.noticeOpen} onClick={() => showHilo(h.conversationId)} title={t('Lo abre en el panel de la derecha, junto a este chat')}>
                  {t('Abrir hilo')}
                </button>
              )}
            </span>
          </span>
        )
      })}
    </span>
  )
}

/** Las tarjetas de un mensaje del chat principal: el hilo que abrió o al que fue tu mensaje, con su estado al día. */
export function HiloCards({ projectId, items, messageId }: { projectId: string; items: NonNullable<ChatMessage['hilos']>; messageId?: string }) {
  const hilos = useHilos(projectId)
  const conversation = useCowork((st) => st.live.conversation)
  // «Abrir hilo» lo abre en el panel de la derecha (vista 2): el chat principal se queda donde está.
  const showHilo = useWorkspace((w) => w.showHilo)
  return (
    <div className={s.cards}>
      {items.map((it) => {
        const c: ConversationSummary | undefined = hilos.find((h) => h.id === it.conversationId)
        const state: HiloState = c?.hilo?.state ?? 'listo'
        const gone = !c
        const fromTitle = it.from ? hilos.find((h) => h.id === it.from)?.title : undefined
        const sub = it.fuera
          ? it.stayed
            ? t('Lo hace este hilo: el otro se dio por resuelto')
            : it.sent
              ? t('Tu mensaje fue a este hilo, tal cual lo escribiste')
              : ''
          : it.origin
            ? t('Hilo del que salió este')
            : it.sent
              ? t('Tu mensaje fue a este hilo, tal cual lo escribiste')
              : ''
        // Tu mensaje a un hilo que ya tiene su tarjeta arriba: una línea con el enlace, sin repetir la tarjeta (como en Claude).
        if (it.sent && !it.fuera && !gone)
          return (
            <span key={it.conversationId} className={s.noticeLine}>
              <span className={cx(s.dot, s[`dot_${state}`], s.noticeDot)} role="img" aria-label={hiloStateLabel(state)} title={hiloStateLabel(state)} />
              <span>
                {t('Va en el hilo «{title}».', { title: c?.title ?? t('Hilo') })}{' '}
                <button type="button" className={s.noticeOpen} disabled={conversation?.id === it.conversationId} onClick={() => showHilo(it.conversationId)} title={t('Lo abre en el panel de la derecha, junto a este chat')}>
                  {t('Abrir hilo')}
                </button>
              </span>
            </span>
          )
        return (
          <div key={it.conversationId} className={s.card}>
            {/* Como en Claude: un punto con el estado del hilo, no el icono de rama (27 dic 2026). */}
            <span className={cx(s.dot, s[`dot_${state}`], s.cardDot)} aria-hidden="true" />
            <div className={s.cardBody}>
              <span className={s.cardTitle}>{c?.title ?? t('Hilo')}</span>
              {sub && <span className={s.cardSub}>{sub}</span>}
              {fromTitle && <span className={s.cardSub}>{t('Salió de: {title}', { title: fromTitle })}</span>}
              <HiloTeam team={c?.hilo?.team} />
            </div>
            {!gone && (
              <span className={s.cardActions}>
                <span className={cx(s.badge, s[`badge_${state}`])}>{hiloStateLabel(state)}</span>
                {it.fuera && !it.stayed && !it.sent && messageId && conversation && <DoHere projectId={projectId} conversationId={conversation.id} messageId={messageId} hilo={it.conversationId} />}
                <button
                  type="button"
                  className={s.open}
                  disabled={conversation?.id === it.conversationId}
                  onClick={() => showHilo(it.conversationId)}
                  title={t('Lo abre en el panel de la derecha, junto a este chat')}
                >
                  {t('Abrir hilo')}
                </button>
              </span>
            )}
            {gone && <X size={14} aria-hidden="true" className={s.goneIcon} />}
          </div>
        )
      })}
    </div>
  )
}

/**
 * «Hacerlo aquí» (26 dic 2026): el otro hilo se para y se da por resuelto, y tu mensaje se repite aquí para que lo
 * haga este hilo. Si ese hilo ya cambió archivos, primero pregunta aquí mismo (sin ventanas que paren la app).
 */
function DoHere({ projectId, conversationId, messageId, hilo }: { projectId: string; conversationId: string; messageId: string; hilo: string }) {
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const go = async (confirmed: boolean): Promise<void> => {
    if (!api || busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await api.hiloDoHere({ projectId, conversationId, messageId, hilo, ...(confirmed ? { confirmed: true } : {}) })
      setAsk('confirm' in r ? r.confirm : null)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  if (ask !== null)
    return (
      <span className={s.doHereAsk} role="group" aria-label={t('Hacerlo aquí')}>
        <span>{t('El otro hilo ya está trabajando o cambió archivos ({n} tareas). ¿Lo paro y lo hago aquí?', { n: ask })}</span>
        <button type="button" className={s.open} disabled={busy} onClick={() => void go(true)} autoFocus>
          {t('Sí, hacerlo aquí')}
        </button>
        <button type="button" className={s.open} disabled={busy} onClick={() => setAsk(null)}>
          {t('Dejarlo allí')}
        </button>
      </span>
    )
  return (
    <>
      <button type="button" className={s.open} disabled={busy} onClick={() => void go(false)} title={t('Para el otro hilo y lo hace este, con tu mismo mensaje')}>
        {t('Hacerlo aquí')}
      </button>
      {error && <span className={s.doHereError} role="alert">{error}</span>}
    </>
  )
}

/**
 * «Hilos que propongo» (vista 4, 26 dic 2026): lo que quien coordina sugiere sin abrir. «Iniciar» abre ese hilo (y lo
 * enseña en el panel); «Iniciar todos», los que queden. Uno ya iniciado lleva a su hilo.
 */
export function HiloProposals({ m }: { m: ChatMessage }) {
  const conversation = useCowork((st) => st.live.conversation)
  const hilosOn = useCowork((st) => st.config.hilos !== false)
  const showHilo = useWorkspace((w) => w.showHilo)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const all = m.hiloProposals ?? []
  // Un plan cambiado o descartado deja de ofrecerlos (el plan nuevo los vuelve a proponer si siguen valiendo); solo
  // quedan los que ya se iniciaron, para verlos.
  const stale = m.proposal?.status === 'revised' || m.proposal?.status === 'rejected'
  const items = all.map((p, i) => ({ p, i })).filter(({ p }) => !stale || !!p.startedId)
  const cid = conversation?.id
  // Con los hilos apagados en Ajustes no se ofrecen (no se verían al abrirlos).
  if (!items.length || !hilosOn) return null
  const left = items.filter(({ p }) => !p.startedId).length
  async function start(index?: number): Promise<void> {
    if (!api || !cid || busy) return
    setBusy(true)
    setError(null)
    try {
      const opened = await api.hiloStartProposals({ projectId: m.projectId, conversationId: cid, messageId: m.id, ...(index !== undefined ? { index } : {}) })
      if (index !== undefined && opened[0]) showHilo(opened[0])
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={s.proposals} data-testid="hilos-propuestos">
      <span className={s.proposalsLabel}>{t('Hilos que propongo')}</span>
      <ul className={s.proposalList}>
        {items.map(({ p, i }) => (
          <li key={`${i}-${p.title}`} className={s.proposal} title={p.brief}>
            <span className={cx(s.dot, s.proposalIcon)} aria-hidden="true" />
            <span className={s.proposalTitle}>{p.title}</span>
            {p.startedId ? (
              <button type="button" className={s.proposalGo} onClick={() => showHilo(p.startedId!)}>
                {t('Ver hilo')}
              </button>
            ) : (
              <button type="button" className={s.proposalGo} disabled={busy || !api} onClick={() => void start(i)}>
                {t('Iniciar')}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {left > 1 && (
        <button type="button" className={s.proposalAll} disabled={busy || !api} onClick={() => void start()}>
          {t('Iniciar todos')}
        </button>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
