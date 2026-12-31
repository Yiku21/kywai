import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-avisar-antes-de-que-caduque-la-sesion',
  fecha: '2026-12-30',
  tipo: 'mejora',
  titulo: {
    es: 'kywai te avisa en «Te necesita» unos días antes de que caduque la sesión de Claude, con un botón para entrar otra vez, antes de que se pare una tarea.',
    en: 'kywai tells you in “Needs you” a few days before Claude’s sign-in expires, with a button to sign in again before a task stops.',
    pt: 'O kywai avisa em «Precisa de você» alguns dias antes de a sessão do Claude expirar, com um botão para entrar de novo antes que uma tarefa pare.',
    fr: 'kywai te prévient dans « A besoin de toi » quelques jours avant l’expiration de la session de Claude, avec un bouton pour te reconnecter avant qu’une tâche ne s’arrête.',
    zh: '在 Claude 登录过期前几天，kywai 会在“需要你”中提醒，并提供重新登录按钮，避免任务中途停下。',
    hi: 'Claude का लॉगिन समाप्त होने से कुछ दिन पहले kywai “आपकी ज़रूरत है” में बताता है, और काम रुकने से पहले दोबारा साइन इन करने का बटन देता है।'
  }
} satisfies PatchNote
