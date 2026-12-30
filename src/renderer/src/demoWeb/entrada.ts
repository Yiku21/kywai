// kywai.app/demo: el modo Demo de siempre, el de esta misma interfaz, dentro de la web (vite.demo-web.config.ts).
// No hay motor ni cuenta: todo pasa en el navegador de quien lo prueba. Aquí solo se prepara el almacén de la página
// antes de abrir la app, porque el idioma, el tema y el sonido se leen al cargar.
import { prepararDemoWeb } from './preparar'

prepararDemoWeb(window)
void import('../main')
