import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-instalador-no-borra-datos',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'El instalador de Windows ya no puede borrar tus datos al poner una versión nueva encima',
    en: 'The Windows installer can no longer delete your data when you install a new version over the old one',
    pt: 'O instalador do Windows não pode mais apagar seus dados ao instalar uma versão nova por cima',
    fr: 'Le programme d’installation Windows ne peut plus effacer vos données quand vous installez une nouvelle version par-dessus',
    zh: 'Windows 安装程序在覆盖安装新版本时不会再删除您的数据',
    hi: 'पुराने संस्करण पर नया संस्करण लगाते समय Windows इंस्टॉलर अब आपका डेटा नहीं मिटा सकता'
  }
} satisfies PatchNote
