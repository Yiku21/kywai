import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-orden-imagen',
  fecha: '2026-11-28',
  tipo: 'destacado',
  titulo: {
    es: 'Nueva orden /imagen para crear una imagen al momento',
    en: 'New /imagen command to create an image right away',
    pt: 'Nova ordem /imagen para criar uma imagem na hora',
    fr: 'Nouvelle commande /imagen pour créer une image tout de suite',
    zh: '新命令 /imagen，可立即生成图片',
    hi: 'तुरंत इमेज बनाने के लिए नया /imagen आदेश'
  },
  texto: {
    es: 'Escribe «/imagen un perro en la playa al atardecer» y kywai te la dibuja en el chat. Añade «vertical» u «horizontal» para la forma y «alta calidad» para usar Nano Banana Pro (27 créditos; la normal cuesta 5 en kywai Cloud).',
    en: 'Type “/imagen a dog on the beach at sunset” and kywai draws it in the chat. Add “vertical” or “horizontal” for the shape and “high quality” to use Nano Banana Pro (27 credits; the normal one costs 5 on kywai Cloud).',
    pt: 'Escreve «/imagen um cão na praia ao pôr do sol» e o kywai desenha-a no chat. Acrescenta «vertical» ou «horizontal» para a forma e «alta qualidade» para usar o Nano Banana Pro (27 créditos; a normal custa 5 no kywai Cloud).',
    fr: 'Écris « /imagen un chien sur la plage au coucher du soleil » et kywai la dessine dans le chat. Ajoute « vertical » ou « horizontal » pour le format et « haute qualité » pour utiliser Nano Banana Pro (27 crédits ; la normale coûte 5 sur kywai Cloud).',
    zh: '输入“/imagen 日落时海滩上的一只狗”，kywai 会在聊天中为你画出来。加上“vertical”或“horizontal”指定形状，写上“高质量”则使用 Nano Banana Pro（27 积分；kywai Cloud 上普通质量为 5 积分）。',
    hi: '«/imagen सूर्यास्त के समय समुद्र तट पर एक कुत्ता» लिखें और kywai उसे चैट में बना देता है। आकार के लिए «vertical» या «horizontal» जोड़ें और Nano Banana Pro (27 क्रेडिट) के लिए «उच्च गुणवत्ता» लिखें (kywai Cloud में सामान्य की कीमत 5 है)।'
  }
} satisfies PatchNote
