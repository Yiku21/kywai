# Manual de kywai

[English](MANUAL.md)

Este manual cuenta la app local, la parte abierta de kywai. En la propia app hay más ayuda en ⚙ → Ayuda.

- [Arrancarla desde el código](#arrancarla-desde-el-código)
- [Tu equipo](#tu-equipo)
- [Del mensaje al resultado](#del-mensaje-al-resultado)
- [Revisión y Deshacer](#revisión-y-deshacer)
- [Permisos](#permisos)
- [Proyectos, memoria y secretos](#proyectos-memoria-y-secretos)
- [Tablero, rutinas y cuando no estás](#tablero-rutinas-y-cuando-no-estás)
- [Revisar código e Investigación](#revisar-código-e-investigación)
- [Extensiones](#extensiones)
- [Usarla desde otros dispositivos](#usarla-desde-otros-dispositivos)
- [Dónde se guardan las cosas](#dónde-se-guardan-las-cosas)
- [Órdenes del chat](#órdenes-del-chat)

## Arrancarla desde el código

Hace falta Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`. La ventana de escritorio necesita además Rust y [lo que pide Tauri en tu sistema](https://v2.tauri.app/start/prerequisites/).

| Orden | Qué hace |
|---|---|
| `npm ci` | Instala las dependencias |
| `npm run web` | Abre solo la interfaz, en modo demo, en `http://localhost:5199` |
| `npm run build` | Compila la interfaz (`out/renderer`) y el motor (`out/nucleo`) |
| `npm start` | Arranca el motor sin ventana. Se usa desde el navegador |
| `npm run instalador` | Crea el instalador en `src-tauri/target/release/bundle/` |
| `npm run typecheck` | Comprueba los tipos |
| `npx vitest run` | Pasa las pruebas |

Tras `npm start`, el código de acceso queda en `acceso-servidor.txt`, en la carpeta de datos.

## Tu equipo

Hermes, Claude, Codex, Gemini y Muse vienen listos para conectar, junto con un modelo local. El equipo se cambia en ⚙ → Ajustes → «Configurar agentes…».

- **Añadir un agente** abre un catálogo con más de 30. Cada tarjeta dice qué cuenta o clave usa.
- **Otro programa…** conecta cualquier agente de línea de comandos. Le das la orden, sus argumentos y cómo recibe la tarea: por la entrada estándar, en un archivo o como argumento.
- **Los modelos locales** van con Ollama o LM Studio. En «Uso y modelos» → «Modelos locales», kywai te recomienda los que aguanta tu equipo.
- **El coordinador** planifica y reparte. Por defecto es Hermes. Si no está disponible, lo hace el siguiente de la lista.

Los agentes usan su propio programa oficial y la sesión que abriste en él. Si uno pide una clave de API, kywai la guarda cifrada y solo se la da a ese agente.

## Del mensaje al resultado

El coordinador lee cada mensaje y elige una de tres vías:

1. **Contesta al momento.** Saludos, explicaciones y preguntas sobre la conversación.
2. **Lo mira un agente.** Preguntas que necesitan un archivo, una captura o una web, sin cambiar nada.
3. **Lo hace el equipo.** Todo lo que crea o cambia algo lleva un plan, uno o varios agentes y una revisión.

El plan enseña cada tarea, quién la hará y por qué. Apruébalo o escribe lo que quieras cambiar. Para saltarte este paso, apaga «Pedir mi visto bueno a cada plan» en Ajustes.

Las tareas que no dependen entre sí van a la vez. El coordinador le dice a cada agente qué archivos son suyos, y una última tarea junta las partes y pasa las pruebas.

Si un agente se queda sin cuota, no tiene sesión o deja de responder, otro sigue con los archivos ya cambiados y las notas que haya.

Para hablar con un agente sin el coordinador, empieza por su nombre: `@Claude cambia el nombre de esta función`. En ese caso la tarea se queda en ese agente, aunque falle.

## Revisión y Deshacer

Cuando una tarea cambia archivos, un agente de otra familia la comprueba en modo solo lectura. Recibe tu petición, el criterio de aceptación, los archivos cambiados y la salida de las pruebas que se ejecutaron.

- Si cumple, la tarea está terminada.
- Si encuentra fallos, el autor los corrige, hasta dos veces, y cada corrección se vuelve a comprobar.
- Si sigue fallando, la toma otro agente fuerte.
- Si nadie lo resuelve, sale en «Te necesita» con lo que falta.

kywai guarda el estado de la carpeta antes y después de cada tarea, en su propio almacén de git y nunca en el `.git` de tu proyecto. Así puedes ver los cambios de cada tarea y deshacer solo esa. Deshacer necesita git instalado.

## Permisos

En ⚙ → Ajustes → Agentes eliges qué pueden hacer:

- **Acceso completo:** instalar programas y usar internet sin preguntar.
- **Solo la carpeta del proyecto.**
- **Preguntarme antes:** Claude pregunta antes de cada acción que cambia algo. Puedes permitirla una vez, en la sesión o siempre en ese proyecto. Los demás agentes trabajan solo en la carpeta del proyecto y te preguntan si necesitan más.

Claude Code tiene una comprobación más: algunas órdenes siempre preguntan, también con acceso completo. Por ejemplo, forzar un push, borrar carpetas enteras, usar `sudo` o publicar paquetes. **Los demás agentes no tienen esa comprobación con acceso completo**, así que elige otro modo si no quieres que actúen por su cuenta. Si arrancas kywai desde el código, compila antes esa comprobación con `npm run reglas` (necesita Rust). Los instaladores ya la llevan.

## Proyectos, memoria y secretos

Cada proyecto tiene su carpeta, sus chats, sus tareas, sus archivos y sus ajustes. Puedes añadirle repositorios de GitHub; el equipo deja los cambios en un pull request.

- **La memoria** guarda decisiones, preferencias y pendientes. La leen todos los agentes. Añade algo con `/recuerda`.
- **AGENTS.md:** con un solo archivo en tu proyecto, todos los agentes siguen las mismas reglas.
- **Los secretos** son claves que los agentes pueden usar en ese proyecto. La interfaz no vuelve a enseñar el valor. Guarda uno con `/secreto NOMBRE valor`; ese mensaje no llega al chat ni a los agentes.

Un agente que ejecuta órdenes recibe esos secretos como variables de entorno, así que pon solo los que necesite el proyecto.

## Tablero, rutinas y cuando no estás

- **Tablero:** escribe tareas en «Por hacer» y el equipo las coge una a una. Lo que te necesita pasa a «Te espera».
- **Turno de noche:** viene apagado. Marca tareas con la luna, elige las horas y pon un tope de cuota. Por la mañana tienes un resumen.
- **Rutinas:** una petición que sale sola a una hora, cada cierto tiempo, por webhook o cuando cambian los archivos de una carpeta.
- **No estoy:** el equipo no se para a preguntar. Elige lo más prudente y te dice qué ha supuesto. Es una instrucción para los agentes, no un bloqueo técnico.

## Revisar código e Investigación

**Revisar código** usa el programa `gh` de GitHub y tu sesión. Enseña tus pull requests y los que te esperan, con lo que le falta a cada uno. El piloto automático viene apagado. Al encenderlo, pone las ramas al día y manda los arreglos al equipo. Nunca aprueba ni fusiona.

**Investigación** lee un documento (PDF, escaneo, Word, Excel, PowerPoint…), una web, un repositorio o una carpeta y lo explica por páginas, con diagramas y de dónde sale cada cosa. Los documentos se pasan a texto en tu equipo con [MinerU](https://github.com/opendatalab/MinerU), que se instala solo la primera vez.

## Extensiones

En ⚙ → Ajustes → Extensiones puedes añadir:

- **Servidores MCP**, y elegir qué agentes usan cada uno.
- **Habilidades** de skills.sh, de un repositorio o de una carpeta.
- **Plugins:** kywai usa las habilidades, las órdenes y los MCP que traen.
- **Mods**, que cambian kywai: órdenes, paneles, temas, sonidos, estilos y hooks. Un hook no se ejecuta hasta que lo permites. Hay ejemplos en [docs/mods](mods/).

En **Conectores**, 90 apps se conectan iniciando sesión en el navegador. Empiezan en solo leer. Tú decides cuáles pueden actuar, y borrar está siempre bloqueado.

**Fuentes de internet**, en la misma pestaña, deja que tus agentes busquen y lean en 14 sitios con la orden `kywai-reach`, que usa [Agent Reach](https://github.com/Panniantong/Agent-Reach). La web, GitHub, YouTube, V2EX y Bilibili van sin cuenta. En Reddit, LinkedIn, X y otras entras tú, en una ventana de Chrome aparte. Solo lee.

## Usarla desde otros dispositivos

1. Instala Tailscale en los dos dispositivos.
2. En el ordenador donde corre kywai, abre ⚙ → Ajustes → «Acceso desde otros dispositivos…» y enciende el acceso.
3. Abre en el otro dispositivo el enlace que sale.

kywai solo escucha en tu propio ordenador y en tu dirección de Tailscale, y cada petición necesita el código o un dispositivo emparejado. Puedes quitar los dispositivos uno a uno.

En un equipo sin pantalla, usa `npm start` o `node out/nucleo/index.js --headless`. `KYWAI_BIND` añade otra dirección donde escuchar. No pongas `0.0.0.0` en un equipo conectado directamente a internet sin un proxy con HTTPS delante.

También puedes enlazar un chat de Telegram, WhatsApp, Slack o Teams en Ajustes → Conexión.

## Dónde se guardan las cosas

La carpeta de datos conserva el nombre antiguo de la app, `AI Cowork`:

- Windows: `%APPDATA%\AI Cowork`
- macOS: `~/Library/Application Support/AI Cowork`
- Linux: `~/.config/AI Cowork`

## Órdenes del chat

Escribe `/` para verlas todas. Las más útiles:

| Orden | Qué hace |
|---|---|
| `/plan` | Prepara el plan sin empezar |
| `/arreglar` | Reproduce un fallo con una prueba, lo arregla y abre un pull request en borrador |
| `/seguridad` | Audita la seguridad del proyecto; otro agente comprueba cada hallazgo |
| `/explorar` | Varios agentes intentan lo mismo y se queda el mejor intento |
| `/consejo` | Pregunta lo mismo a varios agentes y junta las respuestas |
| `/ordenar-app` | Propone los tres cambios que más ordenarían tu código |
| `/vigilar` | Vigila una web y te avisa cuando algo cambia |
| `/aprende` | Convierte un enlace, un documento o un vídeo en una habilidad |
| `/rutina` | Crea una rutina |
| `/recuerda` | Guarda algo en la memoria del proyecto |
| `/uso` | Enseña la cuota que le queda a cada agente |
| `/nuevo` | Empieza un chat nuevo |
