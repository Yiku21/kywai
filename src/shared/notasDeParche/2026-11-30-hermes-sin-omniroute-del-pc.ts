import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-hermes-sin-omniroute-del-pc',
  fecha: '2026-11-30',
  tipo: 'arreglo',
  titulo: {
    es: 'En kywai cloud, Hermes solo usa el OmniRoute de tu espacio, nunca el de tu ordenador',
    en: 'In kywai cloud, Hermes only uses your space’s OmniRoute, never your computer’s',
    pt: 'No kywai cloud, o Hermes só usa o OmniRoute do seu espaço, nunca o do seu computador',
    fr: 'Dans kywai cloud, Hermes n’utilise que l’OmniRoute de votre espace, jamais celui de votre ordinateur',
    zh: '在 kywai cloud 中，Hermes 只使用你空间里的 OmniRoute，不再使用你电脑上的',
    hi: 'kywai cloud में Hermes सिर्फ़ आपके स्पेस के OmniRoute का उपयोग करता है, आपके कंप्यूटर के नहीं'
  },
  texto: {
    es: 'Antes, si Hermes apuntaba al OmniRoute de tu ordenador y estaba apagado, salía un error en rojo. Ahora, en la nube, Hermes usa siempre el OmniRoute de tu espacio (24/7, con las suscripciones de Mi cuenta): quitamos la opción de usar el del PC y un Hermes que seguía apuntado a él pasa solo al del espacio. Si tu espacio aún no tiene ninguna suscripción, el aviso dice que la conectes en Mi cuenta y queda en «Te necesita», sin error en rojo.',
    en: 'Before, if Hermes pointed at your computer’s OmniRoute and it was off, a red error appeared. Now, in the cloud, Hermes always uses your space’s OmniRoute (24/7, with the subscriptions from My account): we removed the option to use the PC’s one, and a Hermes still pointing at it switches by itself to your space’s. If your space has no subscription yet, the message tells you to connect one in My account and stays in “Needs you”, with no red error.',
    pt: 'Antes, se o Hermes apontava para o OmniRoute do seu computador e ele estava desligado, aparecia um erro em vermelho. Agora, na nuvem, o Hermes usa sempre o OmniRoute do seu espaço (24/7, com as assinaturas de Minha conta): removemos a opção de usar o do PC e um Hermes que ainda apontava para ele passa sozinho ao do espaço. Se o seu espaço ainda não tem nenhuma assinatura, o aviso diz para conectá-la em Minha conta e fica em «Precisa de você», sem erro em vermelho.',
    fr: 'Avant, si Hermes pointait vers l’OmniRoute de votre ordinateur et qu’il était éteint, une erreur rouge s’affichait. Désormais, dans le cloud, Hermes utilise toujours l’OmniRoute de votre espace (24 h/24, avec les abonnements de Mon compte) : nous avons retiré l’option d’utiliser celui du PC, et un Hermes qui y pointait encore passe tout seul à celui de l’espace. Si votre espace n’a pas encore d’abonnement, le message dit de le connecter dans Mon compte et reste dans « A besoin de vous », sans erreur rouge.',
    zh: '以前，如果 Hermes 指向你电脑上的 OmniRoute 而它已关闭，会出现红色错误。现在在云端，Hermes 始终使用你空间里的 OmniRoute（全天候，使用「我的账户」里的订阅）：我们移除了使用电脑上 OmniRoute 的选项，仍指向它的 Hermes 会自动改用空间里的。如果你的空间还没有订阅，提示会让你在「我的账户」中连接，并保留在「需要你」中，不再显示红色错误。',
    hi: 'पहले अगर Hermes आपके कंप्यूटर के OmniRoute की ओर इशारा करता था और वह बंद था, तो लाल त्रुटि दिखती थी। अब क्लाउड में Hermes हमेशा आपके स्पेस के OmniRoute का उपयोग करता है (24/7, «मेरा खाता» की सदस्यताओं के साथ): पीसी वाले का विकल्प हटा दिया गया है और जो Hermes अब भी उसकी ओर इशारा करता था वह अपने-आप स्पेस वाले पर चला जाता है। अगर आपके स्पेस में अभी कोई सदस्यता नहीं है, तो संदेश «मेरा खाता» में जोड़ने को कहता है और «आपकी ज़रूरत» में रहता है, बिना लाल त्रुटि के।'
  }
} satisfies PatchNote
