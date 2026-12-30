import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-personaje-con-fotos-sin-falso-desnudos',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'Generar personaje con tus fotos ya no sale como «imágenes sexuales o desnudos»',
    en: 'Generate character with your photos no longer fails as “sexual images or nudes”',
    pt: 'Gerar personagem com as suas fotos já não falha como «imagens sexuais ou nudez»',
    fr: 'Générer un personnage avec vos photos n’échoue plus comme « images sexuelles ou nus »',
    zh: '用照片生成角色不再被误判为“色情或裸体图片”',
    hi: 'अपनी फ़ोटो से किरदार बनाना अब «यौन या नग्न चित्र» के नाम पर नहीं रुकता'
  },
  texto: {
    es: 'El filtro de seguridad leía «el mismo sexo que en la foto» del encargo del personaje como contenido sexual y rechazaba la hoja aunque tus fotos fueran normales. Ahora el encargo dice «el mismo género» y el filtro de la nube ya no se confunde con esa frase; lo sexual de verdad sigue bloqueado. Además, el aviso de error ya no acaba con dos puntos («..»).',
    en: 'The safety filter read “the same sex as in the photo” in the character request as sexual content and rejected the sheet even with ordinary photos. Now the request says “the same gender” and the cloud filter is no longer fooled by that phrase; truly sexual content is still blocked. Also, the error message no longer ends with two periods (“..”).',
    pt: 'O filtro de segurança lia «o mesmo sexo da foto» no pedido do personagem como conteúdo sexual e rejeitava a folha mesmo com fotos normais. Agora o pedido diz «o mesmo género» e o filtro da nuvem já não se confunde com essa frase; o conteúdo realmente sexual continua bloqueado. Além disso, o aviso de erro já não termina com dois pontos («..»).',
    fr: 'Le filtre de sécurité lisait « le même sexe que sur la photo » dans la demande du personnage comme du contenu sexuel et rejetait la planche même avec des photos ordinaires. Désormais la demande dit « le même genre » et le filtre du cloud ne se trompe plus sur cette phrase ; le contenu réellement sexuel reste bloqué. De plus, le message d’erreur ne se termine plus par deux points (« .. »).',
    zh: '安全过滤器把角色请求里的“与照片相同的性别”当成了色情内容，即使照片很正常也会拒绝生成角色图。现在请求改为“相同的性别（男或女）”，云端过滤器不会再被这句话误导；真正的色情内容仍然会被拦截。另外，错误提示不再以两个句号（“..”）结尾。',
    hi: 'सुरक्षा फ़िल्टर किरदार के अनुरोध में «फ़ोटो जैसा ही लिंग» को यौन सामग्री समझकर सामान्य फ़ोटो होने पर भी शीट रोक देता था। अब अनुरोध में «वही जेंडर» लिखा जाता है और क्लाउड फ़िल्टर इस वाक्य से भ्रमित नहीं होता; असली यौन सामग्री अब भी रोकी जाती है। साथ ही, त्रुटि संदेश अब दो बिंदुओं («..») पर नहीं खत्म होता।'
  }
} satisfies PatchNote
