import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-revisor-de-pedidos',
  fecha: '2026-11-28',
  tipo: 'mejora',
  solo: 'nube',
  titulo: {
    es: 'kywai revisa cada pedido de imagen o vídeo antes de gastar tus créditos',
    en: 'kywai now checks every image or video request before spending your credits',
    pt: 'A kywai agora revisa cada pedido de imagem ou vídeo antes de gastar os seus créditos',
    fr: 'kywai vérifie désormais chaque demande d’image ou de vidéo avant de dépenser vos crédits',
    zh: 'kywai 现在会在花费积分之前检查每个图片或视频请求',
    hi: 'kywai अब आपके क्रेडिट खर्च करने से पहले हर इमेज या वीडियो अनुरोध की जाँच करता है'
  },
  texto: {
    es: 'Las imágenes y los vídeos de kywai no muestran personas famosas, la cara de otra persona real ni menores en escenas que no tocan. Ahora kywai te lo dice antes de cobrar, y un pedido rechazado no gasta nada. La revisión de un pedido que sí se genera cuenta como una respuesta del Agente kywai (1 crédito cada 20).',
    en: 'kywai images and videos don’t show famous people, another real person’s face, or minors in scenes that aren’t appropriate. kywai now tells you before charging, and a rejected request costs nothing. Checking a request that does get generated counts as one kywai Agent reply (1 credit per 20).',
    pt: 'As imagens e os vídeos da kywai não mostram pessoas famosas, o rosto de outra pessoa real nem menores em cenas inadequadas. Agora a kywai avisa antes de cobrar, e um pedido recusado não gasta nada. A revisão de um pedido que é gerado conta como uma resposta do Agente kywai (1 crédito a cada 20).',
    fr: 'Les images et vidéos de kywai ne montrent pas de personnes célèbres, le visage d’une autre personne réelle, ni de mineurs dans des scènes inappropriées. kywai vous le dit désormais avant de facturer, et une demande refusée ne coûte rien. La vérification d’une demande acceptée compte comme une réponse de l’Agent kywai (1 crédit toutes les 20).',
    zh: 'kywai 的图片和视频不会出现名人、其他真实人物的脸，也不会让未成年人出现在不合适的场景中。现在 kywai 会在扣费前告诉你，被拒绝的请求不花任何积分。通过检查并生成的请求，其检查算作 kywai 智能体的一次回答（每 20 次回答 1 积分）。',
    hi: 'kywai की इमेज और वीडियो में मशहूर लोग, किसी और असली व्यक्ति का चेहरा या अनुचित दृश्यों में नाबालिग नहीं दिखाए जाते। अब kywai शुल्क लेने से पहले ही बता देता है, और अस्वीकार किए गए अनुरोध पर कुछ खर्च नहीं होता। जो अनुरोध बन जाता है, उसकी जाँच kywai एजेंट का एक जवाब गिनी जाती है (हर 20 पर 1 क्रेडिट)।'
  }
} satisfies PatchNote
