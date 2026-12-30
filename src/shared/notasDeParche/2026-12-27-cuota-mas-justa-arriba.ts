import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-cuota-mas-justa-arriba',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'El botón de cuota de la cabecera enseña el agente que usas al que menos le queda, con su nombre («Hermes 26 %»), no el que más tiene',
    en: 'The quota button in the header shows the agent you use with the least left, by name (“Hermes 26%”), not the one with the most',
    pt: 'O botão de cota do cabeçalho mostra o agente que você usa com menos cota restante, com o nome («Hermes 26 %»), e não o que tem mais',
    fr: 'Le bouton de quota de l’en-tête montre l’agent que tu utilises à qui il reste le moins, avec son nom (« Hermes 26 % »), et non celui qui en a le plus',
    zh: '顶部的额度按钮现在显示你正在使用的智能体中剩余最少的那个及其名称（“Hermes 26%”），而不是剩余最多的',
    hi: 'हेडर का कोटा बटन अब आपके इस्तेमाल वाले उस एजेंट को नाम के साथ दिखाता है जिसका कोटा सबसे कम बचा है («Hermes 26%»), न कि सबसे ज़्यादा वाले को'
  }
} satisfies PatchNote
