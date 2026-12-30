import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-pelicula-tamano-y-negro',
  fecha: '2026-11-26',
  tipo: 'arreglo',
  titulo: {
    es: 'Las películas con estilo ya no salen recortadas ni con un trozo negro: kywai mide el tamaño del vídeo y si la imagen llena el cuadro, y si no coincide con lo pedido se la devuelve al agente con las medidas',
    en: 'Styled films no longer come out cropped or with a black chunk: kywai measures the video size and whether the picture fills the frame, and if it does not match what you asked for it sends it back to the agent with the measurements',
    pt: 'Os filmes com estilo não saem mais cortados nem com um pedaço preto: o kywai mede o tamanho do vídeo e se a imagem preenche o quadro, e se não corresponder ao pedido devolve ao agente com as medidas',
    fr: 'Les films avec style ne sortent plus rognés ni avec un bloc noir : kywai mesure la taille de la vidéo et si l’image remplit le cadre, et si ça ne correspond pas à la demande il la renvoie à l’agent avec les mesures',
    zh: '风格影片不再被裁切或出现黑块：kywai 会测量视频尺寸以及画面是否铺满，如果与要求不符，就带着具体数值退回给智能体修正',
    hi: 'शैली वाली फ़िल्में अब कटी हुई या काले हिस्से के साथ नहीं निकलतीं: kywai वीडियो का आकार और तस्वीर के फ़्रेम भरने की जाँच करता है, और माँगे गए से न मिले तो माप के साथ एजेंट को लौटा देता है'
  }
} satisfies PatchNote
