// Prueba del agente local en un equipo de verdad (la corre cada noche el Mac mini):
// LM Studio y Ollama responden en su puerto de fábrica, tienen un modelo y contestan a un mensaje corto. Es lo que
// usa kywai para el agente local y para prestarlo a kywai cloud.
//   node --test scripts/e2e/local.e2e.mjs
// Si un programa no está abierto en este equipo, su prueba se salta (sale como «skipped»), salvo con
// KYWAI_EXIGIR_LOCAL=lmstudio,ollama, que la da por fallida.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const EXIGIR = (process.env.KYWAI_EXIGIR_LOCAL ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const ESPERA = 120_000 // la primera respuesta carga el modelo en memoria

async function pedir(url, cuerpo, espera = 5_000) {
  const r = await fetch(url, { method: cuerpo ? 'POST' : 'GET', headers: cuerpo ? { 'Content-Type': 'application/json' } : {}, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(espera) })
  assert.ok(r.ok, `${url} responde ${r.status}`)
  return r.json()
}

async function abierto(url) {
  try { await fetch(url, { signal: AbortSignal.timeout(3_000) }); return true } catch { return false }
}

for (const motor of [
  {
    id: 'lmstudio', nombre: 'LM Studio', base: 'http://127.0.0.1:1234',
    modelos: async (b) => (await pedir(b + '/v1/models')).data.map((m) => m.id).filter((id) => !/embed/i.test(id)),
    hablar: async (b, modelo) => (await pedir(b + '/v1/chat/completions', { model: modelo, max_tokens: 24, temperature: 0, messages: [{ role: 'user', content: 'Responde solo: hola' }] }, ESPERA)).choices?.[0]?.message?.content
  },
  {
    id: 'ollama', nombre: 'Ollama', base: 'http://127.0.0.1:11434',
    modelos: async (b) => (await pedir(b + '/api/tags')).models.map((m) => m.name).filter((id) => !/embed/i.test(id)),
    hablar: async (b, modelo) => (await pedir(b + '/api/generate', { model: modelo, prompt: 'Responde solo: hola', stream: false, options: { num_predict: 24, temperature: 0 } }, ESPERA)).response
  }
]) {
  test(`${motor.nombre}: responde, tiene un modelo y contesta`, async (t) => {
    if (!(await abierto(motor.base))) {
      if (EXIGIR.includes(motor.id)) assert.fail(`${motor.nombre} no está abierto en ${motor.base}`)
      t.skip(`${motor.nombre} no está abierto en este equipo`)
      return
    }
    const modelos = await motor.modelos(motor.base)
    assert.ok(modelos.length > 0, `${motor.nombre} no tiene ningún modelo descargado`)
    const respuesta = await motor.hablar(motor.base, modelos[0])
    assert.ok(typeof respuesta === 'string' && respuesta.trim().length > 0, `${motor.nombre} (${modelos[0]}) no contestó`)
  })
}
