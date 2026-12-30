import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-traducir-en-respuesta-rapida',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Las traducciones salen en el idioma que pides',
    en: 'Translations come out in the language you ask for',
    pt: 'As traduções saem no idioma que você pede',
    fr: 'Les traductions sortent dans la langue demandée',
    zh: '翻译会用你要求的语言输出',
    hi: 'अनुवाद आपकी माँगी हुई भाषा में मिलते हैं'
  },
  texto: {
    es: 'Si le pedías a kywai «tradúceme al inglés: buenos días», a veces te devolvía el mismo texto en español. Ahora la respuesta rápida lo entiende como una traducción y te da solo el texto en el idioma pedido, sin saludos añadidos.',
    en: 'If you asked kywai “translate this into English: buenos días”, it sometimes gave you the same Spanish text back. The quick reply now understands it as a translation and gives you just the text in the language you asked for, with no added greetings.',
    pt: 'Se você pedia ao kywai «traduza para o inglês: buenos días», às vezes ele devolvia o mesmo texto em espanhol. Agora a resposta rápida entende isso como uma tradução e dá só o texto no idioma pedido, sem saudações a mais.',
    fr: 'Si vous demandiez à kywai « traduis en anglais : buenos días », il vous renvoyait parfois le même texte en espagnol. La réponse rapide le comprend désormais comme une traduction et vous donne uniquement le texte dans la langue demandée, sans salutations ajoutées.',
    zh: '以前如果你让 kywai“翻译成英文：buenos días”，它有时会原样返回西班牙语。现在快速回复会把它当作翻译，只给出你要求的语言的文本，不再多加问候。',
    hi: 'अगर आप kywai से कहते थे «इसे अंग्रेज़ी में अनुवाद करो: buenos días», तो वह कभी-कभी वही स्पेनिश पाठ लौटा देता था। अब त्वरित उत्तर इसे अनुवाद समझता है और आपकी माँगी भाषा में केवल पाठ देता है, बिना अतिरिक्त अभिवादन के।'
  }
} satisfies PatchNote
