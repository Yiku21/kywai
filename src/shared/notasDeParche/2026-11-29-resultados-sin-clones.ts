import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-resultados-sin-clones',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Resultados ya no se llena con los archivos de los repositorios',
    en: 'Results no longer fills up with files from the repositories',
    pt: 'Resultados não se enche mais com os arquivos dos repositórios',
    fr: 'Résultats ne se remplit plus des fichiers des dépôts',
    zh: '“结果”不再被代码仓库里的文件塞满',
    hi: 'नतीजे अब रिपॉज़िटरी की फ़ाइलों से नहीं भरते'
  },
  texto: {
    es: 'Un cambio de rama o un pull en un repositorio del proyecto ya no cuenta como cientos de resultados nuevos, ni enseña sus imágenes en el cuadro «Trabajando». Los resultados antiguos de repos/ y graphify-out/ se quitan de la lista una sola vez; los archivos del disco no se tocan.',
    en: 'Switching branch or pulling in a project repository no longer counts as hundreds of new results, nor shows its images in the “Working” box. The old results from repos/ and graphify-out/ are removed from the list once; the files on disk are untouched.',
    pt: 'Trocar de branch ou fazer um pull em um repositório do projeto não conta mais como centenas de resultados novos, nem mostra suas imagens no quadro «Trabalhando». Os resultados antigos de repos/ e graphify-out/ saem da lista uma única vez; os arquivos no disco não são tocados.',
    fr: 'Changer de branche ou faire un pull dans un dépôt du projet ne compte plus comme des centaines de nouveaux résultats et n’affiche plus ses images dans l’encadré « En cours ». Les anciens résultats de repos/ et graphify-out/ sont retirés de la liste une seule fois ; les fichiers sur le disque ne sont pas touchés.',
    zh: '在项目的代码仓库里切换分支或拉取更新，不再被算作几百个新结果，也不会把其中的图片显示在“正在工作”框里。repos/ 和 graphify-out/ 里的旧结果会从列表中一次性移除；磁盘上的文件不会被改动。',
    hi: 'प्रोजेक्ट के रिपॉज़िटरी में ब्रांच बदलना या pull करना अब सैकड़ों नए नतीजों में नहीं गिना जाता, और उसकी तस्वीरें «काम चल रहा है» बॉक्स में नहीं दिखतीं। repos/ और graphify-out/ के पुराने नतीजे सूची से एक बार हटा दिए जाते हैं; डिस्क की फ़ाइलों को छुआ नहीं जाता।'
  }
} satisfies PatchNote
