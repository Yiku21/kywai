import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-asistente-de-video-dondeformato',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: '«/video» empieza por dónde lo haces y elige el formato',
    en: '“/video” now starts with where to make it and lets you pick the aspect ratio',
    pt: 'O «/video» começa por onde fazer e deixa escolher a proporção',
    fr: '« /video » commence par l’endroit où le faire et laisse choisir le format',
    zh: '“/video”先问在哪里制作，并可选择画面比例',
    hi: '“/video” अब पहले पूछता है कि कहाँ बनाना है और आस्पेक्ट रेशियो चुनने देता है'
  },
  texto: {
    es: 'La primera diapositiva de /video es ahora «Dónde quieres hacerlo»: tu ordenador (con lo que cumple el equipo) o kywai Cloud. La segunda es «Formato y duración»: eliges la relación de aspecto, Vertical 9:16 u Horizontal 16:9, y la duración, Reel, Vídeo o Largo. El formato elegido manda sobre lo demás y se escribe como formato:vertical o formato:horizontal.',
    en: 'The first /video slide is now “Where do you want to make it?”: your computer (with what it meets) or kywai Cloud. The second is “Format and length”: you pick the aspect ratio, Vertical 9:16 or Horizontal 16:9, and the length, Reel, Video or Long. The chosen format overrides everything else and is written as formato:vertical or formato:horizontal.',
    pt: 'O primeiro slide do /video agora é «Onde você quer fazer»: o seu computador (com o que ele cumpre) ou o kywai Cloud. O segundo é «Formato e duração»: você escolhe a proporção, Vertical 9:16 ou Horizontal 16:9, e a duração, Reel, Vídeo ou Longo. O formato escolhido manda sobre o resto e se escreve como formato:vertical ou formato:horizontal.',
    fr: 'La première diapositive de /video est maintenant « Où voulez-vous le faire ? » : votre ordinateur (avec ce qu’il remplit) ou kywai Cloud. La deuxième est « Format et durée » : vous choisissez le format d’image, Vertical 9:16 ou Horizontal 16:9, et la durée, Reel, Vidéo ou Long. Le format choisi l’emporte sur le reste et s’écrit formato:vertical ou formato:horizontal.',
    zh: '/video 的第一张幻灯片现在是“你想在哪里制作？”：你的电脑（会显示是否满足要求）或 kywai Cloud。第二张是“格式和时长”：选择画面比例（竖屏 9:16 或横屏 16:9）和时长（Reel、视频或长视频）。所选格式优先于其他设置，会写成 formato:vertical 或 formato:horizontal。',
    hi: '/video की पहली स्लाइड अब «आप इसे कहाँ बनाना चाहते हैं?» है: आपका कंप्यूटर (वह क्या पूरा करता है, इसके साथ) या kywai Cloud। दूसरी «फ़ॉर्मेट और अवधि» है: आप आस्पेक्ट रेशियो (वर्टिकल 9:16 या हॉरिजॉन्टल 16:9) और अवधि (Reel, वीडियो या लंबा) चुनते हैं। चुना हुआ फ़ॉर्मेट बाक़ी सब पर भारी पड़ता है और formato:vertical या formato:horizontal के रूप में लिखा जाता है।'
  }
} satisfies PatchNote
