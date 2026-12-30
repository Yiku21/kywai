// Las marcas que cambian de color con el modo oscuro del sistema se sirven siempre en su versión para fondo claro:
// kywai las enseña sobre una placa blanca y, en blanco, desaparecían (el logo de Codex en «Configurar agentes…»).
import { describe, expect, it } from 'vitest'
import { agentLogo, lightSvg } from './agentLogo'

const svgOf = (url: string | undefined): string => decodeURIComponent((url ?? '').replace(/^data:image\/svg\+xml;charset=utf-8,/, ''))

describe('logos de los agentes', () => {
  it('quita la regla de modo oscuro y deja la de siempre', () => {
    const svg = '<svg><style>:root{fill:#000}@media (prefers-color-scheme: dark) { :root { fill: #fff; } }</style></svg>'
    expect(lightSvg(svg)).toBe('<svg><style>:root{fill:#000}</style></svg>')
  })

  it.each(['codex', 'forge', 'codewhale', 'antigravity'])('%s ya no se vuelve blanco en modo oscuro', (id) => {
    const url = agentLogo(id)
    expect(url).toMatch(/^data:image\/svg\+xml/)
    expect(svgOf(url)).not.toMatch(/prefers-color-scheme\s*:\s*dark/)
    expect(svgOf(url)).toContain('<path')
  })
})
