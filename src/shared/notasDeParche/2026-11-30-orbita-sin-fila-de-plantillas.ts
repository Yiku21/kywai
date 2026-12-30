import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-orbita-sin-fila-de-plantillas',
  fecha: '2026-11-30',
  tipo: 'mejora',
  titulo: {
    es: 'Órbita: el chat sin la fila de plantillas encima',
    en: 'Órbita: the chat without the template row on top',
    pt: 'Órbita: o chat sem a fila de modelos por cima',
    fr: 'Órbita : le chat sans la rangée de modèles au-dessus',
    zh: 'Órbita：聊天框上方不再有模板栏',
    hi: 'Órbita: चैट के ऊपर अब टेम्पलेट की पंक्ति नहीं'
  },
  texto: {
    es: 'En el móvil ya no sale la fila de botones de plantillas (Revisar PR, Resumir carpeta, Buscar fallos…) encima del cuadro del chat, para que el chat tenga más sitio. Las plantillas se siguen lanzando escribiendo «/» y su orden, por ejemplo «/revisar-pr 42». En el escritorio y en el navegador la fila sigue igual.',
    en: 'On the phone, the row of template buttons (Review PR, Summarize folder, Find bugs…) no longer appears above the chat box, so the chat has more room. You can still launch templates by typing «/» and their command, for example «/revisar-pr 42». On the desktop and in the browser the row stays the same.',
    pt: 'No telemóvel já não aparece a fila de botões de modelos (Rever PR, Resumir pasta, Procurar erros…) por cima da caixa do chat, para o chat ter mais espaço. Os modelos continuam a lançar-se escrevendo «/» e o seu comando, por exemplo «/revisar-pr 42». No computador e no navegador a fila fica igual.',
    fr: 'Sur le téléphone, la rangée de boutons de modèles (Revoir la PR, Résumer le dossier, Chercher des bugs…) n’apparaît plus au-dessus de la zone de chat, pour laisser plus de place au chat. Les modèles se lancent toujours en tapant « / » et leur commande, par exemple « /revisar-pr 42 ». Sur l’ordinateur et dans le navigateur, la rangée ne change pas.',
    zh: '手机上，聊天框上方不再显示模板按钮栏（审查 PR、总结文件夹、查找错误……），让聊天有更多空间。仍可输入“/”加命令来使用模板，例如“/revisar-pr 42”。电脑端和浏览器中的模板栏保持不变。',
    hi: 'फ़ोन पर चैट बॉक्स के ऊपर टेम्पलेट बटनों की पंक्ति (PR जाँचें, फ़ोल्डर का सारांश, गड़बड़ियाँ खोजें…) अब नहीं दिखती, ताकि चैट को ज़्यादा जगह मिले। टेम्पलेट अब भी «/» और उनका कमांड लिखकर चलते हैं, जैसे «/revisar-pr 42»। डेस्कटॉप और ब्राउज़र में पंक्ति वैसी ही रहती है।'
  }
} satisfies PatchNote
