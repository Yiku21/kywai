import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-pocket-puente-bluetooth',
  fecha: '2026-12-18',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai pocket: el puente por Bluetooth con el móvil vuelve a funcionar al reconectar. Antes el móvil decía «Conectado» pero la placa no se enteraba; ahora solo dice conectado cuando de verdad lo está.',
    en: 'kywai pocket: the Bluetooth bridge with your phone works again after reconnecting. Before, the phone said "Connected" but the board never noticed; now it only says connected when it really is.',
    pt: 'kywai pocket: a ponte por Bluetooth com o celular volta a funcionar ao reconectar. Antes o celular dizia «Conectado», mas a placa não percebia; agora só diz conectado quando realmente está.',
    fr: 'kywai pocket : le pont Bluetooth avec le téléphone fonctionne à nouveau après reconnexion. Avant, le téléphone affichait « Connecté » mais la carte ne le savait pas ; maintenant il ne le dit que lorsque c’est vrai.',
    zh: 'kywai pocket：重新连接后，与手机的蓝牙桥接恢复正常。以前手机显示“已连接”，但板子并不知道；现在只有真正连上时才显示已连接。',
    hi: 'kywai pocket: दोबारा जुड़ने पर फ़ोन के साथ ब्लूटूथ ब्रिज फिर से काम करता है। पहले फ़ोन «कनेक्टेड» कहता था पर बोर्ड को पता नहीं चलता था; अब यह तभी कनेक्टेड कहता है जब सच में जुड़ा हो।'
  }
} satisfies PatchNote
