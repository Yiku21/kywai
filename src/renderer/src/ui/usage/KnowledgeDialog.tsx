import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Blocks, BookOpenText, Brain, Check, FileText, Minus, ScrollText, Sparkles, X } from 'lucide-react'
import { agentKnowledge, type KnowledgeSourceId, type RepoInstructionFile } from '@shared/agentKnowledge'
import type { McpServerInfo } from '@shared/extensions'
import { useData } from '@/store/cowork'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useEscapeClose } from '../common/hooks'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import s from './UsageDialog.module.css'
import k from './KnowledgeDialog.module.css'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'

const SOURCE: Record<KnowledgeSourceId, { icon: typeof FileText; label: () => string; hint: () => string }> = {
  instructions: { icon: ScrollText, label: () => t('Instrucciones del proyecto'), hint: () => t('Lo que escribiste para todo el equipo') },
  repo: { icon: FileText, label: () => t('AGENTS.md y compañía'), hint: () => t('Las reglas de la carpeta del proyecto') },
  memory: { icon: Brain, label: () => t('Memoria'), hint: () => t('Decisiones, hechos y preferencias guardadas') },
  skills: { icon: Sparkles, label: () => t('Habilidades'), hint: () => t('Se cargan cuando hacen falta') },
  mcp: { icon: Blocks, label: () => t('Extensiones'), hint: () => t('Servidores MCP con herramientas') }
}
const ORDER: KnowledgeSourceId[] = ['instructions', 'repo', 'memory', 'skills', 'mcp']

/**
 * «Qué sabe cada agente» (idea de OpenCognit, 7 dic 2026): de dónde le llega a cada agente lo que sabe del proyecto y
 * una nota sobre 100 con lo que la baja, para entender por qué un agente hace algo raro y arreglarlo.
 */
export function KnowledgeDialog({ onClose }: { onClose: () => void }) {
  const rz = useResizableWin('sabe')
  const project = useData((d) => d.project)
  const instructions = useData((d) => d.instructions)
  const memory = useData((d) => d.memory)
  const agentsMap = useData((d) => d.agents)
  const order = useData((d) => d.agentOrder)
  const [repoFiles, setRepoFiles] = useState<RepoInstructionFile[]>([])
  const [skills, setSkills] = useState(0)
  const [mcp, setMcp] = useState<McpServerInfo[]>([])
  useEscapeClose(onClose)

  useEffect(() => {
    if (!api) return
    let alive = true
    if (project?.id && api.repoInstructionFiles) api.repoInstructionFiles(project.id).then((v) => alive && setRepoFiles(v), () => undefined)
    api.listSkills().then((v) => alive && setSkills(v.length), () => undefined)
    api.listMcpServers().then((v) => alive && setMcp(v), () => undefined)
    return () => {
      alive = false
    }
  }, [project?.id])

  const report = useMemo(
    () =>
      agentKnowledge({
        instructionsChars: instructions.trim().length,
        repoFiles,
        memory: { confirmed: memory.filter((m) => m.status === 'confirmed').length, provisional: memory.filter((m) => m.status === 'provisional').length },
        skills,
        mcp,
        agents: order.map((id) => agentsMap[id]).filter((a) => a?.enabled).map((a) => ({ id: a!.id, name: a!.name, color: a!.color, provider: a!.provider }))
      }),
    [instructions, repoFiles, memory, skills, mcp, order, agentsMap]
  )

  const count = (id: KnowledgeSourceId, n: number): string => {
    switch (id) {
      case 'instructions':
        return n ? t('Escritas') : t('Sin escribir')
      case 'repo':
        return n ? repoFiles.filter((f) => !f.pointer && !f.sameAs).map((f) => f.name).join(' · ') : t('Ninguno')
      case 'memory':
        return t('{n} recuerdos', { n })
      case 'skills':
        return t('{n} habilidades', { n })
      default:
        return t('{n} servidores', { n })
    }
  }

  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="knowledge-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(r.dialog, s.dialog)} style={rz.style}>
        <header className={r.head} onDoubleClick={titleDoubleClick(rz)}>
          <BookOpenText size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id="knowledge-title" className={r.title}>
              {t('Qué sabe cada agente')}
            </h2>
            <p className={r.subtitle}>{t('Lo que le llega a cada agente del equipo antes de empezar una tarea en este proyecto, y lo que falta.')}</p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={cx(s.body, k.body)}>
          <div className={k.flow}>
            <section className={k.col} aria-label={t('Fuentes')}>
              <h3 className={k.colTitle}>{t('01 · Fuentes')}</h3>
              {ORDER.map((id) => {
                const src = report.sources.find((x) => x.id === id)!
                const Icon = SOURCE[id].icon
                return (
                  <div key={id} className={cx(k.source, src.count === 0 && k.empty)}>
                    <Icon size={15} aria-hidden="true" />
                    <span className={k.sourceText}>
                      <b>{SOURCE[id].label()}</b>
                      <span>
                        {count(id, src.count)}
                        {src.tokens ? ` · ${t('≈ {n} tokens', { n: src.tokens })}` : ''}
                      </span>
                    </span>
                  </div>
                )
              })}
            </section>

            <section className={k.center} aria-label={t('Nota')}>
              <h3 className={k.colTitle}>{t('02 · Nota')}</h3>
              <div className={cx(k.grade, k[`g${report.grade}`])}>
                <span className={k.letter}>{report.grade}</span>
              </div>
              <strong className={k.score}>{t('{n} / 100', { n: report.score })}</strong>
              <span className={k.gradeText}>
                {report.grade === 'A' ? t('Excelente') : report.grade === 'B' ? t('Buena') : report.grade === 'C' ? t('Mejorable') : t('Frena al equipo')}
              </span>
            </section>

            <section className={k.col} aria-label={t('Tus agentes')}>
              <h3 className={k.colTitle}>{t('03 · Tus agentes')}</h3>
              {report.agents.length === 0 && <p className={s.empty}>{t('No hay agentes activados.')}</p>}
              {report.agents.map((a) => (
                <div key={a.id} className={k.agent} style={{ '--c': a.color } as CSSProperties}>
                  <span className={k.agentName}>
                    <span className={k.dot} aria-hidden="true" />
                    {a.name}
                  </span>
                  <span className={k.chips}>
                    {ORDER.map((id) => {
                      const on = a.gets.includes(id)
                      return (
                        <span key={id} className={cx(k.chip, on && k.chipOn)} title={SOURCE[id].label()}>
                          {on ? <Check size={11} aria-hidden="true" /> : <Minus size={11} aria-hidden="true" />}
                          {SOURCE[id].label()}
                        </span>
                      )
                    })}
                  </span>
                  <span className={k.agentNote}>
                    {a.nativeFile ? t('Lee {file} por su cuenta; kywai le pasa el resto.', { file: a.nativeFile }) : t('kywai le pasa las reglas en cada encargo.')}
                    {a.noMcp ? ` ${t('Su programa no admite extensiones.')}` : ''}
                  </span>
                </div>
              ))}
            </section>
          </div>

          <section className={k.deductions} aria-label={t('Qué baja la nota')}>
            <h3 className={k.colTitle}>{t('Qué baja la nota')}</h3>
            {report.deductions.length === 0 ? (
              <p className={s.empty}>{t('Nada: todos los agentes tienen lo que necesitan.')}</p>
            ) : (
              <ul className={k.list}>
                {report.deductions.map((d) => (
                  <li key={d.key + JSON.stringify(d.vars ?? {})}>
                    <span className={k.minus}>−{d.points}</span>
                    {t(d.key, d.vars)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      {rz.grips}
    </div>
  )
}

