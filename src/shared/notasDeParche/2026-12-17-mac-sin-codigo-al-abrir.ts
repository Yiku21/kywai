import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-mac-sin-codigo-al-abrir',
  fecha: '2026-12-17',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai 2.0 en el Mac ya no pide el código de acceso al abrirse',
    en: 'kywai 2.0 on Mac no longer asks for the access code when it opens',
    pt: 'O kywai 2.0 no Mac já não pede o código de acesso ao abrir',
    fr: 'kywai 2.0 sur Mac ne demande plus le code d’accès à l’ouverture',
    zh: 'Mac 上的 kywai 2.0 打开时不再要求输入访问码',
    hi: 'Mac पर kywai 2.0 खुलते समय अब एक्सेस कोड नहीं माँगता'
  },
  texto: {
    es: 'Al abrir la app en el Mac salía la pantalla «Código de acceso» aunque la app ya lo tenía. El Mac no guardaba bien la sesión de la ventana al entrar. Ahora entra sola, como en Windows.',
    en: 'When opening the app on Mac, the «Access code» screen appeared even though the app already had the code. The Mac was not keeping the window’s session on the way in. Now it signs in by itself, as on Windows.',
    pt: 'Ao abrir a app no Mac aparecia o ecrã «Código de acesso», embora a app já o tivesse. O Mac não guardava bem a sessão da janela ao entrar. Agora entra sozinha, como no Windows.',
    fr: 'À l’ouverture de l’app sur Mac, l’écran « Code d’accès » s’affichait alors que l’app avait déjà le code. Le Mac ne gardait pas la session de la fenêtre à l’entrée. Maintenant elle entre toute seule, comme sous Windows.',
    zh: '在 Mac 上打开应用时，即使应用已经有访问码，也会出现「访问码」页面。Mac 在进入时没有保存窗口的会话。现在它会像 Windows 上一样自动进入。',
    hi: 'Mac पर ऐप खोलते समय «एक्सेस कोड» स्क्रीन आ जाती थी, जबकि ऐप के पास कोड पहले से था। Mac अंदर जाते समय विंडो का सेशन ठीक से नहीं रखता था। अब यह Windows की तरह अपने आप अंदर चली जाती है।'
  }
} satisfies PatchNote
