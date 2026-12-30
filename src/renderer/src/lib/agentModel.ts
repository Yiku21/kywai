import type { AgentConfig, ModelOption } from '@shared/types'
import { api } from './api'
import { t } from './i18n'

/** Cómo se lee un modelo en las listas: «Opus (último: 5.6)» o su nombre a secas. Corto: en las tarjetas hay poco sitio. */
export function modelText(o: ModelOption): string {
  return o.now ? t('{name} (último: {now})', { name: o.label, now: o.now.replace(`${o.label} `, '') }) : o.label
}

/** Cambia el modelo habitual de un agente sin tocar el ligero ni el fuerte. */
export async function saveAgentModel(agent: AgentConfig, model: string, label: string): Promise<void> {
  await api?.setAgentModels({
    agentId: agent.id,
    light: agent.lightModel ? { model: agent.lightModel, label: agent.lightModelLabel ?? agent.lightModel } : null,
    standard: { model, label },
    strong: agent.strongModel ? { model: agent.strongModel, label: agent.strongModelLabel ?? agent.strongModel } : null
  })
}
