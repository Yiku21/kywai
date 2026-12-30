/**
 * ¿El mensaje habla de la pizarra de kywai Colab? («revisa la pizarra Kywai en colab», «ordena el tablero»).
 *
 * (2 dic 2026): le pidió a un agente revisar la pizarra Kywai en Colab y contestó «no encontré ninguna herramienta de
 * Colab en este equipo» y se fue a Miro. Causa: un MENSAJE DIRECTO a un agente va sin el servidor de kywai (arrancarlo
 * tarda), y las herramientas colab_* viven en ese servidor. Con este aviso, el mensaje directo que habla de la pizarra
 * lleva el servidor (y, con él, colab_*), como ya pasa con el PC (needsComputerControl).
 */
export function pideLaPizarra(text: string | undefined): boolean {
  return /\bpizarras?\b|\bcolab\b|\btablero\b|\blienzo\b|\bwhiteboard\b/i.test(text ?? '')
}
