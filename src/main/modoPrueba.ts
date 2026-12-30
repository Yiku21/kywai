import { plataforma } from './plataforma'

// Solo para las pruebas de pantalla (scripts/e2e/comun.mjs), que pasan KYWAI_PRUEBA_PADRE con el número del proceso
// de la prueba. Sin esa variable (la app de verdad) este archivo no hace nada.
//
// Si la prueba muere sin cerrar la app (GitHub cancela el trabajo, se pasa de tiempo, la matan), kywai se cierra
// solo en unos segundos. Antes la ventana se quedaba abierta en el Mac mini, huérfana, y parecía un kywai antiguo
// que decía «La carpeta del proyecto no es un repositorio de git».

/** true si el proceso sigue vivo. EPERM: existe pero es de otro usuario, así que sigue vivo. */
export function sigueVivo(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

const padre = Number(process.env.KYWAI_PRUEBA_PADRE)
if (Number.isInteger(padre) && padre > 0) {
  const vigilar = setInterval(() => {
    if (sigueVivo(padre)) return
    clearInterval(vigilar)
    plataforma().salir(0)
  }, 3000)
}
