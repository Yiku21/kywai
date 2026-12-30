import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-03-clientes-zona-sugerencias',
  fecha: '2026-12-03',
  tipo: 'destacado',
  titulo: {
    es: 'Clientes nuevos: la zona se sugiere mientras escribes',
    en: 'New clients: the area is suggested as you type',
    pt: 'Clientes novos: a região é sugerida enquanto você digita',
    fr: 'Nouveaux clients : la zone est suggérée pendant la saisie',
    zh: '新客户：输入时自动推荐区域',
    hi: 'नए ग्राहक: लिखते समय इलाका सुझाया जाता है'
  },
  texto: {
    es: 'En «¿Dónde buscas clientes?», al escribir salen lugares como en Google Maps (ciudad, barrio, condado…) y eliges el bueno: kywai ya sabe qué Dallas es. Y la búsqueda ya no se queda en «OpenStreetMap no contestó»: pregunta a varios servidores de mapas a la vez y, si todos están llenos, usa otro camino gratis.',
    en: 'In “Where are you looking for clients?”, places appear as you type, like in Google Maps (city, neighborhood, county…), and you pick the right one: kywai knows which Dallas you mean. And the search no longer gets stuck on “OpenStreetMap didn’t respond”: it asks several map servers at once and, if they are all busy, uses another free route.',
    pt: 'Em «Onde você procura clientes?», ao digitar aparecem lugares como no Google Maps (cidade, bairro, condado…) e você escolhe o certo: o kywai já sabe qual Dallas é. E a busca não fica mais em «O OpenStreetMap não respondeu»: pergunta a vários servidores de mapas ao mesmo tempo e, se todos estiverem ocupados, usa outro caminho grátis.',
    fr: 'Dans « Où cherchez-vous des clients ? », des lieux apparaissent pendant la saisie, comme dans Google Maps (ville, quartier, comté…), et vous choisissez le bon : kywai sait de quel Dallas il s’agit. Et la recherche ne bloque plus sur « OpenStreetMap n’a pas répondu » : elle interroge plusieurs serveurs de cartes à la fois et, s’ils sont tous occupés, passe par une autre voie gratuite.',
    zh: '在「你在哪里找客户？」中，输入时会像 Google 地图一样出现地点（城市、街区、县……），选对的那个即可：kywai 就知道是哪个 Dallas。搜索也不会再卡在「OpenStreetMap 没有响应」：它会同时询问多个地图服务器，如果都忙，就走另一条免费途径。',
    hi: '«आप ग्राहक कहाँ ढूँढ रहे हैं?» में लिखते समय Google Maps की तरह जगहें दिखती हैं (शहर, मोहल्ला, काउंटी…) और आप सही चुनते हैं: kywai जान जाता है कि कौन-सा Dallas है। और खोज अब «OpenStreetMap ने जवाब नहीं दिया» पर नहीं अटकती: यह एक साथ कई नक्शा सर्वरों से पूछती है और अगर सब व्यस्त हों तो दूसरा मुफ़्त रास्ता अपनाती है।'
  }
} satisfies PatchNote
