import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-webs-como-api-rehecho',
  fecha: '2026-11-30',
  tipo: 'destacado',
  solo: 'nube',
  abrir: 'ajustes:connectors',
  titulo: {
    es: 'Webs como API, rehecho: pega la dirección de una búsqueda y pruébala',
    en: 'Webs as API, rebuilt: paste the address of a search and test it',
    pt: 'Webs como API, refeito: cole o endereço de uma busca e teste',
    fr: 'Webs as API, refait : collez l’adresse d’une recherche et testez',
    zh: '“网站即 API”重做：粘贴一次搜索的地址，然后测试',
    hi: 'वेब-एज़-API नए सिरे से: किसी खोज का पता पेस्ट करें और जाँचें'
  },
  texto: {
    es: 'Haces una búsqueda en la web, pegas la dirección y escribes otras dos búsquedas: kywai aprende solo qué cambia. Ves una tabla con lo que lee, eliges qué datos usar y, si falla, te dice por qué en claro. Un solo botón «Apagar Webs como API» lo apaga todo, también tus webs.',
    en: 'You search on the site, paste the address and type two more searches: kywai works out what changes by itself. You see a table of what it reads, choose which data to use and, if it fails, it tells you why in plain words. A single “Turn off Webs as API” button turns everything off, your sites included.',
    pt: 'Você faz uma busca no site, cola o endereço e digita mais duas buscas: o kywai descobre sozinho o que muda. Você vê uma tabela do que ele lê, escolhe quais dados usar e, se falhar, ele explica o motivo com clareza. Um único botão “Desligar Webs como API” desliga tudo, inclusive os seus sites.',
    fr: 'Vous faites une recherche sur le site, collez l’adresse et saisissez deux autres recherches : kywai comprend seul ce qui change. Vous voyez un tableau de ce qui est lu, choisissez les données à utiliser et, en cas d’échec, on vous explique pourquoi simplement. Un seul bouton « Désactiver Webs as API » désactive tout, y compris vos sites.',
    zh: '你在网站上搜索一下，粘贴地址，再输入另外两个搜索词：kywai 会自己弄清哪部分会变化。你会看到读取结果的表格，可以选择使用哪些数据；失败时会用大白话告诉你原因。一个“关闭网站即 API”按钮就能全部关闭，包括你自己添加的网站。',
    hi: 'आप साइट पर खोज करते हैं, पता पेस्ट करते हैं और दो और खोजें लिखते हैं: kywai खुद समझ लेता है कि क्या बदलता है। आपको पढ़े गए डेटा की तालिका दिखती है, आप चुनते हैं कि कौन-सा डेटा इस्तेमाल करना है, और विफल होने पर कारण सरल शब्दों में बताया जाता है। एक ही “वेब-एज़-API बंद करें” बटन सब कुछ बंद कर देता है, आपकी अपनी साइटें भी।'
  }
} satisfies PatchNote
