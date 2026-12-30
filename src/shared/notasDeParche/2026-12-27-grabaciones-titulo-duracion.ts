import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-grabaciones-titulo-duracion',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Grabaciones: títulos que se entienden, la duración ya no se confunde con la hora, y un aviso cuando algo no se oyó bien.',
    en: 'Recordings: readable titles, the length is no longer confused with the time of day, and a notice when something wasn’t heard clearly.',
    pt: 'Gravações: títulos que se entendem, a duração já não se confunde com a hora, e um aviso quando algo não foi ouvido bem.',
    fr: 'Enregistrements : des titres lisibles, la durée ne se confond plus avec l’heure, et un avis quand quelque chose a été mal entendu.',
    zh: '录音：标题清楚易懂，时长不再与时刻混淆，听不清的内容会有提示。',
    hi: 'रिकॉर्डिंग: साफ़ शीर्षक, अवधि अब समय से नहीं उलझती, और कुछ ठीक से न सुना गया हो तो सूचना।'
  }
} satisfies PatchNote
