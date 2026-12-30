import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEVICE_INACTIVE_MS, DeviceRegistry, deviceTag } from './devices'

describe('DeviceRegistry', () => {
  it('registra dispositivos con identificador propio', () => {
    const reg = new DeviceRegistry(null)
    const a = reg.register({ name: 'Pixel', kind: 'mobile' })
    const b = reg.register({ name: 'MacBook', kind: 'client', platform: 'darwin' })
    expect(a.id).not.toBe(b.id)
    expect(reg.list().map((d) => d.name).sort()).toEqual(['MacBook', 'Pixel'])
    expect(reg.isActive(a.id)).toBe(true)
  })

  it('volver a conectar el mismo aparato quita la llave anterior', () => {
    let t = 1_000
    const reg = new DeviceRegistry(null, () => t)
    const viejo = reg.register({ name: 'kywai pocket', kind: 'mobile', platform: 'esp32' })
    const movil = reg.register({ name: 'Z Fold', kind: 'mobile', platform: 'android' })
    const mac = reg.register({ name: 'kywai pocket', kind: 'client' })
    t += 10
    const nuevo = reg.register({ name: 'kywai pocket ', kind: 'mobile', platform: 'esp32' })
    expect(reg.isActive(viejo.id)).toBe(false)
    expect(reg.get(viejo.id)).toBeUndefined()
    expect(reg.isActive(nuevo.id)).toBe(true)
    expect(reg.isActive(movil.id)).toBe(true)
    expect(reg.isActive(mac.id)).toBe(true)
    expect(reg.list().filter((d) => d.platform === 'esp32')).toHaveLength(1)
  })

  it('con identificador fijo distingue dos placas con el mismo nombre', () => {
    const reg = new DeviceRegistry(null)
    const sinId = reg.register({ name: 'kywai pocket', kind: 'mobile', platform: 'esp32' })
    const a = reg.register({ name: 'kywai pocket', kind: 'mobile', platform: 'esp32', hardwareId: 'aa:bb:cc:dd:3c:84' })
    expect(reg.get(sinId.id)).toBeUndefined()
    const b = reg.register({ name: 'kywai pocket', kind: 'mobile', platform: 'esp32', hardwareId: '11:22:33:44:55:66' })
    expect(reg.isActive(a.id)).toBe(true)
    expect(reg.isActive(b.id)).toBe(true)
    const a2 = reg.register({ name: 'kywai pocket', kind: 'mobile', platform: 'esp32', hardwareId: 'AA:BB:CC:DD:3C:84' })
    expect(reg.get(a.id)).toBeUndefined()
    expect(reg.get(a2.id)?.hardwareId).toBe('AA:BB:CC:DD:3C:84')
    expect(deviceTag(a2.hardwareId)).toBe('3C84')
    expect(reg.register({ name: 'X', kind: 'mobile', hardwareId: 'no vale!' }).hardwareId).toBeUndefined()
  })

  it('al arrancar limpia los repetidos que ya había y deja el usado más tarde', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-dispositivos-'))
    try {
      const file = join(dir, 'dispositivos.json')
      const d = (id: string, name: string, lastSeenAt: number) => ({ id, name, kind: 'mobile', platform: 'esp32', createdAt: 1, lastSeenAt })
      writeFileSync(file, JSON.stringify({ devices: [d('a', 'kywai pocket', 10), d('b', 'kywai pocket', 30), d('c', 'kywai pocket', 20), d('x', 'Otro', 5)] }))
      const reg = new DeviceRegistry(file, () => 40)
      expect(reg.list().map((r) => r.id).sort()).toEqual(['b', 'x'])
      expect(JSON.parse(readFileSync(file, 'utf8')).devices).toHaveLength(2)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('revocar uno no afecta a los demás', () => {
    const reg = new DeviceRegistry(null)
    const a = reg.register({ name: 'A', kind: 'mobile' })
    const b = reg.register({ name: 'B', kind: 'client' })
    expect(reg.revoke(a.id)).toBe(true)
    expect(reg.isActive(a.id)).toBe(false)
    expect(reg.isActive(b.id)).toBe(true)
    expect(reg.revoke('no-existe')).toBe(false)
  })

  it('un dispositivo inactivo deja de valer y usarlo antes de tiempo lo mantiene', () => {
    let t = 1_000_000
    const reg = new DeviceRegistry(null, () => t)
    const d = reg.register({ name: 'A', kind: 'mobile' })
    t += DEVICE_INACTIVE_MS - 1000
    expect(reg.isActive(d.id)).toBe(true)
    reg.touch(d.id, '100.64.0.2')
    t += DEVICE_INACTIVE_MS - 1000
    expect(reg.isActive(d.id)).toBe(true)
    expect(reg.get(d.id)?.lastIp).toBe('100.64.0.2')
    t += 2000
    expect(reg.isActive(d.id)).toBe(false)
  })

  it('un revocado no se reactiva al usarlo', () => {
    const reg = new DeviceRegistry(null)
    const d = reg.register({ name: 'A', kind: 'client' })
    reg.revoke(d.id)
    reg.touch(d.id)
    expect(reg.isActive(d.id)).toBe(false)
  })

  it('se guarda y se recupera al reiniciar', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cowork-dev-'))
    try {
      const file = join(dir, 'devices.json')
      const first = new DeviceRegistry(file)
      const a = first.register({ name: 'Portátil', kind: 'client' })
      const b = first.register({ name: 'Móvil', kind: 'mobile' })
      first.revoke(b.id)
      expect(JSON.parse(readFileSync(file, 'utf8')).devices).toHaveLength(2)
      const second = new DeviceRegistry(file)
      expect(second.isActive(a.id)).toBe(true)
      expect(second.isActive(b.id)).toBe(false)
      expect(second.get(a.id)?.name).toBe('Portátil')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('un registro estropeado no impide arrancar', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cowork-dev-'))
    try {
      const file = join(dir, 'devices.json')
      new DeviceRegistry(file).register({ name: 'A', kind: 'mobile' })
      writeFileSync(file, '{no es json')
      expect(new DeviceRegistry(file).list()).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
