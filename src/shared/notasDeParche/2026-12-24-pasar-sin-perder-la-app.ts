import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-pasar-sin-perder-la-app',
  fecha: '2026-12-24',
  tipo: 'arreglo',
  titulo: {
    es: 'Al pasar a la nueva kywai, la versión vieja solo se quita cuando la nueva ya está instalada',
    en: 'When you switch to the new kywai, the old version is only removed once the new one is installed',
    pt: 'Ao mudar para o novo kywai, a versão antiga só é removida quando o novo já está instalado',
    fr: 'Au passage à la nouvelle kywai, l’ancienne version n’est retirée qu’une fois la nouvelle installée',
    zh: '切换到新版 kywai 时，只有新版安装完成后才会移除旧版',
    hi: 'नए kywai पर जाते समय पुराना संस्करण तभी हटता है जब नया इंस्टॉल हो चुका हो'
  }
} satisfies PatchNote
