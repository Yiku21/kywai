import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-actualizar-sin-esperas',
  fecha: '2026-11-26',
  tipo: 'mejora',
  titulo: {
    es: 'Actualizar tu espacio en la nube tarda segundos',
    en: 'Updating your cloud space takes seconds',
    pt: 'Atualizar seu espaço na nuvem leva segundos',
    fr: 'Mettre à jour ton espace cloud ne prend que quelques secondes',
    zh: '更新你的云空间只需几秒钟',
    hi: 'आपके क्लाउड स्पेस का अपडेट अब कुछ ही सेकंड में हो जाता है'
  },
  texto: {
    es: 'Al pulsar «Actualizar ahora», el servidor ya no copia todos tus datos antes de cambiar de versión (la copia de seguridad es la de cada noche) y atiende el botón al momento. Pasa de varios minutos a unos 10-25 segundos, y la barra ya no dice «Unos 4 min».',
    en: 'When you press “Update now”, the server no longer copies all your data before switching versions (your backup is the nightly one) and answers the button right away. It goes from several minutes to about 10-25 seconds, and the bar no longer says “About 4 min”.',
    pt: 'Ao tocar em «Atualizar agora», o servidor não copia mais todos os seus dados antes de trocar de versão (o backup é o de cada noite) e atende o botão na hora. Passa de vários minutos para uns 10-25 segundos, e a barra não diz mais «Uns 4 min».',
    fr: 'Quand tu appuies sur « Mettre à jour maintenant », le serveur ne copie plus toutes tes données avant de changer de version (la sauvegarde est celle de chaque nuit) et répond tout de suite au bouton. On passe de plusieurs minutes à 10-25 secondes environ, et la barre n’affiche plus « Environ 4 min ».',
    zh: '点击“立即更新”后，服务器不再在切换版本前复制你的全部数据（备份改为每晚一次），并会立刻响应按钮。更新时间从几分钟缩短到大约 10-25 秒，进度条也不再显示“约 4 分钟”。',
    hi: '«अभी अपडेट करें» दबाने पर सर्वर अब संस्करण बदलने से पहले आपका सारा डेटा नहीं कॉपी करता (बैकअप हर रात का ही है) और बटन को तुरंत संभालता है। समय कई मिनट से घटकर लगभग 10-25 सेकंड रह गया है, और बार अब «लगभग 4 मिनट» नहीं बताती।'
  }
} satisfies PatchNote
