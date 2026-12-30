import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-seguridad-claves-y-detener',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Más seguridad: cada agente recibe solo sus claves, ningún secreto asoma mientras se escribe la respuesta, «Detener» para del todo, la extensión solo captura la pestaña permitida y una web ajena no puede usar las funciones del escritorio.',
    en: 'Safer: each agent only gets its own keys, no secret shows while a reply is being written, “Stop” stops everything, the extension only captures the allowed tab and an outside website can’t use desktop features.',
    pt: 'Mais segurança: cada agente recebe só as suas chaves, nenhum segredo aparece enquanto a resposta é escrita, «Parar» para tudo, a extensão só captura a aba permitida e um site alheio não pode usar as funções do computador.',
    fr: 'Plus de sécurité : chaque agent ne reçoit que ses clés, aucun secret n’apparaît pendant l’écriture de la réponse, « Arrêter » arrête tout, l’extension ne capture que l’onglet autorisé et un site extérieur ne peut pas utiliser les fonctions du bureau.',
    zh: '更安全：每个代理只拿到自己的密钥，回复生成时不会露出任何机密，“停止”会彻底停下，扩展只截取允许的标签页，外部网站无法使用桌面功能。',
    hi: 'ज़्यादा सुरक्षा: हर एजेंट को सिर्फ़ उसकी कुंजियाँ मिलती हैं, जवाब लिखते समय कोई राज़ नहीं दिखता, «रोकें» सब कुछ रोक देता है, एक्सटेंशन सिर्फ़ अनुमति वाला टैब कैप्चर करता है और कोई बाहरी वेबसाइट डेस्कटॉप की सुविधाएँ इस्तेमाल नहीं कर सकती।'
  }
} satisfies PatchNote
