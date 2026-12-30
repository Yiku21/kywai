import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-cine-ia-hoja-del-guion',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Cine IA ya monta la hoja del guion gráfico con las imágenes nuevas',
    en: 'Cine IA now builds the storyboard sheet with the new images',
    pt: 'O Cine IA volta a montar a folha do guião gráfico com as imagens novas',
    fr: 'Cine IA monte de nouveau la planche du storyboard avec les nouvelles images',
    zh: 'Cine IA 现在可以用新图像正常拼出分镜图',
    hi: 'Cine IA अब नई इमेज के साथ स्टोरीबोर्ड शीट फिर से बना लेता है'
  },
  texto: {
    es: 'Un /video de tipo cine podía acabar con «No se pudo montar la hoja del guion gráfico: Error marking filters as finished» cuando las imágenes llegaban en JPEG o WebP. Ahora se pasan a PNG antes de montarla y, si repites el vídeo, también se arreglan las que ya estaban dibujadas.',
    en: 'A cinema-type /video could end with “Could not build the storyboard sheet: Error marking filters as finished” when the images arrived as JPEG or WebP. They are now converted to PNG before building it, and if you retry the video, the ones already drawn are fixed too.',
    pt: 'Um /video do tipo cinema podia terminar com «Não foi possível montar a folha do guião gráfico: Error marking filters as finished» quando as imagens chegavam em JPEG ou WebP. Agora são convertidas para PNG antes de a montar e, se repetir o vídeo, as que já estavam desenhadas também ficam corrigidas.',
    fr: 'Une /video de type cinéma pouvait s’arrêter sur « Impossible de monter la planche du storyboard : Error marking filters as finished » quand les images arrivaient en JPEG ou WebP. Elles sont maintenant converties en PNG avant le montage et, si vous relancez la vidéo, celles déjà dessinées sont aussi corrigées.',
    zh: '电影类型的 /video 在图像以 JPEG 或 WebP 格式到达时，可能以“无法拼出分镜图：Error marking filters as finished”告终。现在会先把它们转换成 PNG 再拼图；如果你重试这个视频，已经画好的图像也会一并修复。',
    hi: 'सिनेमा-प्रकार का /video तब «स्टोरीबोर्ड शीट नहीं बन सकी: Error marking filters as finished» पर रुक सकता था जब इमेज JPEG या WebP में आती थीं। अब शीट बनाने से पहले उन्हें PNG में बदला जाता है, और वीडियो दोबारा चलाने पर पहले से बनी इमेज भी ठीक हो जाती हैं।'
  }
} satisfies PatchNote
