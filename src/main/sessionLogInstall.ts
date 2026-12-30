// Lo primero que carga el motor (index.ts): desde aquí cada línea de console.* lleva «[sesión <id>]» o «[sin sesión]».
import { installSessionLog } from './sessionLog'

installSessionLog()
