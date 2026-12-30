// Recoge el micrófono en el hilo del audio y lo manda en trozos de 512 muestras. Aunque la app esté ocupada pintando,
// los trozos esperan en cola: no se pierde ninguno (ver dictadoVivo.ts).
registerProcessor(
  'kywai-microfono',
  class extends AudioWorkletProcessor {
    constructor() {
      super()
      this.buf = new Float32Array(512)
      this.n = 0
    }
    process(inputs) {
      const ch = inputs[0][0]
      if (ch)
        for (let i = 0; i < ch.length; i++) {
          this.buf[this.n++] = ch[i]
          if (this.n === this.buf.length) {
            this.port.postMessage(this.buf)
            this.n = 0
          }
        }
      return true
    }
  }
)
