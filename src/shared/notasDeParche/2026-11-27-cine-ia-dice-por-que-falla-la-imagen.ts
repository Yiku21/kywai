import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-cine-ia-dice-por-que-falla-la-imagen',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Cine IA dice por qué no pudo dibujar un plano',
    en: 'AI Cinema now says why it could not draw a shot',
    pt: 'O Cine IA agora diz por que não conseguiu desenhar um plano',
    fr: 'Cine IA dit maintenant pourquoi il n’a pas pu dessiner un plan',
    zh: 'Cine IA 现在会说明为什么无法绘制某个镜头',
    hi: 'Cine IA अब बताता है कि कोई शॉट क्यों नहीं बन सका'
  },
  texto: {
    es: 'Cuando Cine IA no podía dibujar la imagen de un plano, solo decía «No se pudo dibujar la imagen del plano 1». Ahora añade el motivo (por ejemplo, que Gemini rechazó la clave o que la facturación no está activada), para que se sepa qué arreglar.',
    en: 'When AI Cinema could not draw a shot’s image, it only said “The image for shot 1 could not be drawn”. Now it adds the reason (for example, that Gemini rejected the key or billing is not enabled), so you know what to fix.',
    pt: 'Quando o Cine IA não conseguia desenhar a imagem de um plano, só dizia «Não foi possível desenhar a imagem do plano 1». Agora acrescenta o motivo (por exemplo, que o Gemini recusou a chave ou que o faturamento não está ativado), para que se saiba o que corrigir.',
    fr: 'Quand Cine IA n’arrivait pas à dessiner l’image d’un plan, il disait seulement « L’image du plan 1 n’a pas pu être dessinée ». Il ajoute maintenant la raison (par exemple, Gemini a refusé la clé ou la facturation n’est pas activée), pour savoir quoi corriger.',
    zh: '以前 Cine IA 画不出某个镜头的图片时，只显示“无法绘制第 1 个镜头的图片”。现在会补上原因（例如 Gemini 拒绝了密钥，或未开启计费），方便你知道该修什么。',
    hi: 'जब Cine IA किसी शॉट की तस्वीर नहीं बना पाता था, तो बस «शॉट 1 की तस्वीर नहीं बन सकी» दिखता था। अब वह कारण भी जोड़ता है (जैसे Gemini ने कुंजी अस्वीकार की या बिलिंग चालू नहीं है), ताकि पता चले क्या ठीक करना है।'
  }
} satisfies PatchNote
