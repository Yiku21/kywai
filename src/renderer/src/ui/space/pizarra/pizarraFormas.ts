// La biblioteca de formas de kywai Colab, como la de Miro: formas básicas, diagrama de flujo y bocadillos. Cada forma es un
// rectángulo con `data.silueta` = su id, y se dibuja con un trazado SVG en una caja de 100 × 100 que se estira al tamaño del
// objeto (el grosor del borde no se estira). Los iconos van aparte (`data.icono`, con el nombre de un icono de lucide).

export type GrupoForma = 'basicas' | 'flujo' | 'bocadillos'

export interface FormaDef {
  id: string
  /** Nombre en español (se traduce con t). */
  nombre: string
  grupo: GrupoForma
  /** Trazado en una caja de 100 × 100. */
  d: string
  /** Solo líneas (llaves, anotación): sin relleno. */
  abierta?: boolean
  /** Hueco para el texto, en % de la caja: arriba, derecha, abajo, izquierda. */
  texto?: [number, number, number, number]
}

const circulo = (cx: number, cy: number, r: number): string => `M${cx} ${cy - r} A${r} ${r} 0 1 1 ${cx} ${cy + r} A${r} ${r} 0 1 1 ${cx} ${cy - r} Z`

/** Un polígono regular o una estrella (radios alternos) dentro de la caja. */
function poligono(n: number, interior = 1, giro = -Math.PI / 2): string {
  const pts: string[] = []
  const total = interior === 1 ? n : n * 2
  for (let i = 0; i < total; i++) {
    const a = giro + (i * 2 * Math.PI) / total
    const f = interior === 1 || i % 2 === 0 ? 1 : interior
    pts.push(`${(50 + Math.cos(a) * 48 * f).toFixed(1)} ${(52 + Math.sin(a) * 48 * f).toFixed(1)}`)
  }
  return `M${pts.join(' L')} Z`
}

const NUBE = 'M25 85 C8 85 2 70 10 60 C0 48 10 30 26 34 C28 14 52 8 60 22 C70 8 92 14 90 34 C100 40 100 62 88 68 C92 82 76 92 64 84 C56 96 34 96 25 85 Z'
const CILINDRO = 'M2 14 C2 0 98 0 98 14 V86 C98 100 2 100 2 86 Z M2 14 C2 28 98 28 98 14'
const HEXAGONO = 'M25 2 H75 L98 50 L75 98 H25 L2 50 Z'
const PARALELOGRAMO = 'M22 2 H98 L78 98 H2 Z'

export const FORMAS: FormaDef[] = [
  // Básicas (rectángulo, círculo, triángulo y rombo son los tipos de siempre; aquí van el resto)
  { id: 'redondeado', nombre: 'Rectángulo redondeado', grupo: 'basicas', d: 'M14 2 H86 Q98 2 98 14 V86 Q98 98 86 98 H14 Q2 98 2 86 V14 Q2 2 14 2 Z' },
  { id: 'bocadillo', nombre: 'Bocadillo', grupo: 'basicas', d: 'M8 2 H92 Q98 2 98 8 V66 Q98 72 92 72 H40 L22 96 L26 72 H8 Q2 72 2 66 V8 Q2 2 8 2 Z', texto: [4, 6, 30, 6] },
  { id: 'paralelogramo', nombre: 'Paralelogramo', grupo: 'basicas', d: PARALELOGRAMO, texto: [6, 20, 6, 20] },
  { id: 'estrella', nombre: 'Estrella', grupo: 'basicas', d: poligono(5, 0.45), texto: [30, 28, 22, 28] },
  { id: 'flechaDerecha', nombre: 'Flecha a la derecha', grupo: 'basicas', d: 'M2 30 H60 V6 L98 50 L60 94 V70 H2 Z', texto: [30, 20, 30, 4] },
  { id: 'flechaIzquierda', nombre: 'Flecha a la izquierda', grupo: 'basicas', d: 'M98 30 H40 V6 L2 50 L40 94 V70 H98 Z', texto: [30, 4, 30, 20] },
  { id: 'flechaDoble', nombre: 'Flecha doble', grupo: 'basicas', d: 'M2 50 L30 8 V30 H70 V8 L98 50 L70 92 V70 H30 V92 Z', texto: [30, 22, 30, 22] },
  { id: 'pentagono', nombre: 'Pentágono', grupo: 'basicas', d: poligono(5), texto: [24, 18, 10, 18] },
  { id: 'octogono', nombre: 'Octógono', grupo: 'basicas', d: 'M30 2 H70 L98 30 V70 L70 98 H30 L2 70 V30 Z', texto: [10, 10, 10, 10] },
  { id: 'hexagono', nombre: 'Hexágono', grupo: 'basicas', d: HEXAGONO, texto: [6, 20, 6, 20] },
  { id: 'procesoPredefinido', nombre: 'Proceso predefinido', grupo: 'basicas', d: 'M2 2 H98 V98 H2 Z M14 2 V98 M86 2 V98', texto: [6, 16, 6, 16] },
  { id: 'trapecio', nombre: 'Trapecio', grupo: 'basicas', d: 'M22 2 H78 L98 98 H2 Z', texto: [8, 18, 6, 18] },
  { id: 'nube', nombre: 'Nube', grupo: 'basicas', d: NUBE, texto: [24, 14, 18, 14] },
  { id: 'cruz', nombre: 'Cruz', grupo: 'basicas', d: 'M35 2 H65 V35 H98 V65 H65 V98 H35 V65 H2 V35 H35 Z', texto: [36, 6, 36, 6] },
  { id: 'cilindro', nombre: 'Cilindro', grupo: 'basicas', d: CILINDRO, texto: [26, 6, 8, 6] },
  { id: 'llaveIzquierda', nombre: 'Llave izquierda', grupo: 'basicas', d: 'M70 2 C50 2 50 10 50 20 V40 C50 46 44 50 30 50 C44 50 50 54 50 60 V80 C50 90 50 98 70 98', abierta: true, texto: [4, 0, 4, 56] },
  { id: 'llaveDerecha', nombre: 'Llave derecha', grupo: 'basicas', d: 'M30 2 C50 2 50 10 50 20 V40 C50 46 56 50 70 50 C56 50 50 54 50 60 V80 C50 90 50 98 30 98', abierta: true, texto: [4, 56, 4, 0] },
  { id: 'chevron', nombre: 'Chevrón', grupo: 'basicas', d: 'M2 2 H75 L98 50 L75 98 H2 L25 50 Z', texto: [6, 22, 6, 24] },
  { id: 'etiqueta', nombre: 'Etiqueta', grupo: 'basicas', d: 'M2 2 H75 L98 50 L75 98 H2 Z', texto: [6, 22, 6, 4] },
  // Diagrama de flujo
  { id: 'terminador', nombre: 'Inicio o fin', grupo: 'flujo', d: 'M25 2 H75 A23 48 0 0 1 75 98 H25 A23 48 0 0 1 25 2 Z', texto: [6, 16, 6, 16] },
  { id: 'documento', nombre: 'Documento', grupo: 'flujo', d: 'M2 2 H98 V84 C75 70 60 100 35 92 C20 87 10 82 2 86 Z', texto: [4, 4, 18, 4] },
  { id: 'multidocumento', nombre: 'Varios documentos', grupo: 'flujo', d: 'M2 14 H86 V86 C66 76 52 100 30 92 C16 88 8 84 2 88 Z M8 14 V8 H92 V80 H86 M14 8 V2 H98 V74 H92', texto: [16, 16, 18, 4] },
  { id: 'entradaManual', nombre: 'Entrada manual', grupo: 'flujo', d: 'M2 30 L98 2 V98 H2 Z', texto: [30, 4, 4, 4] },
  { id: 'preparacion', nombre: 'Preparación', grupo: 'flujo', d: HEXAGONO, texto: [6, 20, 6, 20] },
  { id: 'datos', nombre: 'Datos', grupo: 'flujo', d: PARALELOGRAMO, texto: [6, 20, 6, 20] },
  { id: 'baseDatos', nombre: 'Base de datos', grupo: 'flujo', d: CILINDRO, texto: [26, 6, 8, 6] },
  { id: 'accesoDirecto', nombre: 'Almacenamiento de acceso directo', grupo: 'flujo', d: 'M14 2 H86 C100 2 100 98 86 98 H14 C0 98 0 2 14 2 Z M86 2 C72 2 72 98 86 98', texto: [6, 20, 6, 10] },
  { id: 'almacenamientoInterno', nombre: 'Almacenamiento interno', grupo: 'flujo', d: 'M2 2 H98 V98 H2 Z M18 2 V98 M2 18 H98', texto: [20, 4, 4, 20] },
  { id: 'operacionManual', nombre: 'Operación manual', grupo: 'flujo', d: 'M2 2 H98 L80 98 H20 Z', texto: [6, 18, 6, 18] },
  { id: 'retraso', nombre: 'Retraso', grupo: 'flujo', d: 'M2 2 H60 C102 2 102 98 60 98 H2 Z', texto: [6, 20, 6, 4] },
  { id: 'datosAlmacenados', nombre: 'Datos almacenados', grupo: 'flujo', d: 'M18 2 H98 C84 20 84 80 98 98 H18 C4 80 4 20 18 2 Z', texto: [6, 16, 6, 14] },
  { id: 'fusion', nombre: 'Combinar', grupo: 'flujo', d: 'M2 2 H98 L50 98 Z', texto: [6, 24, 50, 24] },
  { id: 'extraer', nombre: 'Extraer', grupo: 'flujo', d: 'M50 2 L98 98 H2 Z', texto: [50, 24, 6, 24] },
  { id: 'conector', nombre: 'Conector', grupo: 'flujo', d: circulo(50, 50, 48), texto: [16, 16, 16, 16] },
  { id: 'o', nombre: 'O', grupo: 'flujo', d: `${circulo(50, 50, 48)} M50 2 V98 M2 50 H98` },
  { id: 'suma', nombre: 'Unión', grupo: 'flujo', d: `${circulo(50, 50, 48)} M16 16 L84 84 M84 16 L16 84` },
  { id: 'pantalla', nombre: 'Pantalla', grupo: 'flujo', d: 'M20 2 H80 C102 2 102 98 80 98 H20 L2 50 Z', texto: [6, 18, 6, 18] },
  { id: 'fueraPagina', nombre: 'Conector a otra página', grupo: 'flujo', d: 'M2 2 H98 V65 L50 98 L2 65 Z', texto: [6, 6, 30, 6] },
  { id: 'anotacion', nombre: 'Anotación', grupo: 'flujo', d: 'M30 2 H2 V98 H30', abierta: true, texto: [4, 4, 4, 8] },
  { id: 'tarjeta', nombre: 'Tarjeta', grupo: 'flujo', d: 'M22 2 H98 V98 H2 V22 Z', texto: [10, 6, 6, 10] },
  { id: 'cintaPerforada', nombre: 'Cinta perforada', grupo: 'flujo', d: 'M2 12 C25 0 75 24 98 12 V88 C75 100 25 76 2 88 Z', texto: [20, 4, 20, 4] },
  { id: 'intercalar', nombre: 'Intercalar', grupo: 'flujo', d: 'M2 2 H98 L2 98 H98 Z' },
  { id: 'ordenar', nombre: 'Ordenar', grupo: 'flujo', d: 'M50 2 L98 50 L50 98 L2 50 Z M2 50 H98', texto: [24, 24, 24, 24] },
  { id: 'limiteBucle', nombre: 'Límite de bucle', grupo: 'flujo', d: 'M20 2 H80 L98 20 V98 H2 V20 Z', texto: [8, 6, 6, 6] },
  { id: 'circuloDoble', nombre: 'Círculo doble', grupo: 'flujo', d: `${circulo(50, 50, 48)} ${circulo(50, 50, 38)}`, texto: [20, 20, 20, 20] },
  { id: 'documentoEsquina', nombre: 'Archivo', grupo: 'flujo', d: 'M2 2 H70 L98 30 V98 H2 Z M70 2 V30 H98', texto: [32, 6, 6, 6] },
  { id: 'carpeta', nombre: 'Carpeta', grupo: 'flujo', d: 'M2 98 V8 H36 L44 18 H98 V98 Z', texto: [24, 6, 6, 6] },
  { id: 'rayo', nombre: 'Rayo', grupo: 'flujo', d: 'M60 2 L20 55 H48 L36 98 L82 40 H52 Z' },
  // Bocadillos
  { id: 'bocadilloRedondo', nombre: 'Bocadillo redondo', grupo: 'bocadillos', d: 'M50 4 C78 4 98 18 98 40 C98 62 78 76 50 76 C44 76 38 75 33 74 L14 96 L20 70 C8 63 2 52 2 40 C2 18 22 4 50 4 Z', texto: [10, 12, 30, 12] },
  { id: 'pensamiento', nombre: 'Pensamiento', grupo: 'bocadillos', d: 'M28 70 C10 70 4 58 12 50 C2 40 12 24 28 28 C30 10 54 6 62 18 C72 6 94 12 92 30 C100 36 100 54 88 58 C92 70 76 78 64 70 C56 80 36 80 28 70 Z M16 84 A6 6 0 1 0 28 84 A6 6 0 1 0 16 84 Z M6 94 A3 3 0 1 0 12 94 A3 3 0 1 0 6 94 Z', texto: [20, 14, 34, 14] },
  { id: 'avisoFlecha', nombre: 'Aviso con flecha', grupo: 'bocadillos', d: 'M2 2 H70 V36 H82 V22 L98 50 L82 78 V64 H70 V98 H2 Z', texto: [6, 34, 6, 6] },
  { id: 'avisoAbajo', nombre: 'Aviso hacia abajo', grupo: 'bocadillos', d: 'M2 2 H98 V62 H64 V76 H78 L50 98 L22 76 H36 V62 H2 Z', texto: [6, 6, 40, 6] },
  { id: 'explosion', nombre: 'Explosión', grupo: 'bocadillos', d: poligono(12, 0.72, -Math.PI / 2), texto: [26, 22, 22, 22] }
]

const POR_ID = new Map(FORMAS.map((f) => [f.id, f]))

export function formaPorId(id: unknown): FormaDef | null {
  return typeof id === 'string' ? (POR_ID.get(id) ?? null) : null
}

export const GRUPOS_FORMA: Array<{ id: GrupoForma; nombre: string }> = [
  { id: 'basicas', nombre: 'Formas básicas' },
  { id: 'flujo', nombre: 'Diagrama de flujo' },
  { id: 'bocadillos', nombre: 'Bocadillos' }
]

/** Quita tildes y pasa a minúsculas: para buscar «rombo» o «flecha» escriba como escriba. */
export const normalizar = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
