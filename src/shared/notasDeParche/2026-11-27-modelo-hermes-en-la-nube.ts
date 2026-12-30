import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-modelo-hermes-en-la-nube',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Ya puedes elegir el modelo de Hermes en la nube con OmniRoute',
    en: 'You can pick Hermes’s model again in the cloud with OmniRoute',
    pt: 'Você já pode escolher o modelo do Hermes na nuvem com o OmniRoute',
    fr: 'Vous pouvez de nouveau choisir le modèle de Hermes dans le cloud avec OmniRoute',
    zh: '在云端使用 OmniRoute 时又能选择 Hermes 的模型了',
    hi: 'क्लाउड में OmniRoute के साथ अब फिर Hermes का मॉडल चुन सकते हैं'
  },
  texto: {
    es: '«/model» y la ventana «Modelo de Hermes» decían que Hermes no tenía listas de modelos y pedían abrir `hermes model` en la terminal del Mac, que en la nube no existe. Ahora enseñan los modelos del OmniRoute de tu espacio.',
    en: '“/model” and the “Hermes model” window said Hermes had no model lists and asked you to open `hermes model` in the Mac terminal, which doesn’t exist in the cloud. They now show the models of your space’s OmniRoute.',
    pt: 'O «/model» e a janela «Modelo do Hermes» diziam que o Hermes não tinha listas de modelos e pediam para abrir `hermes model` no terminal do Mac, que não existe na nuvem. Agora mostram os modelos do OmniRoute do seu espaço.',
    fr: '« /model » et la fenêtre « Modèle de Hermes » disaient que Hermes n’avait pas de listes de modèles et demandaient d’ouvrir `hermes model` dans le terminal du Mac, qui n’existe pas dans le cloud. Elles affichent maintenant les modèles de l’OmniRoute de votre espace.',
    zh: '“/model”和“Hermes 模型”窗口之前提示 Hermes 没有模型列表，并要求在 Mac 终端里运行 `hermes model`，而云端没有这个终端。现在它们会显示你空间里 OmniRoute 的模型。',
    hi: '“/model” और “Hermes मॉडल” विंडो कहती थीं कि Hermes के पास मॉडल सूची नहीं है और Mac टर्मिनल में `hermes model` खोलने को कहती थीं, जो क्लाउड में नहीं होता। अब वे आपके स्पेस के OmniRoute के मॉडल दिखाती हैं।'
  }
} satisfies PatchNote
