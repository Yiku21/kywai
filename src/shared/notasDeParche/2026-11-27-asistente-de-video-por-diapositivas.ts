import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-asistente-de-video-por-diapositivas',
  fecha: '2026-11-27',
  tipo: 'destacado',
  titulo: {
    es: '«/video» ahora es un asistente paso a paso',
    en: '“/video” is now a step-by-step assistant',
    pt: 'O «/video» agora é um assistente passo a passo',
    fr: '« /video » devient un assistant pas à pas',
    zh: '“/video”现在是分步向导',
    hi: '“/video” अब कदम-दर-कदम सहायक है'
  },
  texto: {
    es: 'Al escribir /video se abre un asistente con una diapositiva cada vez: formato y duración, tipo de vídeo, personajes, estilo, voz y calidad. Al elegir algo pasa solo a la siguiente y «Atrás» vuelve. Los estilos salen por orden alfabético y con su muestra (ya no está «El de kywai (rápido)»), las voces de todos los idiomas van juntas, en femeninas y masculinas, y en la última diapositiva ves cuántos créditos kywai gastará.',
    en: 'Typing /video opens an assistant with one slide at a time: format and length, video type, characters, style, voice and quality. Choosing something moves on by itself and “Back” goes back. Styles are listed alphabetically with their sample (“The kywai one (quick)” is gone), voices from every language sit together as female and male, and the last slide shows how many kywai credits it will use.',
    pt: 'Ao escrever /video abre-se um assistente com um slide de cada vez: formato e duração, tipo de vídeo, personagens, estilo, voz e qualidade. Ao escolher algo, passa sozinho ao seguinte e «Voltar» volta. Os estilos aparecem em ordem alfabética e com a sua amostra (o «O da kywai (rápido)» saiu), as vozes de todos os idiomas ficam juntas, em femininas e masculinas, e no último slide você vê quantos créditos kywai vai gastar.',
    fr: 'En tapant /video, un assistant s’ouvre avec une diapositive à la fois : format et durée, type de vidéo, personnages, style, voix et qualité. En choisissant, il passe seul à la suivante et « Retour » revient en arrière. Les styles sont classés par ordre alphabétique avec leur aperçu (« Celui de kywai (rapide) » a disparu), les voix de toutes les langues sont réunies, en féminines et masculines, et la dernière diapositive indique combien de crédits kywai seront dépensés.',
    zh: '输入 /video 会打开一个向导，一次只显示一张幻灯片：格式和时长、视频类型、角色、风格、声音和质量。选择后会自动进入下一张，“上一步”可返回。风格按字母顺序排列并带示例图（“kywai 的（快速）”已移除），所有语言的声音放在一起，分为女声和男声，最后一张会显示将消耗多少 kywai 积分。',
    hi: '/video लिखने पर एक सहायक खुलता है जो एक बार में एक स्लाइड दिखाता है: फ़ॉर्मेट और अवधि, वीडियो का प्रकार, किरदार, शैली, आवाज़ और गुणवत्ता। कुछ चुनते ही वह अपने आप अगली स्लाइड पर चला जाता है और «वापस» से पीछे जाते हैं। शैलियाँ वर्णानुक्रम में और नमूने के साथ दिखती हैं («kywai वाली (तेज़)» हट गई है), सभी भाषाओं की आवाज़ें महिला और पुरुष में एक साथ हैं, और आख़िरी स्लाइड में दिखता है कि कितने kywai क्रेडिट लगेंगे।'
  }
} satisfies PatchNote
