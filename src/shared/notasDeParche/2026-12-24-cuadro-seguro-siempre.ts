import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-cuadro-seguro-siempre',
  fecha: '2026-12-24',
  tipo: 'arreglo',
  titulo: {
    es: 'Cuando hace falta una clave, el cuadro seguro para pegarla sale siempre, también si te contesta kywai; y al conectar AWS, el código que pegas ahí llega solo al inicio de sesión',
    en: 'When a key is needed, the secure box to paste it always appears, even when kywai itself replies; and when connecting AWS, the code you paste there goes straight to the sign-in',
    pt: 'Quando falta uma chave, o quadro seguro para colá-la aparece sempre, também quando é o kywai que responde; e ao conectar a AWS, o código que você cola ali chega sozinho ao login',
    fr: 'Quand il faut une clé, le cadre sécurisé pour la coller s’affiche toujours, même si c’est kywai qui répond ; et pour connecter AWS, le code collé là arrive tout seul à la connexion',
    zh: '需要密钥时，安全填写框现在总会出现，即使是 kywai 自己回复也一样；连接 AWS 时，你粘贴在那里的代码会自动用于登录',
    hi: 'जब कोई कुंजी चाहिए, तो उसे पेस्ट करने का सुरक्षित बॉक्स अब हमेशा दिखता है, तब भी जब kywai खुद जवाब दे; और AWS कनेक्ट करते समय, वहाँ पेस्ट किया कोड अपने आप साइन इन तक पहुँचता है',
  },
} satisfies PatchNote
