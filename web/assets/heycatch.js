// Analítica de la web pública (HeyCatch). Se carga en todas las páginas, también en las legales y en la 404,
// como módulo y con importación estática, tal como pide https://heycatch.ai/agents.md.
// La clave del proyecto es pública (publicable). No se pasa apiHost: el de por defecto es el correcto.
// Para subir la versión: `npm view @heycatch/sdk version` y cambiar el número de la URL (nunca una versión con «-»).
import { analytics } from 'https://esm.sh/@heycatch/sdk@0.8.5'

analytics.init({
  projectKey: 'hck_pk_7uFfHzK4ADdoTU5zeGxrTgQXp0qUAtms',
  site: 'landing',
  // Cada página es una carga completa (no hay enrutador en el navegador): sin lotes, para no perder visitas al navegar.
  requestBatching: false,
  install: { framework: 'web', agent: 'claude-code' },
})
