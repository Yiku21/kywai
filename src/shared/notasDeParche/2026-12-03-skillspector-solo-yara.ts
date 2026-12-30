import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-03-skillspector-solo-yara',
  fecha: '2026-12-03',
  tipo: 'mejora',
  titulo: {
    es: 'Revisión de seguridad de habilidades: solo se bloquean las que coinciden con firmas de malware; las demás alertas se instalan con aviso',
    en: 'Skill security review: only skills matching malware signatures are blocked; other alerts install with a warning',
    pt: 'Revisão de segurança das habilidades: só são bloqueadas as que coincidem com assinaturas de malware; os outros alertas instalam-se com aviso',
    fr: 'Revue de sécurité des compétences : seules celles qui correspondent à des signatures de malware sont bloquées ; les autres alertes s’installent avec un avertissement',
    zh: '技能安全检查：只拦截与恶意软件特征匹配的技能；其他警报会安装并附带提醒',
    hi: 'स्किल की सुरक्षा जाँच: सिर्फ़ मैलवेयर पहचान से मेल खाने वाली स्किल रोकी जाती हैं; बाकी चेतावनियों वाली स्किल चेतावनी के साथ इंस्टॉल होती हैं'
  }
} satisfies PatchNote
