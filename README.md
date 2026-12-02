<p align="center"><img src="web/assets/og.png" alt="kywai" width="720"></p>

<h1 align="center">kywai</h1>

<p align="center"><b>Un equipo de agentes de IA que trabaja por ti.</b><br>Tú lo ves todo, lo paras cuando quieras y deshaces lo que no te guste.</p>

<p align="center">
  <a href="https://github.com/Yiku21/kywai/releases/latest"><img alt="Descargar" src="https://img.shields.io/badge/descargar-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-1f5eff"></a>
  <a href="https://github.com/Yiku21/kywai/releases/latest"><img alt="Órbita para Android" src="https://img.shields.io/badge/Android-%C3%93rbita-1fca85"></a>
  <a href="https://kywai.app/es/descargas/"><img alt="Órbita para iPhone, beta en TestFlight" src="https://img.shields.io/badge/iPhone-beta%20TestFlight-207efe"></a>
  <a href="https://kywai.app/es/agentes/"><img alt="42 agentes" src="https://img.shields.io/badge/agentes-42-fe7c13"></a>
  <a href="https://kywai.app"><img alt="kywai.app" src="https://img.shields.io/badge/web-kywai.app-0a0e1a"></a>
</p>

kywai junta los agentes que ya usas (Claude Code, Codex, Gemini, modelos locales…) en un solo equipo. El coordinador, **kywai / Hermes**, reparte el trabajo según lo que hace mejor cada uno, y tú lo ves todo: el plan, las tareas, los archivos y a tus agentes trabajando.

Hecho para desarrolladores independientes y equipos pequeños. No para compras de grandes empresas.

## Primeros pasos

1. **Instala kywai.** Descarga el instalador (en macOS va firmado y notarizado por Apple) o usa la línea de instalación; los dos están al final de esta página.
2. **Enlaza tu cuenta kywai** (gratis). El Agente kywai viene puesto, sin claves ni suscripciones: es el modelo propio de kywai, rápido, para tareas cortas (resumir, ordenar, reescribir, cambios pequeños), sin terminal ni imágenes. Gasta 1 crédito kywai cada 20 respuestas, y la cuenta nueva trae 100 de bienvenida, unas 2.000 respuestas. Para lo difícil, añade Claude Code, Codex o Gemini cuando quieras y el coordinador se lo da a ellos.
3. **Escribe una tarea** en el chat, con tus palabras.
4. **Lee el plan** que te enseña el coordinador y pulsa «Aprobar y empezar», o escríbele qué cambiar.
5. **Mira trabajar a los agentes.** Al terminar, revisa los archivos cambiados y, si no te gusta, pulsa «Deshacer».

## Tú mandas

kywai trabaja por ti, pero lo ves todo y la última palabra es tuya.

| Quieres… | Qué hace kywai |
|---|---|
| Ver qué hace cada agente | Ves el plan, cada tarea con su agente, los archivos y el paso a paso en vivo, en 3D o en 2D |
| Aprobar antes de empezar | El coordinador te enseña el plan en el chat y no empieza nadie hasta que pulsas «Aprobar y empezar». Puedes quitarlo en Ajustes si prefieres que empiece solo |
| Que te pregunten antes de actuar | Modo «Preguntarme antes» (Ajustes → Permisos de los agentes): cada permiso sale en el chat, en «Te necesita» y en Órbita con tres botones (Denegar, Permitir una vez, Permitir siempre en esta sesión) |
| Parar a un agente que usa tu ordenador | Una ventanita siempre encima te dice quién es y qué paso da, con el botón «Parar» (Ctrl+Alt+Esc; en Mac, ⌃⌥⎋). Con «Preguntarme antes», borrar, pagar, comprar, publicar o enviar se confirman siempre, cada vez |
| Deshacer lo que no te guste | Antes de cada tarea que cambia archivos, kywai guarda una copia aparte (sin tocar tu git). «Deshacer» deja sus archivos como estaban; si otra tarea cambió esas mismas líneas, no deshace nada y te dice dónde choca |
| Que alguien lo revise | Otro agente revisa cada entrega y pide correcciones antes de dártela |
| Que un «listo» no sea solo palabra del agente | kywai comprueba cada entrega en el disco, sin fiarse de lo que diga el agente: si el archivo, la imagen, el vídeo o el audio no está, está vacío o cortado, se lo devuelve una vez y, si sigue mal, el resultado sale con el aviso «kywai comprobó la entrega…» |
| Que un agente que falla no te deje tirado | Si no puede terminar, otro agente fuerte toma el relevo; si nadie puede, la tarea acaba «BLOQUEADA» y te llega lo que se hizo para que decidas en «Te necesita» |
| Que recuerde lo importante | La pestaña «Memoria» guarda decisiones, hechos y preferencias del proyecto; el coordinador y los agentes la leen en cada encargo. Las claves y contraseñas no se guardan |
| Que una rutina vaya con cuidado | Las rutinas nuevas empiezan en «Primero observa»: cuentan lo que harían sin cambiar ni enviar nada, y tú decides cuándo pasar a actuar |

**Cómo funcionan los permisos.** Primero apruebas el plan: el coordinador te enseña qué va a hacer cada agente y nadie empieza hasta que pulsas «Aprobar y empezar». Después, por defecto, los agentes cumplen ese plan con acceso completo (ejecutan comandos, instalan lo que haga falta y usan internet) sin interrumpirte en cada paso, igual que si se lo encargaras a una persona. Se les indica que trabajen en la carpeta del proyecto y que no hagan nada irreversible que no hayas pedido. Si prefieres aprobar también cada paso, elige «Preguntarme antes»; «Solo el proyecto» los limita a la carpeta del proyecto.

**Lo que «Deshacer» no puede hacer.** Cubre los archivos de la carpeta del proyecto. No deshace un correo ya enviado, una compra ni nada que ocurra fuera de esa carpeta.

**Lo que la comprobación del «listo» no hace.** Mira que lo entregado exista, no esté vacío y sea lo que dice ser (una imagen que abre, un vídeo entero, un PDF completo). No ejecuta por sí misma las pruebas de tu proyecto ni garantiza que el contenido sea correcto: para eso está la revisión por otro agente.

Si tu sistema pide menos movimiento, la web y varias animaciones de la app lo respetan.

## Así es por dentro

<table>
  <tr>
    <td width="50%"><img src="web/assets/img/recorrido/es/chat.webp" alt="Chat y coordinador con los agentes en peluche"><br><b>Chat y coordinador.</b> Escribe una tarea y ves el plan en marcha.</td>
    <td width="50%"><img src="web/assets/img/recorrido/es/peluches.webp" alt="Ventana de acabado del peluche de Claude"><br><b>Peluches y acabados.</b> Cada agente es un peluche de fieltro con 18 acabados.</td>
  </tr>
  <tr>
    <td><img src="web/assets/img/recorrido/es/3d.webp" alt="Espacio 3D"><br><b>Espacio 3D.</b> Quién tiene cada tarea, a quién espera y qué entrega.</td>
    <td><img src="web/assets/img/recorrido/es/2d.webp" alt="Espacio 2D"><br><b>Espacio 2D.</b> El mismo equipo dibujado, ligero para cualquier ordenador.</td>
  </tr>
  <tr>
    <td><img src="web/assets/img/recorrido/es/tablero.webp" alt="Tablero"><br><b>Tablero.</b> De «Por hacer» a «Hecho», y aparte lo que espera tu sí.</td>
    <td><img src="web/assets/img/recorrido/es/miniaturas.webp" alt="Imagen, vídeo y PDF como miniaturas en el chat"><br><b>Miniaturas en el chat.</b> Imágenes, vídeos y PDF que se abren con un clic.</td>
  </tr>
  <tr>
    <td><img src="web/assets/img/recorrido/es/conectores.webp" alt="Pestaña Conectores en Ajustes"><br><b>Conectores.</b> Gmail, GitHub, Notion y 1.740 apps más, con un clic.</td>
    <td><img src="web/assets/img/recorrido/es/temas.webp" alt="Tema claro Perla"><br><b>Temas.</b> De claro a neón, en la app y en el mundo de tus agentes.</td>
  </tr>
</table>

## Qué puedes hacer

### Para trabajar con agentes

| Quieres… | Con kywai |
|---|---|
| Repartir un proyecto entre varios agentes | Escribe la tarea: el coordinador hace el plan y, si tiene piezas separables, cada una va al agente que mejor la hace y todas empiezan a la vez |
| Empezar sin claves ni suscripciones | El Agente kywai viene puesto, para tareas cortas: enlazas tu cuenta kywai (gratis) y se prueba solo. Después añades Claude, Codex, Gemini o Hermes cuando quieras, para lo difícil |
| Que un encargo grande no te bloquee el chat | «Hilos» (opcional, viene apagado): el coordinador abre una conversación aparte con su equipo y tu chat principal sigue libre |
| Que un agente vea un vídeo | Pega un enlace de YouTube, un reel o un archivo y pregunta: saca fotogramas, lee lo que se dice y contesta |
| Que tus agentes usen los programas de tu PC | «Tu ordenador»: lo ves en vivo y lo paras cuando quieras, también desde la web o el móvil |
| Revisar la seguridad de tu app | `/seguridad`: dos pasadas y 33 ataques reales antes de publicar |
| Conectar tus apps | Pestaña «Conectores»: 1.740 apps, y tú decides si solo leen o pueden actuar |
| Repetir un trabajo cada semana | Rutinas por horario, por evento o por carpeta, y un objetivo del equipo que sigue por turnos |
| Usar tu suscripción, tu clave o un modelo local | 42 agentes compatibles (Antigravity CLI, NVIDIA gratis, Codewhale…) y modelos locales instalados en un clic |
| Hablarle desde las apps que ya usas | Escríbele a kywai desde Telegram, WhatsApp o Slack: lo que escribes entra en el proyecto que elijas y la respuesta del equipo vuelve a tu chat |
| Convertir una página web en datos, sin código | «Webs como API» (en kywai Cloud): pegas una página pública con una búsqueda, escribes otras dos y tus agentes reciben los datos en una tabla; solo lectura, hasta 300 llamadas al día |
| Tenerlo encendido siempre | kywai Cloud (el plan de 10 $ al mes empieza con 7 días gratis), con Mi cuenta para agentes, consumo y créditos, y Órbita en Android (y en iPhone, en beta) |

### Y además, para crear y crecer

| Quieres… | Con kywai |
|---|---|
| Crecer en Instagram y TikTok | `/crecer`: tandas de reels que revisas en una rejilla y salen solas a su mejor hora |
| Crear vídeos, voces, imágenes y música | Pantallas propias de kywai Video, kywai Imagen y kywai Música, y las órdenes `/video`, `/imagen`, `/editar`, `/recortes` y la película de producto en el Escenario 3D |

## Lo último

- **Webs como API:** convierte una página pública en datos para tus agentes, sin código (kywai Cloud).
- **Habla con kywai desde Telegram, WhatsApp y Slack.**
- **Órbita para iPhone (beta en TestFlight)** junto a la de Android.
- **Reparto en piezas:** el coordinador reparte el trabajo entre varios agentes a la vez; lo que nombras tú no se mueve.
- **Hilos (opcional):** lo grande se hace en una conversación aparte, con su equipo.
- **macOS firmado y notarizado por Apple:** arrastra la app a Aplicaciones y ábrela.

Todo lo demás, día a día, en [Actualizaciones](#actualizaciones).

## Cuánto cuesta

La app de escritorio es gratis. kywai Cloud (tu espacio siempre encendido) cuesta 10 $ al mes, con 7 días de prueba, o 25 $ y 50 $ con más potencia; los planes están en [kywai.app/es/precios](https://kywai.app/es/precios/). Los planes llevan créditos kywai para imagen, música, voz y otros servicios de kywai (400, 2.000 y 5.000 al mes); un crédito vale un centavo de dólar, así que 400 créditos dan para unas 80 imágenes de calidad normal o unas 14 de calidad alta. Algunos precios de ejemplo: una imagen de calidad normal, 5 créditos; de calidad alta, 27; una canción de un par de minutos, 16; un clip de música de 30 segundos, 8; un minuto de «Hablar con kywai», 5. El Agente kywai gasta 1 crédito cada 20 respuestas. Tus propias suscripciones y claves de Claude, Codex o Gemini se pagan a sus proveedores y no gastan créditos.

## Próximamente

Aún no están disponibles:

- **kywai Colab:** pizarras compartidas con tus amigos, con acceso de edición o solo lectura para cada persona. Todos tus agentes pueden leerlas y editarlas, y una barra de asistente integrada trabaja directamente en la pizarra.
- **Equipo en vivo:** en un proyecto compartido ves en directo a los agentes de cada persona, con avisos de solape para que no se pisen. Cada persona paga sus propios agentes, y el dueño del proyecto decide si se muestra la actividad.

## Actualizaciones

Todo lo que ha cambiado en kywai desde el primer día, día a día, con filtro y buscador: **[kywai.app/es/actualizaciones](https://kywai.app/es/actualizaciones/)**. Las notas de cada versión están en las [versiones publicadas](https://github.com/Yiku21/kywai/releases).

## Instalar

Descarga el instalador en **[kywai.app](https://kywai.app/es/descargas/)** o en la [última versión](https://github.com/Yiku21/kywai/releases/latest), o usa una línea:

```bash
# macOS y Linux
curl -fsSL https://kywai.app/install.sh | bash
```

```powershell
# Windows (PowerShell)
irm https://kywai.app/install.ps1 | iex
```

En macOS la app va firmada y notarizada por Apple; en Windows, si SmartScreen avisa, pulsa «Más información» y «Ejecutar de todas formas».

Manual: [docs/MANUAL.md](docs/MANUAL.md) · Guías: [kywai.app/es/guias](https://kywai.app/es/guias/) · Cloud: [kywai.app/cloud](https://kywai.app/cloud/)

---

### English

**kywai: an AI agent team that works for you.** kywai brings the agents you already use into one coordinated team: the coordinator splits the work, and you watch the plan, the tasks, the files and your agents (now felt plushies with 18 finishes) at work in 3D or 2D. They can use the programs on your computer while you watch live, run a reel machine for Instagram and TikTok, check your app's security with 33 real attacks, make designs and small games from the chat and connect to 1,740 apps. Create videos, voices and images, run routines, talk to it from Slack, Teams or your Android phone, or keep it running 24/7 with kywai Cloud (7 days free on the $10 plan). Coming soon: **kywai Colab** (whiteboards shared with friends, edit or view-only per person, that all your agents can read and edit, with a built-in assistant bar) and **Team Live** (watch each person’s agents work in a shared project, with overlap warnings; everyone pays for their own agents). Also new: turn any public web page into data with no code (“Websites as an API”), chat with kywai from Telegram, WhatsApp and Slack, a liquid-glass interface with an animated wave background, and Órbita for iPhone in TestFlight beta next to Android. It now comes with the kywai Agent built in, so you can start without keys or subscriptions; you see everything and stay in charge (a plan you approve before anything starts, an optional “ask me first” permission mode, a live “Stop” button when agents use your computer, per-task undo and a second agent reviewing every result); the coordinator splits big requests into pieces for several agents at once, agents can watch videos, and the macOS app is signed and notarized by Apple. Website, guides and downloads at **[kywai.app](https://kywai.app)**.

<p><img src="web/assets/img/recorrido/en/chat.webp" alt="kywai chat and 3D space with the plushie agents" width="720"></p>

### Qué hay en este repositorio · What this repository holds

Es el escaparate público de kywai: la web [kywai.app](https://kywai.app), los instaladores de una línea, el manual y las versiones publicadas. El código de la app no está aquí.

This is kywai's public showcase: the [kywai.app](https://kywai.app) website, the one-line installers, the manual and the published releases. The app's source code is not here.

### Licencia · License

kywai es gratis para usar, pero no es de código abierto: [licencia de uso](LICENSE). Las versiones del 19 y 20 de noviembre de 2026 salieron con la FSL y las anteriores con MIT.

kywai is free to use but not open source: see the [license](LICENSE).
