import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-08-reloj-actualizar-se-ve',
  fecha: '2026-12-08',
  tipo: 'mejora',
  titulo: {
    es: 'Reloj: se ve cómo va la actualización',
    en: 'Watch: see how the update is going',
    pt: 'Relógio: veja como vai a atualização',
    fr: 'Montre : on voit où en est la mise à jour',
    zh: '手表：可以看到更新进度',
    hi: 'घड़ी: अपडेट की प्रगति दिखती है'
  },
  texto: {
    es: 'Al tocar «Actualizar kywai», el reloj enseña a pantalla completa un anillo con lo que lleva descargado, luego «Instalando…» y, si Android pide confirmarlo, te dice dónde tocar. Si falla, dice por qué y puedes reintentar.',
    en: 'When you tap “Update kywai”, the watch shows a full-screen ring with the download progress, then “Installing…”, and if Android asks for confirmation it tells you where to tap. If it fails, it says why and you can try again.',
    pt: 'Ao tocar em «Atualizar kywai», o relógio mostra em tela cheia um anel com o progresso do download, depois «Instalando…» e, se o Android pedir confirmação, diz onde tocar. Se falhar, diz o motivo e você pode tentar de novo.',
    fr: 'Quand tu touches « Mettre à jour kywai », la montre affiche en plein écran un anneau avec la progression du téléchargement, puis « Installation… », et si Android demande de confirmer, elle te dit où toucher. En cas d’échec, elle dit pourquoi et tu peux réessayer.',
    zh: '轻触“更新 kywai”后，手表会全屏显示下载进度环，然后显示“正在安装…”；如果 Android 需要确认，会告诉你点哪里。失败时会说明原因，并可重试。',
    hi: '«kywai अपडेट करें» पर टैप करने पर घड़ी पूरी स्क्रीन पर डाउनलोड की प्रगति वाला घेरा दिखाती है, फिर «इंस्टॉल हो रहा है…», और अगर Android पुष्टि माँगे तो बताती है कि कहाँ टैप करना है। विफल होने पर कारण बताती है और आप फिर से कोशिश कर सकते हैं।'
  }
} satisfies PatchNote
