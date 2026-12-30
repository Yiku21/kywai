import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-13-texto-largo-como-archivo',
  fecha: '2026-12-13',
  tipo: 'mejora',
  titulo: {
    es: 'Si pegas un texto muy largo en el chat, va como archivo .md adjunto en vez de llenar el cuadro',
    en: 'Pasting a very long text into the chat attaches it as a .md file instead of filling the box',
    pt: 'Se colares um texto muito longo no chat, vai como ficheiro .md anexo em vez de encher a caixa',
    fr: 'Un texte très long collé dans le chat part en fichier .md joint au lieu de remplir la zone',
    zh: '在聊天中粘贴很长的文本时，会作为 .md 文件附上，而不是塞满输入框',
    hi: 'चैट में बहुत लंबा टेक्स्ट चिपकाने पर वह बॉक्स भरने के बजाय .md फ़ाइल के रूप में जुड़ जाता है'
  }
} satisfies PatchNote
