import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-14-barra-descarga-actualizacion',
  fecha: '2026-12-14',
  tipo: 'mejora',
  titulo: {
    es: 'Actualizaciones: kywai avisa sola cuando hay versión nueva; «Descargar actualización» enseña una barra con cómo va (porcentaje, MB y lo que falta) e «Instalar y reiniciar» la instala por detrás, sin ventanas del instalador, y vuelve a abrir kywai',
    en: 'Updates: kywai tells you by itself when there’s a new version; “Download update” shows a bar with how it’s going (percentage, MB and time left) and “Install and restart” installs it in the background, with no installer windows, and opens kywai again',
    pt: 'Atualizações: o kywai avisa sozinho quando há versão nova; «Baixar atualização» mostra uma barra com o progresso (porcentagem, MB e o que falta) e «Instalar e reiniciar» instala em segundo plano, sem janelas do instalador, e abre o kywai de novo',
    fr: 'Mises à jour : kywai prévient tout seul quand il y a une nouvelle version ; « Télécharger la mise à jour » montre une barre de progression (pourcentage, Mo et temps restant) et « Installer et redémarrer » l’installe en arrière-plan, sans fenêtres d’installation, puis rouvre kywai',
    zh: '更新：有新版本时 kywai 会自动提醒；“下载更新”会用进度条显示进度（百分比、MB 和剩余时间），“安装并重启”会在后台安装，不弹出安装程序窗口，然后重新打开 kywai',
    hi: 'अपडेट: नया संस्करण आने पर kywai अपने-आप बताता है; «अपडेट डाउनलोड करें» एक पट्टी में प्रगति दिखाता है (प्रतिशत, MB और बचा समय) और «इंस्टॉल करें और फिर से शुरू करें» इसे पीछे से, बिना इंस्टॉलर की खिड़कियों के, इंस्टॉल करके kywai फिर खोलता है'
  }
} satisfies PatchNote
