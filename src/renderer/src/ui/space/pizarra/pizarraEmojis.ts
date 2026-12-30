// Pizarras: los emoji y las pegatinas que se pueden poner, con palabras para buscarlos (en español).
export interface EmojiDef {
  e: string
  /** Palabras con las que se encuentra (sin acentos, en minúsculas). */
  k: string
}

export const EMOJIS: Array<{ grupo: string; lista: EmojiDef[] }> = [
  {
    grupo: 'Caras',
    lista: [
      { e: '😀', k: 'sonrisa feliz alegre contento' }, { e: '😂', k: 'risa carcajada gracioso' }, { e: '😍', k: 'enamorado corazones encanta' },
      { e: '😎', k: 'gafas guay genial' }, { e: '🥳', k: 'fiesta celebrar cumpleanos' }, { e: '🤔', k: 'pensar duda hmm' },
      { e: '😅', k: 'sudor alivio nervios' }, { e: '😢', k: 'llorar triste pena' }, { e: '😡', k: 'enfadado rabia' },
      { e: '😴', k: 'dormir sueno cansado' }, { e: '🤯', k: 'sorpresa mente alucinante' }, { e: '🙄', k: 'aburrido ojos' },
      { e: '😉', k: 'guino complice' }, { e: '🥰', k: 'carino ternura' }, { e: '😱', k: 'miedo susto' }, { e: '🤩', k: 'asombro estrellas wow' }
    ]
  },
  {
    grupo: 'Gestos',
    lista: [
      { e: '👍', k: 'bien aprobado pulgar si' }, { e: '👎', k: 'mal rechazado pulgar no' }, { e: '👏', k: 'aplausos bravo' },
      { e: '🙌', k: 'manos celebrar hurra' }, { e: '🙏', k: 'gracias por favor rezar' }, { e: '💪', k: 'fuerza animo musculo' },
      { e: '✌️', k: 'paz victoria dos' }, { e: '👋', k: 'saludo hola adios' }, { e: '🤝', k: 'acuerdo trato manos' }, { e: '👀', k: 'ojos mirar revisar' }
    ]
  },
  {
    grupo: 'Símbolos',
    lista: [
      { e: '✅', k: 'hecho correcto listo check' }, { e: '❌', k: 'error cruz no' }, { e: '⭐', k: 'estrella favorito' },
      { e: '❓', k: 'pregunta duda interrogacion' }, { e: '❗', k: 'importante atencion exclamacion' }, { e: '⚠️', k: 'aviso peligro cuidado' },
      { e: '💯', k: 'cien perfecto' }, { e: '🔥', k: 'fuego popular candente' }, { e: '❤️', k: 'corazon amor' }, { e: '💔', k: 'roto corazon' },
      { e: '➕', k: 'mas suma anadir' }, { e: '➖', k: 'menos resta' }, { e: '➡️', k: 'flecha derecha siguiente' }, { e: '⬆️', k: 'flecha arriba subir' },
      { e: '🔴', k: 'rojo punto' }, { e: '🟢', k: 'verde punto' }, { e: '🟡', k: 'amarillo punto' }, { e: '🔵', k: 'azul punto' },
      { e: '🚫', k: 'prohibido' }, { e: '♻️', k: 'reciclar' }
    ]
  },
  {
    grupo: 'Trabajo',
    lista: [
      { e: '💡', k: 'idea bombilla' }, { e: '🎯', k: 'objetivo diana meta' }, { e: '📌', k: 'chincheta fijar' }, { e: '📎', k: 'clip adjunto' },
      { e: '📅', k: 'calendario fecha' }, { e: '⏰', k: 'reloj alarma tiempo' }, { e: '🔒', k: 'candado seguro privado' }, { e: '🔑', k: 'llave clave' },
      { e: '💬', k: 'chat comentario mensaje' }, { e: '📧', k: 'correo email' }, { e: '📞', k: 'telefono llamada' }, { e: '💻', k: 'portatil ordenador' },
      { e: '📱', k: 'movil telefono' }, { e: '🛠️', k: 'herramientas arreglar' }, { e: '📈', k: 'grafico subida crecimiento' }, { e: '📉', k: 'grafico bajada caida' },
      { e: '💰', k: 'dinero' }, { e: '🎁', k: 'regalo' }, { e: '🏆', k: 'trofeo premio ganador' }, { e: '🚀', k: 'cohete lanzamiento' },
      { e: '🧩', k: 'pieza puzzle' }, { e: '🔍', k: 'lupa buscar' }, { e: '✏️', k: 'lapiz editar' }, { e: '📝', k: 'nota apuntes' }, { e: '📚', k: 'libros' }, { e: '🎨', k: 'arte pintura' }
    ]
  },
  {
    grupo: 'Naturaleza y comida',
    lista: [
      { e: '🌱', k: 'planta brote' }, { e: '🌞', k: 'sol' }, { e: '🌧️', k: 'lluvia' }, { e: '🐞', k: 'bicho error bug' }, { e: '🦄', k: 'unicornio' },
      { e: '🐢', k: 'tortuga lento' }, { e: '🐇', k: 'conejo rapido' }, { e: '☕', k: 'cafe' }, { e: '🍕', k: 'pizza' }, { e: '🍎', k: 'manzana' }, { e: '🎂', k: 'tarta cumpleanos' }
    ]
  }
]

/** Las pegatinas: emoji grandes con borde y sombra, en packs. */
export const PACKS_PEGATINAS: Array<{ id: string; nombre: string; lista: string[] }> = [
  { id: 'reacciones', nombre: 'Reacciones', lista: ['💯', '🔥', '👏', '🙌', '🎉', '❤️', '😂', '🤯'] },
  { id: 'trabajo', nombre: 'Trabajo', lista: ['✅', '📌', '🎯', '📈', '💡', '🚀', '🧩', '🏆'] },
  { id: 'estados', nombre: 'Estados', lista: ['🟢', '🟡', '🔴', '⏳', '✔️', '🚧', '⚠️', '🚫'] },
  { id: 'animo', nombre: 'Ánimo', lista: ['😀', '😍', '🤔', '😎', '🥳', '😅', '🙏', '💪'] }
]

const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Los emoji que encajan con lo escrito (vacío = todos), por grupo. */
export function buscarEmojis(consulta: string): Array<{ grupo: string; lista: EmojiDef[] }> {
  const q = norm(consulta.trim())
  return EMOJIS.map((g) => ({ grupo: g.grupo, lista: q ? g.lista.filter((x) => x.k.includes(q) || x.e === consulta.trim()) : g.lista })).filter((g) => g.lista.length > 0)
}

/** Los packs de pegatinas cuyo nombre o cuyo contenido encaja con lo escrito. */
export function buscarPacks(consulta: string): typeof PACKS_PEGATINAS {
  const q = norm(consulta.trim())
  if (!q) return PACKS_PEGATINAS
  const porEmoji = new Set(buscarEmojis(consulta).flatMap((g) => g.lista.map((x) => x.e)))
  return PACKS_PEGATINAS.filter((p) => norm(p.nombre).includes(q) || p.lista.some((e) => porEmoji.has(e)))
}
