import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-hermes-despierto-escritorio',
  fecha: '2026-12-17',
  tipo: 'mejora',
  solo: 'equipo',
  titulo: {
    es: 'En la app de escritorio, Hermes se queda encendido mientras tengas kywai abierto: tu primer mensaje no espera a que arranque.',
    en: 'In the desktop app, Hermes stays on while kywai is open: your first message no longer waits for it to start.',
    pt: 'No app de desktop, o Hermes fica ligado enquanto o kywai estiver aberto: a sua primeira mensagem não espera ele iniciar.',
    fr: 'Dans l’app de bureau, Hermes reste allumé tant que kywai est ouvert : votre premier message n’attend plus son démarrage.',
    zh: '在桌面应用中，只要 kywai 开着，Hermes 就保持开启：你的第一条消息不用再等它启动。',
    hi: 'डेस्कटॉप ऐप में kywai खुला रहने तक Hermes चालू रहता है: आपका पहला संदेश उसके शुरू होने का इंतज़ार नहीं करता।'
  }
} satisfies PatchNote
