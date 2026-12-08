// Ejemplo de «script»: corre dentro de kywai (solo después de que le des permiso) y recibe window.kywai.
(() => {
  try {
    const vistos = new Set()
    const etiqueta = document.createElement('div')
    etiqueta.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:9999;padding:6px 12px;border-radius:999px;background:var(--bg-elevated);color:var(--text-1);border:1px solid var(--cyan);font:600 12px system-ui;pointer-events:none'
    const pintar = () => { etiqueta.textContent = `Mensajes: ${vistos.size}` }
    pintar()
    document.body.appendChild(etiqueta)
    window.kywai.on((e) => {
      if (e.kind !== 'message.upsert' || e.message.author?.type !== 'agent' || vistos.has(e.message.id)) return
      vistos.add(e.message.id)
      pintar()
    })
  } catch (err) {
    console.warn('[contador-mensajes]', err)
  }
})()
