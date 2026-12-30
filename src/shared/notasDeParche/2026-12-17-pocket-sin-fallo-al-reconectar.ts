import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-pocket-sin-fallo-al-reconectar',
  fecha: '2026-12-17',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai pocket ya no se reinicia con «Donde fallo» si vuelves a hablarle mientras aún se estaba conectando, y si falla otra vez enseña la parte exacta del código.',
    en: 'kywai pocket no longer restarts with “Donde fallo” if you talk to it again while it was still connecting, and if it fails again it shows the exact part of the code.',
    pt: 'O kywai pocket não reinicia mais com “Donde fallo” se você falar de novo enquanto ainda estava conectando, e se falhar de novo mostra a parte exata do código.',
    fr: 'kywai pocket ne redémarre plus avec « Donde fallo » si vous lui reparlez pendant qu’il se connectait encore, et s’il échoue à nouveau il montre l’endroit exact du code.',
    zh: '如果在 kywai pocket 仍在连接时再次和它说话，它不会再显示“Donde fallo”并重启；如果再次出错，会显示代码中的确切位置。',
    hi: 'अगर kywai pocket अभी कनेक्ट हो रहा हो और आप फिर से बोलें, तो वह अब «Donde fallo» के साथ रीस्टार्ट नहीं होता, और फिर से गड़बड़ होने पर कोड का सटीक हिस्सा दिखाता है।'
  }
} satisfies PatchNote
