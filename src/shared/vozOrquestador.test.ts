import { describe, expect, it } from 'vitest'
import { CALL_READ_MAX, asksAgain, onlyAsksAgain, callText, chatText, mayResolve, orchestratorSetup, orchestratorTools, promisesToSend, saysNothing, spokenDecision, teamStatus, wantsHangup } from './vozOrquestador'

const say = { more: 'El resto está en el chat.', empty: 'Está en el chat.', or: 'o' }

describe('lo que se dice en la llamada', () => {
  it('va al chat tal cual, sin nadie que lo reescriba', () => {
    expect(chatText(' Dile a Claude que  revise la portada, y a Codex los tests. ')).toBe('Dile a Claude que revise la portada, y a Codex los tests.')
    expect(chatText('Barra arreglar el login no deja entrar')).toBe('/arreglar el login no deja entrar')
    expect(chatText('Barra libre para todos')).toBe('Barra libre para todos')
  })
  it('un ruido no es un mensaje, pero un «sí» o un «vale» sí', () => {
    for (const s of ['', 'Ajá.', 'Mmm…', 'eh, mm', 'Subtítulos realizados por la comunidad de Amara.org', '¡Gracias por ver el video!']) expect(saysNothing(s), s).toBe(true)
    for (const s of ['Sí.', 'vale', 'ok', 'No', 'gracias', '好', 'हाँ']) expect(saysNothing(s), s).toBe(false)
  })
  it('un aviso solo se resuelve con lo que ha dicho la persona', () => {
    expect(mayResolve('Vale, sigue leyendo', 'perm-once', true, true)).toBe('ask')
    expect(mayResolve('Sí', 'perm-once', false, true)).toBe('ask')
    expect(mayResolve('Sí', 'perm-once', true, false)).toBe('yes')
    expect(mayResolve('Sí', 'approve', true, false)).toBe('yes')
    expect(mayResolve('Sí', 'perm-always', true, true)).toBe('no')
    expect(mayResolve('Sí, siempre', 'perm-always', true, true)).toBe('yes')
    expect(mayResolve('No', 'perm-once', true, true)).toBe('no')
    expect(mayResolve('Aprueba el plan', 'approve', false, true)).toBe('yes')
    expect(mayResolve('Aprueba el plan', 'approve', false, false)).toBe('ask')
    expect(mayResolve('Aprueba el plan', 'perm-once', false, true)).toBe('ask')
  })
  it('distingue pedir que se repita de contestar', () => {
    for (const s of ['No te he entendido bien, ¿a qué te refieres con eso?', '¿Podrías repetirme esa parte en una frase breve?', 'Sorry, I didn\'t catch that. Could you repeat that?']) expect(asksAgain(s), s).toBe(true)
    for (const s of ['Vale, me pongo con ello.', '¿No quieres usar la clave de Claude?', 'Entendido.']) expect(asksAgain(s), s).toBe(false)
  })
  it('despedirse cuelga; hablar de colgar o de adioses, no', () => {
    for (const s of ['Cuelga.', 'Vale, gracias, adiós', 'Hasta luego', 'Bueno, hasta mañana.', 'Hang up please', 'Bye bye', 'Au revoir', 'Tchau, obrigado', '再见', 'अलविदा']) expect(wantsHangup(s), s).toBe(true)
    for (const s of ['Cuelga la foto en la web', 'Pon un mensaje de adiós en la portada', 'Gracias', 'Termina la tarea', 'Hasta luego no publiques nada']) expect(wantsHangup(s), s).toBe(false)
  })
  it('resuelve un permiso o un plan como al pulsar su botón', () => {
    expect(spokenDecision('Sí')).toEqual({ actions: ['perm-once'], needsAsk: true })
    expect(spokenDecision('Sí, siempre')).toEqual({ actions: ['perm-always', 'perm-session'], needsAsk: true })
    expect(spokenDecision('No')).toEqual({ actions: ['perm-deny'], needsAsk: true })
    expect(spokenDecision('Dale permiso')).toEqual({ actions: ['perm-once'], needsAsk: false })
    expect(spokenDecision('No, deniégalo')).toEqual({ actions: ['perm-deny'], needsAsk: false })
    expect(spokenDecision('Aprueba el plan')).toEqual({ actions: ['approve'], needsAsk: false })
    expect(spokenDecision('Descártalo')).toEqual({ actions: ['reject'], needsAsk: false })
    for (const s of ['No, espera, mejor hazlo con React', 'Sí, no', 'Claro que no', 'Aprueba el plan pero sin la tienda', 'Descarta la tercera opción', 'Hola']) expect(spokenDecision(s), s).toBeNull()
  })
})

describe('lo que se lee', () => {
  it('sin Markdown y con las opciones de una pregunta', () => {
    const questions = { items: [{ question: '¿Qué color?', options: [{ label: 'Azul' }, { label: 'Verde' }, { label: 'Rojo' }] }] }
    expect(callText('**Listo.**', { ...say, questions })).toBe('Listo.\n¿Qué color? Azul, Verde o Rojo.')
    expect(callText('Listo.', { ...say, questions: { ...questions, answered: { at: 1, answers: [] } } })).toBe('Listo.')
    expect(callText('```js\n1\n```', say)).toBe(say.empty)
  })
  it('una respuesta larga se corta en una frase y dice dónde está el resto', () => {
    const t = callText('Esta es una frase normal de la respuesta. '.repeat(100), say)
    expect(t.length).toBeLessThan(CALL_READ_MAX + 60)
    expect(t).toMatch(/respuesta\. El resto está en el chat\.$/)
  })
})

describe('la voz que conversa', () => {
  const tools = (): { name: string; parameters?: { properties?: object } }[] => (orchestratorTools()[0] as { functionDeclarations: { name: string }[] }).functionDeclarations
  it('encargar no lleva texto: la voz no puede cambiar lo que has dicho', () => {
    expect(tools().filter((t) => t.name === 'encargar_al_equipo')).toEqual([expect.objectContaining({ parameters: { type: 'OBJECT', properties: {} } })])
    expect(tools().map((t) => t.name)).toEqual(expect.arrayContaining(['ver_equipo', 'leer_del_chat', 'resolver_pendiente', 'colgar_llamada']))
    expect(tools().map((t) => t.name)).not.toContain('responder_pregunta')
  })
  it('sabe el proyecto y lo último del chat, al final de las instrucciones', () => {
    const setup = orchestratorSetup({ model: 'm', lang: 'es', project: 'Web', recent: ['Usuario: hola'], pending: ['- Plan (Aprobar)'] }) as { systemInstruction: { parts: { text: string }[] } }
    expect(setup.systemInstruction.parts[0].text).toMatch(/«Web»[\s\S]*- Plan \(Aprobar\)[\s\S]*Usuario: hola$/)
  })
  it('sabe quién está trabajando, y no se inventa nada si nadie', () => {
    const task = (title: string, status: 'running' | 'pending' | 'done', createdAt: number) => ({ title, status, agentId: 'codex' as const, createdAt })
    expect(teamStatus([task('Tests', 'pending', 2), task('Portada', 'running', 1), task('Vieja', 'done', 0)], () => 'Codex', 1)).toBe('En marcha (sin terminar): Codex: Portada. En cola: Codex: Tests.')
    expect(teamStatus([], String, 1)).toContain('pensando')
    expect(teamStatus([], String, 1, 1)).toContain('esperando el visto bueno')
    expect(teamStatus([], String, 0)).toBe('Nadie está trabajando ahora mismo.')
  })
  it('cuenta lo último que acabó, con su resultado y hace cuánto', () => {
    const now = 100 * 3_600_000
    const t = (title: string, status: 'done' | 'failed', min: number, extra = {}) => ({ title, status, agentId: 'codex' as const, createdAt: 0, finishedAt: now - min * 60_000, ...extra })
    const s = teamStatus([t('Revisar PR', 'done', 5, { verification: { status: 'failed' } }), t('Portada', 'failed', 120, { error: 'sin cuota' }), t('De ayer', 'done', 3000)], () => 'Codex', 0, 0, now)
    expect(s).toBe('Nadie está trabajando ahora mismo. Lo último: Codex: Revisar PR, terminada, pero la revisión le ve fallos, hace 5 min; Codex: Portada, falló (sin cuota), hace 2 h.')
  })
  it('los hallazgos se leen del informe y el estado se mira cada vez', () => {
    const text = orchestratorSetup({ model: 'm', lang: 'es' }) as { systemInstruction: { parts: { text: string }[] } }
    expect(text.systemInstruction.parts[0].text).toContain('no los digas nunca de memoria')
    expect(text.systemInstruction.parts[0].text).toContain('puede haber cambiado')
  })
  it('nota cuando promete mandarlo', () => {
    for (const s of ['Vale, me pongo con ello.', 'Anotado.', 'Se lo paso a Claude.', "Okay, I'll get on it."]) expect(promisesToSend(s), s).toBe(true)
    for (const s of ['Hace sol en Chicago.', '¿Qué color prefieres?', 'Codex sigue con la portada.']) expect(promisesToSend(s), s).toBe(false)
  })
})

it('un «Sí.» a secas, con tilde y punto, cuenta como sí', () => {
  expect(spokenDecision('Sí.')).toEqual({ actions: ['perm-once'], needsAsk: true })
})

it('distingue un «no te he entendido» a secas de una respuesta de verdad', () => {
  for (const t of ['No te he entendido. ¿Puedes repetírmelo en una frase corta?', 'Perdona, no te he entendido bien.', '¿Puedes repetirlo?', "Sorry, I didn't catch that. Could you repeat it?", 'Não entendi. Pode repetir?', "Je n'ai pas compris. Pouvez-vous répéter ?", '我没听懂。请再说一遍。']) expect(onlyAsksAgain(t), t).toBe(true)
  for (const t of ['Puedes repetir la tarea cada día desde Rutinas.', 'No entiendo de leyes, pero lo normal es pagar en 30 días.', 'No te he entendido bien: ¿quieres el archivo de ventas o el de compras?', 'No te he entendido. ¿Hablas de la clave de Claude?', 'Sí: puedes usar tu suscripción de Claude sin clave.', '']) expect(onlyAsksAgain(t), t).toBe(false)
})
