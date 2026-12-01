# Escaparate público de kywai: reglas para agentes

Este repositorio es PÚBLICO. Aquí solo van la web (web/), los instaladores de una línea, el README y los flujos de publicación.

- NUNCA subas aquí código de la app (src/, android/app, package.json…). El código vive en Yiku21/kywai-codigo, privado. La web lo comprueba y se para si lo encuentra.
- android/release, docs/MANUAL.md, docs/mods, LICENSE y scripts/instalar-kywai.* los copia solo el flujo «Publicar escritorio» desde el código cada 10 minutos: cámbialos en kywai-codigo, no aquí.
- Las versiones de escritorio (Releases) también las crea ese flujo. No publiques Releases a mano.
- Los cambios de la web se hacen aquí, en web/. `node web/build.mjs` la genera en web/dist. Para `node web/comprobar.mjs` pon en KYWAI_CODIGO la carpeta de un clon de kywai-codigo (compara la web con el catálogo de la app).
- Textos en español, commits en español pensando en quien usa la app. Nunca escribir el código de acceso ni la IP del servidor.
- Fechas del sitemap: cada página tiene su propia fecha en `web/fechas-paginas.json` (la renueva sola «Publicar web» con `node web/build.mjs --fechas` y sube el cambio a master). No la edites a mano ni cambies cosas de toda la web a la vez sin motivo: la auditoría SEO penaliza más de 20 páginas cambiadas por semana. Ver `web/fechas.mjs`.
- Imágenes: toda `<img>` necesita `alt` con texto (la auditoría cuenta `alt=""` como fallo); los logos y peluches se rellenan en `web/alts.mjs` y el build se para si queda alguna vacía.
- Las cabeceras de seguridad que pide la auditoría no se pueden enviar desde GitHub Pages: la receta está en `web/cabeceras-seguridad.md`.
