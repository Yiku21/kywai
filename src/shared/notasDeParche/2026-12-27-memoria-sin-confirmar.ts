import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-memoria-sin-confirmar',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'La memoria del proyecto se mantiene sola',
    en: 'Project memory now maintains itself',
    pt: 'A memória do projeto se mantém sozinha',
    fr: 'La mémoire du projet s’entretient toute seule',
    zh: '项目记忆现在会自行维护',
    hi: 'प्रोजेक्ट की मेमोरी अब अपने-आप बनी रहती है'
  },
  texto: {
    es: 'Ya no tienes que confirmar cada nota. Lo que anotan los agentes vale desde ese momento, y ellos mismos corrigen o quitan lo que se queda viejo o resulta estar mal. Desaparecen el «Provisional» y el «por revisar», y los resúmenes de cada tarea ya no se acumulan. Lo que escribes o corriges tú queda fijado y ningún agente lo cambia. Puedes fijar, corregir, archivar o borrar cualquier nota cuando quieras. Las claves siguen sin guardarse. También en el móvil.',
    en: 'You no longer have to confirm each note. What the agents note is valid right away, and they correct or remove whatever goes stale or turns out to be wrong. «Provisional» and «to review» are gone, and per-task summaries no longer pile up. What you write or correct stays pinned and no agent changes it. You can pin, correct, archive or delete any note whenever you want. Keys are still never saved. On mobile too.',
    pt: 'Você não precisa mais confirmar cada nota. O que os agentes anotam vale na hora, e eles mesmos corrigem ou removem o que fica velho ou se mostra errado. Somem o «Provisório» e o «para revisar», e os resumos de cada tarefa não se acumulam mais. O que você escreve ou corrige fica fixado e nenhum agente o altera. Você pode fixar, corrigir, arquivar ou apagar qualquer nota quando quiser. As chaves continuam sem ser salvas. No celular também.',
    fr: 'Vous n’avez plus à confirmer chaque note. Ce que notent les agents vaut tout de suite, et ce sont eux qui corrigent ou retirent ce qui devient obsolète ou s’avère faux. Fini « Provisoire » et « à revoir », et les résumés de chaque tâche ne s’accumulent plus. Ce que vous écrivez ou corrigez reste épinglé et aucun agent ne le modifie. Vous pouvez épingler, corriger, archiver ou supprimer n’importe quelle note quand vous voulez. Les clés ne sont toujours jamais enregistrées. Sur mobile aussi.',
    zh: '你不再需要逐条确认笔记。代理记下的内容立即生效，过时或被证明有误的内容由代理自己更正或移除。“临时”和“待查看”不再出现，每个任务的摘要也不会再堆积。你写下或更正的内容会被固定，任何代理都不会更改。你随时可以固定、更正、归档或删除任何笔记。密钥依然不会被保存。手机上也一样。',
    hi: 'अब आपको हर नोट की पुष्टि नहीं करनी पड़ती। एजेंट जो नोट करते हैं वह तुरंत मान्य होता है, और जो पुराना हो जाए या गलत निकले उसे वे खुद सुधारते या हटाते हैं। «अस्थायी» और «समीक्षा के लिए» हट गए हैं, और हर टास्क के सारांश अब जमा नहीं होते। जो आप लिखते या सुधारते हैं वह पिन रहता है और कोई एजेंट उसे नहीं बदलता। आप जब चाहें कोई भी नोट पिन, सुधार, आर्काइव या हटा सकते हैं। कुंजियाँ अब भी कभी सहेजी नहीं जातीं। मोबाइल पर भी।'
  }
} satisfies PatchNote
