import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-charla-corta-codex-claude',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Un mensaje directo corto a Codex o Claude responde antes',
    en: 'A short direct message to Codex or Claude gets answered sooner',
    pt: 'Uma mensagem direta curta ao Codex ou ao Claude é respondida mais depressa',
    fr: 'Un court message direct à Codex ou à Claude reçoit une réponse plus vite',
    zh: '给 Codex 或 Claude 的简短直接消息回复更快',
    hi: 'Codex या Claude को छोटा सीधा संदेश भेजने पर जवाब जल्दी मिलता है'
  },
  texto: {
    es: 'Un «hola» o una pregunta suelta a Codex o a Claude tardaba unos 5 s: iban con esfuerzo alto y con las herramientas de tus apps conectadas (unos 16 000 tokens de entrada) aunque el mensaje no hablara de ellas. Ahora un mensaje directo corto y sin adjuntos va con esfuerzo bajo y solo lleva tus apps conectadas si lo que escribes las nombra (GitHub, Gmail, Drive…). Lo largo, con adjuntos o encargado a un equipo sigue como siempre.',
    en: 'A “hello” or a quick question to Codex or Claude took about 5 s: they ran at high effort and carried the tools of your connected apps (about 16,000 input tokens) even when the message did not mention them. Now a short direct message without attachments runs at low effort and only carries your connected apps if what you write names them (GitHub, Gmail, Drive…). Longer messages, messages with attachments and team work stay as before.',
    pt: 'Um «olá» ou uma pergunta solta ao Codex ou ao Claude levava uns 5 s: iam com esforço alto e com as ferramentas dos seus apps conectados (uns 16 000 tokens de entrada) mesmo que a mensagem não falasse deles. Agora uma mensagem direta curta e sem anexos vai com esforço baixo e só leva os seus apps conectados se o que escreve os nomeia (GitHub, Gmail, Drive…). O que é longo, tem anexos ou é encarregado a uma equipe continua como sempre.',
    fr: 'Un « bonjour » ou une question rapide à Codex ou à Claude prenait environ 5 s : ils tournaient en effort élevé et emportaient les outils de vos apps connectées (environ 16 000 jetons d’entrée) même quand le message n’en parlait pas. Désormais un court message direct sans pièce jointe tourne en effort faible et n’emporte vos apps connectées que si ce que vous écrivez les nomme (GitHub, Gmail, Drive…). Le long, avec pièces jointes ou confié à une équipe reste comme avant.',
    zh: '给 Codex 或 Claude 发一句“你好”或随口一问要约 5 秒：它们以高强度运行，并带着你已连接应用的工具（约 16000 个输入词元），即使消息根本没提到这些应用。现在，不带附件的简短直接消息以低强度运行，只有你写的内容提到已连接应用（GitHub、Gmail、云端硬盘等）时才带上它们。较长的消息、带附件的消息和交给团队的工作保持不变。',
    hi: 'Codex या Claude को «नमस्ते» या कोई छोटा सवाल भेजने पर करीब 5 सेकंड लगते थे: वे ऊँचे प्रयास पर चलते थे और आपके जुड़े हुए ऐप्स के टूल (करीब 16,000 इनपुट टोकन) साथ ले जाते थे, भले ही संदेश में उनका ज़िक्र न हो। अब बिना अटैचमेंट वाला छोटा सीधा संदेश कम प्रयास पर चलता है और आपके जुड़े ऐप्स तभी साथ जाते हैं जब आपके लिखे में उनका नाम हो (GitHub, Gmail, Drive…)। लंबे संदेश, अटैचमेंट वाले संदेश और टीम को सौंपा गया काम पहले जैसा ही रहता है।'
  }
} satisfies PatchNote
