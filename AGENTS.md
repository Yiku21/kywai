# kywai: reglas para agentes

Este repositorio es PÚBLICO. Lleva la app local de kywai, de código abierto (AGPL-3.0), y la web kywai.app (`web/`).

## Código de la app

- Todo lo que no sea `web/`, `.github/`, `android/release`, `publicado/`, `docs/google-play` y este archivo lo copia el flujo «Publicar escritorio» desde el repositorio donde se desarrolla kywai. Un cambio hecho solo aquí se pierde en la siguiente copia: ábrelo como pull request y se aplica allí (ver `CONTRIBUTING.md`).
- NUNCA subas aquí nada de kywai Cloud, kywai pocket ni las apps del móvil: no son de código abierto. La web lo comprueba y se para si lo encuentra.
- Las versiones (Releases) las crea ese flujo. No las publiques a mano.
- Antes de proponer un cambio: `npm ci`, `npm run typecheck` y `npx vitest run`.

## Web

- Los cambios de la web se hacen aquí, en `web/`. `node web/build.mjs` la genera en `web/dist`. `node web/comprobar.mjs` compara la web con el catálogo de la app; `KYWAI_CODIGO` le dice en qué carpeta está el código.
- Fechas del sitemap: cada página tiene su propia fecha en `web/fechas-paginas.json` (la renueva sola «Publicar web»). No la edites a mano ni cambies cosas de toda la web a la vez sin motivo: la auditoría SEO penaliza más de 20 páginas cambiadas por semana. Ver `web/fechas.mjs`.
- Imágenes: toda `<img>` necesita `alt` con texto; los logos se rellenan en `web/alts.mjs` y el build se para si queda alguna vacía.
- Las cabeceras de seguridad que pide la auditoría no se pueden enviar desde GitHub Pages: la receta está en `web/cabeceras-seguridad.md`.
- Textos en español, commits en español pensando en quien usa la app. Nunca escribas claves, códigos de acceso ni direcciones de servidores.
