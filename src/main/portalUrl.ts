// Dirección del portal de kywai Cloud: siempre https. Solo para probar Colab en el propio PC (KYWAI_COLAB_DEV=1)
// se admite también http contra localhost o 127.0.0.1, nunca contra otra máquina.
export function portalUrlOk(url: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (/^https:\/\//.test(url)) return true
  return env.KYWAI_COLAB_DEV === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/|$)/.test(url)
}
