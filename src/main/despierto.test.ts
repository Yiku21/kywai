import { describe, expect, it } from 'vitest'
import { SOLTAR_TRAS_MS, vigiaDespierto } from './despierto'

describe('el equipo no se duerme mientras los agentes trabajan', () => {
  const montar = (): { st: { trabaja: boolean; permitido: boolean; abiertos: Set<number>; arranques: number }; v: ReturnType<typeof vigiaDespierto> } => {
    const st = { trabaja: false, permitido: true, abiertos: new Set<number>(), arranques: 0 }
    const v = vigiaDespierto({
      trabajando: () => st.trabaja,
      permitido: () => st.permitido,
      bloqueo: { start: () => (st.abiertos.add(++st.arranques), st.arranques), stop: (id) => void st.abiertos.delete(id) }
    })
    return { st, v }
  }

  it('lo mantiene despierto con trabajo y lo suelta un rato después de acabar', () => {
    const { st, v } = montar()
    v.mirar(0)
    expect(st.arranques).toBe(0)
    st.trabaja = true
    v.mirar(1000)
    v.mirar(2000)
    expect([...st.abiertos]).toEqual([1])
    st.trabaja = false
    v.mirar(2000 + SOLTAR_TRAS_MS - 1)
    expect(v.despierto).toBe(true)
    v.mirar(2000 + SOLTAR_TRAS_MS)
    expect(st.abiertos.size).toBe(0)
  })

  it('apagado en Ajustes lo suelta al momento, aunque haya trabajo', () => {
    const { st, v } = montar()
    st.trabaja = true
    v.mirar(0)
    st.permitido = false
    v.mirar(1)
    expect(v.despierto).toBe(false)
  })
})
