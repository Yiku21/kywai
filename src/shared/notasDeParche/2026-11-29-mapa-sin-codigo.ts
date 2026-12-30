import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-mapa-sin-codigo',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'El mapa del proyecto explica por qué no hay mapa en carpetas sin código',
    en: 'The project map now explains why there is no map in folders without code',
    pt: 'O mapa do projeto explica por que não há mapa em pastas sem código',
    fr: 'La carte du projet explique pourquoi il n’y en a pas dans les dossiers sans code',
    zh: '没有代码的文件夹里，项目地图会说明为什么没有地图',
    hi: 'बिना कोड वाले फ़ोल्डर में प्रोजेक्ट मैप बताता है कि मैप क्यों नहीं बना'
  },
  texto: {
    es: 'En un proyecto que solo tiene documentos, «Mapa del proyecto» (pestaña Memoria) enseñaba un error en inglés («graph is empty») y «Reintentar» no servía de nada. Ahora dice con claridad que no hay código que mapear y que, si añades código, el mapa se crea solo.',
    en: 'In a project that only has documents, “Project map” (Memory tab) showed an English error (“graph is empty”) and “Retry” did nothing. Now it clearly says there is no code to map and that, if you add code, the map is built automatically.',
    pt: 'Num projeto que só tem documentos, o «Mapa do projeto» (aba Memória) mostrava um erro em inglês («graph is empty») e «Tentar de novo» não adiantava. Agora diz com clareza que não há código para mapear e que, se você adicionar código, o mapa é criado sozinho.',
    fr: 'Dans un projet qui ne contient que des documents, « Carte du projet » (onglet Mémoire) affichait une erreur en anglais (« graph is empty ») et « Réessayer » ne servait à rien. Maintenant elle dit clairement qu’il n’y a pas de code à cartographier et que, si vous ajoutez du code, la carte se crée toute seule.',
    zh: '在只有文档的项目里，“项目地图”（记忆标签页）会显示英文错误（“graph is empty”），点“重试”也没用。现在它会清楚地说明没有可映射的代码，添加代码后地图会自动创建。',
    hi: 'सिर्फ़ दस्तावेज़ वाले प्रोजेक्ट में «प्रोजेक्ट मैप» (मेमोरी टैब) अंग्रेज़ी में गड़बड़ी («graph is empty») दिखाता था और «फिर कोशिश करें» से कुछ नहीं होता था। अब वह साफ़ बताता है कि मैप करने लायक कोड नहीं है, और कोड जोड़ने पर मैप अपने आप बन जाएगा।'
  }
} satisfies PatchNote
