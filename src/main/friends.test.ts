import { describe, expect, it } from 'vitest'
import { createFriends, friendsPortal } from './friends'
import { friendKey } from '@shared/friends'
import { setCurrentLang } from '@shared/i18n'

const PORTAL = { url: 'https://cuenta.test/api/amigos', token: 'u1.firma' }

function fake(responses: Record<string, { status?: number; body: unknown }>) {
  const calls: Array<{ url: string; method: string; auth: string; body?: unknown }> = []
  const fetch = (async (url: string, init: RequestInit) => {
    const path = url.replace(PORTAL.url, '')
    calls.push({
      url: path,
      method: init.method ?? 'GET',
      auth: String((init.headers as Record<string, string>).Authorization),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body
    })
    const r = responses[path.split('?')[0]] ?? { status: 404, body: {} }
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
  }) as unknown as typeof globalThis.fetch
  return { calls, friends: createFriends({ portal: () => PORTAL, fetch }) }
}

describe('amigos de kywai Cloud', () => {
  it('solo existe dentro de la nube (con la URL y el secreto de la voz)', () => {
    expect(friendsPortal({})).toBeNull()
    expect(friendsPortal({ KYWAI_VOZ_URL: 'http://x/api/voz', KYWAI_VOZ_SECRETO: 's' })).toBeNull()
    expect(friendsPortal({ KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: ' u.f ' })).toEqual({ url: 'https://cuenta.test/api/amigos', token: 'u.f' })
  })

  it('fuera de la nube dice que no está disponible sin llamar a nadie', async () => {
    const f = createFriends({ portal: () => null, fetch: (() => { throw new Error('no') }) as never })
    expect((await f.state()).available).toBe(false)
    await expect(f.add('ABCDEFGH')).rejects.toThrow('Colaboradores solo está en kywai Cloud')
  })

  it('normaliza los ID (con o sin KYW-, guiones y minúsculas)', () => {
    expect(friendKey('kyw-abcd-efgh')).toBe('ABCDEFGH')
    expect(friendKey('ABCD EFGH')).toBe('ABCDEFGH')
    expect(friendKey('ABCDEFG1')).toBeNull() // el 1 no se usa: se confunde con la I
    expect(friendKey('<script>')).toBeNull()
  })

  it('lee el estado y descarta lo que no tiene forma de amigo', async () => {
    const { friends, calls } = fake({
      '': {
        body: {
          yo: { codigo: 'KYW-ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Yo' },
          avisos: true,
          amigos: [{ codigo: 'KYW-JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Ana', sin_leer: 2 }, { clave: 'malo' }],
          recibidas: [],
          enviadas: [],
          pendientes: 3
        }
      }
    })
    const st = await friends.state()
    expect(st.available).toBe(true)
    expect(st.yo?.clave).toBe('ABCDEFGH')
    expect(st.amigos).toEqual([{ codigo: 'KYW-JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Ana', sin_leer: 2 }])
    expect(st.pendientes).toBe(3)
    expect(calls[0].auth).toBe('Bearer u1.firma')
  })

  it('conserva la marca de «Soporte kywai» para no ofrecer llamar ni compartir', async () => {
    const { friends } = fake({ '': { body: { yo: { codigo: 'AAAA-BBBB', clave: 'AAAABBBB', nombre: '' }, avisos: true, amigos: [{ codigo: 'KYWA-SUPT', clave: 'KYWASUPT', nombre: 'Soporte kywai', soporte: true, sin_leer: 1 }, { codigo: 'CCCC-DDDD', clave: 'CCCCDDDD', nombre: 'Ana', soporte: 'sí' }], recibidas: [], enviadas: [], pendientes: 1 } } })
    const st = await friends.state()
    expect(st.amigos.map((x) => [x.clave, x.soporte === true])).toEqual([['KYWASUPT', true], ['CCCCDDDD', false]])
  })

  it('lleva el último mensaje de cada amigo y reconoce las notas de voz', async () => {
    const { friends } = fake({
      '': {
        body: {
          yo: { codigo: 'KYW-ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Yo' },
          amigos: [
            { codigo: 'KYW-JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Ana', ultimo: { texto: 'a'.repeat(200), creado: 5, mio: true } },
            { codigo: 'KYW-STUV-WXYZ', clave: 'STUVWXYZ', nombre: 'Bea', ultimo: { texto: '', creado: 9, mio: false, archivo: 'nota-de-voz-20261127-183405-12s.webm', audio: true } },
            { codigo: 'KYW-2345-6789', clave: '23456789', nombre: 'Cai', ultimo: { texto: 5 } }
          ],
          recibidas: [],
          enviadas: []
        }
      },
      '/JKLMNPQR/mensajes': {
        body: { mensajes: [{ id: 1, mio: false, texto: '', creado: 3, archivo: { nombre: 'nota-de-voz-1-4s.ogg', tamano: 900, tipo: 'audio/ogg', imagen: false, audio: true, disponible: true } }] }
      }
    })
    const st = await friends.state()
    expect(st.amigos[0].ultimo).toEqual({ texto: 'a'.repeat(80), creado: 5, mio: true })
    expect(st.amigos[1].ultimo).toEqual({ texto: '', creado: 9, mio: false, archivo: 'nota-de-voz-20261127-183405-12s.webm', audio: true })
    expect(st.amigos[2].ultimo).toBeUndefined()
    const [m] = await friends.messages('JKLMNPQR', 0)
    expect(m.archivo?.audio).toBe(true)
  })

  it('acepta, envía y lee mensajes por las rutas del portal', async () => {
    const { friends, calls } = fake({
      '/JKLMNPQR/aceptar': { body: { ok: true, aviso: 'Ya sois amigos' } },
      '/JKLMNPQR/mensaje': { body: { mensaje: { id: 7, mio: true, texto: 'hola', creado: 1 } } },
      '/JKLMNPQR/mensajes': { body: { mensajes: [{ id: 8, mio: false, texto: 'qué tal', creado: 2 }, { id: 'x' }] } }
    })
    expect(await friends.act('kyw-jklm-npqr', 'aceptar')).toEqual({ ok: true, aviso: 'Ya sois amigos' })
    expect(await friends.send('JKLMNPQR', 'hola')).toEqual({ id: 7, mio: true, texto: 'hola', creado: 1 })
    expect(await friends.messages('JKLMNPQR', 7)).toEqual([{ id: 8, mio: false, texto: 'qué tal', creado: 2 }])
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /JKLMNPQR/aceptar', 'POST /JKLMNPQR/mensaje', 'GET /JKLMNPQR/mensajes?desde=7'])
    expect(calls[1].body).toEqual({ texto: 'hola' })
  })

  it('no deja pasar acciones inventadas, textos vacíos ni conversaciones con quien no es tu amigo', async () => {
    const { friends, calls } = fake({})
    await expect(friends.act('JKLMNPQR', 'borrar-todo')).rejects.toThrow('Datos no válidos')
    await expect(friends.act('../admin', 'aceptar')).rejects.toThrow('Ese ID no es válido')
    await expect(friends.send('JKLMNPQR', '   ')).rejects.toThrow('Escribe algo antes de enviar.')
    await expect(friends.messages('JKLMNPQR', 0)).rejects.toThrow('Solo puedes escribir a tus colaboradores.')
    expect(calls).toHaveLength(1)
  })

  it('un fallo del portal se explica sin detalles internos', async () => {
    const { friends } = fake({ '': { status: 502, body: { error: 'Traceback…' } } })
    await expect(friends.state()).rejects.toThrow('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
  })

  it('manda un archivo al portal tal cual y entiende los mensajes con archivo', async () => {
    const seen: Array<{ url: string; headers: Record<string, string>; body: unknown }> = []
    const fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string>, body: init.body })
      return new Response(
        JSON.stringify({ mensaje: { id: 9, mio: true, texto: 'para ti', creado: 3, archivo: { nombre: 'a.pdf', tamano: 4, tipo: 'application/pdf', imagen: false, disponible: true, raro: 1 } } }),
        { status: 200 }
      )
    }) as unknown as typeof globalThis.fetch
    const friends = createFriends({ portal: () => PORTAL, fetch })
    const m = await friends.sendFile('kyw-jklm-npqr', 'a.pdf', 'para ti', new Uint8Array([1, 2, 3, 4]), 4)
    expect(m.archivo).toEqual({ nombre: 'a.pdf', tamano: 4, tipo: 'application/pdf', imagen: false, disponible: true })
    expect(seen[0].url).toBe('https://cuenta.test/api/amigos/JKLMNPQR/archivo?nombre=a.pdf&texto=para+ti')
    expect(seen[0].headers.Authorization).toBe('Bearer u1.firma')
    expect(seen[0].headers['X-Kywai-Lang']).toBe('es')
    await expect(friends.sendFile('JKLMNPQR', 'b.bin', '', new Uint8Array(1), 101 * 1024 * 1024)).rejects.toThrow('100 MB')
    await expect(friends.sendFile('JKLMNPQR', '', '', new Uint8Array(1), 1)).rejects.toThrow('Datos no válidos')
    await expect(friends.file('JKLMNPQR', -1, false)).rejects.toThrow('Datos no válidos')
    expect(seen).toHaveLength(1)
  })

  it('el aviso del portal llega tal cual cuando no acepta el archivo', async () => {
    const { friends } = fake({ '/JKLMNPQR/archivo': { status: 413, body: { error: 'Ya tienes 500 MB de archivos enviados.' } } })
    await expect(friends.sendFile('JKLMNPQR', 'x.zip', '', new Uint8Array(3), 3)).rejects.toThrow('Ya tienes 500 MB')
  })
  it('las llamadas van a /api/llamadas del mismo portal y con el mismo secreto', async () => {
    const seen: Array<{ url: string; method: string; auth: string; body?: unknown }> = []
    const fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url, method: init.method ?? 'GET', auth: String((init.headers as Record<string, string>).Authorization), body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined })
      const call = { id: 'ab12cd34ef56ab12cd34ef56', estado: 'sonando', entrante: false, amigo: { clave: 'jklmnpqr', codigo: 'JKLM-NPQR', nombre: 'Leo' }, creado: 5 }
      if (url.endsWith('/actual?desde=7')) return new Response(JSON.stringify({ llamada: { ...call, estado: 'en_curso', raro: 1 }, senales: [{ id: 8, tipo: 'offer', datos: { sdp: 'v=0' } }, { id: 9, tipo: 'otra', datos: {} }, { id: 10, tipo: 'ice', datos: 'x' }] }), { status: 200 })
      if (url.endsWith('/senal')) return new Response('{}', { status: 200 })
      if (url.endsWith('/aceptar')) return new Response(JSON.stringify({ llamada: { ...call, estado: 'en_curso' } }), { status: 200 })
      if (url.endsWith('/llamadas')) return new Response(JSON.stringify(url.includes('amigos') ? {} : { llamada: call }), { status: 200 })
      return new Response('{}', { status: 404 })
    }) as unknown as typeof globalThis.fetch
    const friends = createFriends({ portal: () => PORTAL, fetch })
    const started = await friends.callStart('kyw-jklm-npqr')
    expect(started).toEqual({ id: 'ab12cd34ef56ab12cd34ef56', estado: 'sonando', entrante: false, amigo: { clave: 'JKLMNPQR', codigo: 'JKLM-NPQR', nombre: 'Leo' }, creado: 5 })
    expect(seen[0]).toMatchObject({ url: 'https://cuenta.test/api/llamadas', method: 'POST', auth: 'Bearer u1.firma', body: { codigo: 'JKLMNPQR' } })
    // De las señales solo pasan las de oferta, respuesta e ICE con datos de verdad.
    const poll = await friends.callPoll(7)
    expect(poll.llamada?.estado).toBe('en_curso')
    expect(poll.senales).toEqual([{ id: 8, tipo: 'offer', datos: { sdp: 'v=0' } }])
    expect((await friends.callAct('ab12cd34ef56ab12cd34ef56', 'aceptar')).estado).toBe('en_curso')
    await friends.callSignal('ab12cd34ef56ab12cd34ef56', 'ice', { candidate: 'c' })
    expect(seen.at(-1)).toMatchObject({ url: 'https://cuenta.test/api/llamadas/ab12cd34ef56ab12cd34ef56/senal', body: { tipo: 'ice', datos: { candidate: 'c' } } })
  })

  it('las llamadas no aceptan datos raros y cuentan lo que dice el portal', async () => {
    const fetch = (async () => new Response(JSON.stringify({ error: 'Tu amigo está en otra llamada.' }), { status: 409 })) as unknown as typeof globalThis.fetch
    const friends = createFriends({ portal: () => PORTAL, fetch })
    await expect(friends.callStart('JKLMNPQR')).rejects.toThrow('Tu amigo está en otra llamada.')
    await expect(friends.callStart('hola')).rejects.toThrow('Ese ID no es válido')
    await expect(friends.callAct('../x', 'colgar')).rejects.toThrow('Datos no válidos')
    await expect(friends.callAct('ab12cd34ef56ab12cd34ef56', 'borrar')).rejects.toThrow('Datos no válidos')
    await expect(friends.callSignal('ab12cd34ef56ab12cd34ef56', 'raro', {})).rejects.toThrow('Datos no válidos')
    await expect(friends.callSignal('ab12cd34ef56ab12cd34ef56', 'ice', 'texto')).rejects.toThrow('Datos no válidos')
    await expect(friends.callSignal('ab12cd34ef56ab12cd34ef56', 'ice', {})).rejects.toThrow('Tu amigo está en otra llamada.')
    const off = createFriends({ portal: () => null, fetch })
    await expect(off.callPoll(0)).rejects.toThrow('solo está en kywai Cloud')
  })

  it('los grupos van a /api/grupos del mismo portal y el estado trae solo los que tienen forma de grupo', async () => {
    const seen: Array<{ url: string; method: string; auth: string; body?: unknown }> = []
    const grupo = {
      id: 'ab12cd34ef56ab12cd34',
      nombre: 'Equipo',
      admin: true,
      creado: 5,
      sin_leer: 2,
      ultimo: { texto: 'hola', creado: 9, mio: false, de: 'Leo' },
      miembros: [
        { codigo: 'JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Leo', admin: false, yo: false },
        { codigo: 'STUV-WXYZ', clave: 'STUVWXYZ', nombre: '', admin: true, yo: true },
        { codigo: 'raro', clave: 'mal', nombre: 'x' }
      ]
    }
    const fetch = (async (url: string, init: RequestInit) => {
      seen.push({ url, method: init.method ?? 'GET', auth: String((init.headers as Record<string, string>).Authorization), body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined })
      if (url === PORTAL.url) return new Response(JSON.stringify({ yo: { codigo: 'ABCD-EFGH', clave: 'ABCDEFGH', nombre: '' }, amigos: [], grupos: [grupo, { id: '../x', nombre: 'mal' }, 7], pendientes: 4 }), { status: 200 })
      if (url.endsWith('/mensajes?desde=3')) return new Response(JSON.stringify({ mensajes: [{ id: 4, mio: false, texto: 'hey', creado: 7, de: { codigo: 'JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Leo' } }, { id: 'x' }] }), { status: 200 })
      if (url.endsWith('/mensaje')) return new Response(JSON.stringify({ mensaje: { id: 5, mio: true, texto: 'ok', creado: 8 } }), { status: 200 })
      if (url.endsWith('/api/grupos')) return new Response(JSON.stringify({ ok: true, aviso: 'Grupo creado.', grupo }), { status: 200 })
      if (url.endsWith('/anadir') || url.endsWith('/quitar') || url.endsWith('/nombre') || url.endsWith('/salir')) return new Response(JSON.stringify({ ok: true, aviso: 'Hecho.' }), { status: 200 })
      return new Response('{}', { status: 404 })
    }) as unknown as typeof globalThis.fetch
    const friends = createFriends({ portal: () => PORTAL, fetch })
    const st = await friends.state()
    expect(st.grupos).toHaveLength(1)
    expect(st.grupos![0]).toMatchObject({ id: 'ab12cd34ef56ab12cd34', nombre: 'Equipo', admin: true, sin_leer: 2, ultimo: { texto: 'hola', mio: false, de: 'Leo' } })
    expect(st.grupos![0].miembros.map((m) => [m.clave, m.admin, m.yo])).toEqual([['JKLMNPQR', false, false], ['STUVWXYZ', true, true]])
    const created = await friends.groupCreate('Equipo', ['kyw-jklm-npqr'])
    expect(created.ok).toBe(true)
    expect(created.grupo?.id).toBe('ab12cd34ef56ab12cd34')
    expect(seen.at(-1)).toMatchObject({ url: 'https://cuenta.test/api/grupos', method: 'POST', auth: 'Bearer u1.firma', body: { nombre: 'Equipo', miembros: ['JKLMNPQR'] } })
    const more = await friends.groupMessages('ab12cd34ef56ab12cd34', 3)
    expect(more).toEqual([{ id: 4, mio: false, texto: 'hey', creado: 7, de: { codigo: 'JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Leo' } }])
    expect((await friends.groupSend('ab12cd34ef56ab12cd34', 'ok')).texto).toBe('ok')
    await friends.groupAct('ab12cd34ef56ab12cd34', 'anadir', 'JKLMNPQR')
    expect(seen.at(-1)).toMatchObject({ url: 'https://cuenta.test/api/grupos/ab12cd34ef56ab12cd34/anadir', body: { codigo: 'JKLMNPQR' } })
    await friends.groupAct('ab12cd34ef56ab12cd34', 'nombre', 'Otro')
    expect(seen.at(-1)).toMatchObject({ url: expect.stringMatching(/\/nombre$/), body: { nombre: 'Otro' } })
    expect((await friends.groupAct('ab12cd34ef56ab12cd34', 'salir')).ok).toBe(true)
  })

  it('los grupos no aceptan datos raros', async () => {
    const fetch = (async () => new Response(JSON.stringify({ error: 'Vas muy rápido. Espera un momento antes de enviar más mensajes.' }), { status: 429 })) as unknown as typeof globalThis.fetch
    const friends = createFriends({ portal: () => PORTAL, fetch })
    await expect(friends.groupCreate('', ['JKLMNPQR'])).rejects.toThrow('Ponle un nombre al grupo.')
    await expect(friends.groupCreate('G', [])).rejects.toThrow('Elige al menos un colaborador para el grupo.')
    await expect(friends.groupCreate('G', ['hola'])).rejects.toThrow('Ese ID no es válido')
    await expect(friends.groupMessages('../x', 0)).rejects.toThrow('Ese grupo no es válido')
    await expect(friends.groupSend('ab12cd34ef56ab12cd34', '   ')).rejects.toThrow('Escribe algo antes de enviar.')
    await expect(friends.groupSend('ab12cd34ef56ab12cd34', 'hola')).rejects.toThrow('Vas muy rápido')
    await expect(friends.groupAct('ab12cd34ef56ab12cd34', 'borrar')).rejects.toThrow('Datos no válidos')
    await expect(friends.groupAct('ab12cd34ef56ab12cd34', 'anadir', 'mal')).rejects.toThrow('Ese ID no es válido')
    await expect(friends.groupAct('ab12cd34ef56ab12cd34', 'nombre', '  ')).rejects.toThrow('Ponle un nombre al grupo.')
    const off = createFriends({ portal: () => null, fetch })
    await expect(off.groupMessages('ab12cd34ef56ab12cd34', 0)).rejects.toThrow('solo está en kywai Cloud')
  })

  it('cada llamada al portal dice en qué idioma está la app, para que los avisos salgan en él', async () => {
    const langs: string[] = []
    const fetch = (async (_url: string, init: RequestInit) => {
      langs.push((init.headers as Record<string, string>)['X-Kywai-Lang'])
      return new Response(JSON.stringify({ ok: true, aviso: 'Guardado.' }), { status: 200 })
    }) as unknown as typeof globalThis.fetch
    const friends = createFriends({ portal: () => PORTAL, fetch })
    try {
      await friends.name('Noa')
      setCurrentLang('pt')
      await friends.add('ABCDEFGH')
      expect(langs).toEqual(['es', 'pt'])
    } finally {
      setCurrentLang('es')
    }
  })
})
