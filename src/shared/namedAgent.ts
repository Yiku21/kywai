// ¿El usuario nombró a este agente en su petición («que lo haga el Agente kywai», «@Agentekywai», «Codex, revisa…»)?
// Si lo nombró, kywai respeta su elección: el plan no se lo quita y, si falla, no se la pasa solo a otro.
// Sirve igual con espacios que sin ellos («Agente kywai» y «@Agentekywai»), como el chat directo.

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

export function agentNamedIn(agentName: string, text: string): boolean {
  const name = fold(agentName).trim()
  if (name.length < 3) return false
  const body = fold(text)
  return [...new Set([name, name.replace(/\s+/g, '')])].some((k) => {
    const key = k.replace(/[^a-z0-9 ]/g, '')
    return key.length >= 3 && new RegExp(`(^|[^a-z0-9])${key}([^a-z0-9]|$)`).test(body)
  })
}
