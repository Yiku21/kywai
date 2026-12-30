// «Chats web»: los chats gratis de otras empresas (DeepSeek, Qwen, Kimi…) abiertos dentro del Navegador de kywai, con
// la sesión de quien los usa. Escribe la persona, a mano: es lo mismo que una pestaña de su navegador. Los agentes de
// kywai NO pueden leer ni escribir en estas páginas (browser.ts lo impide), porque eso sería acceso automatizado y
// las condiciones de uso de la mayoría lo prohíben. Para que un agente use ese modelo está su API oficial.

export interface ChatWeb {
  /** Identificador estable (también lo que recibe «Cerrar sesión de este chat»). */
  id: string
  name: string
  /** Dónde se abre. */
  url: string
  /** Servidores de la web del chat (y sus subdominios): ahí los agentes no actúan. */
  hosts: string[]
  /** Si hay partes del mismo servidor que no son el chat (documentación): sus rutas, que sí se pueden leer. */
  openPaths?: RegExp
  /** Dominio de sus cookies, para «Cerrar sesión de este chat». */
  cookieDomain: string
  /** Qué buscar en el catálogo de agentes para hablarle desde el chat de kywai con su API oficial. */
  agentQuery: string
}

export const CHATS_WEB: ChatWeb[] = [
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com/', hosts: ['chat.deepseek.com'], cookieDomain: 'deepseek.com', agentQuery: 'DeepSeek' },
  { id: 'qwen', name: 'Qwen', url: 'https://chat.qwen.ai/', hosts: ['chat.qwen.ai'], cookieDomain: 'qwen.ai', agentQuery: 'Qwen' },
  { id: 'kimi', name: 'Kimi', url: 'https://www.kimi.com/', hosts: ['kimi.com'], openPaths: /^\/(code|docs)(\/|$)/, cookieDomain: 'kimi.com', agentQuery: 'Kimi' },
  { id: 'zai', name: 'Z.ai (GLM)', url: 'https://chat.z.ai/', hosts: ['chat.z.ai'], cookieDomain: 'z.ai', agentQuery: 'GLM' },
  { id: 'mistral', name: 'Mistral', url: 'https://chat.mistral.ai/', hosts: ['chat.mistral.ai'], cookieDomain: 'mistral.ai', agentQuery: 'Mistral' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/', hosts: ['gemini.google.com'], cookieDomain: 'google.com', agentQuery: 'Gemini' },
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', hosts: ['chatgpt.com', 'chat.openai.com'], cookieDomain: 'chatgpt.com', agentQuery: 'Codex' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/', hosts: ['claude.ai'], cookieDomain: 'claude.ai', agentQuery: 'Claude' }
]

/** Lo que recibe un agente que intenta usar una de estas páginas. */
export const CHAT_WEB_AGENT_BLOCK =
  'Esta página es un chat web del usuario, que lo usa a mano con su propia sesión. Los agentes no pueden leerla, hacer clic ni escribir en ella, ni usar ese chat por debajo: lo prohíben las condiciones de esas webs. Si necesitas ese modelo, dile al usuario que añada su agente de API oficial (⚙ → Ajustes → Agentes) y sigue con lo demás.'

/** El chat web al que pertenece una dirección (o null si no es de ninguno). */
export function chatWebOf(url: string): ChatWeb | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  for (const c of CHATS_WEB) {
    if (!c.hosts.some((h) => host === h || host.endsWith('.' + h))) continue
    if (c.openPaths?.test(u.pathname)) continue
    return c
  }
  return null
}

export function chatWebById(id: unknown): ChatWeb | null {
  return typeof id === 'string' ? (CHATS_WEB.find((c) => c.id === id) ?? null) : null
}
