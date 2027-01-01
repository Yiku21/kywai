# DESIGN.md — cómo se ve y se siente kywai

Este archivo es el sistema de diseño de kywai en texto, en el formato de la colección
[awesome-design-md](https://github.com/VoltAgent/awesome-design-md). **Todo agente que toque la interfaz lo lee antes de
cambiar un color, un tamaño o un componente**, y lo actualiza en el mismo commit si cambia una regla. `AGENTS.md` dice
cómo se construye el proyecto; este archivo dice cómo debe verse.

La fuente de verdad son las variables de [`src/renderer/src/styles/tokens.css`](src/renderer/src/styles/tokens.css)
(base, tema Índigo), [`themes.css`](src/renderer/src/styles/themes.css) (los demás temas) y los componentes comunes de
[`ui/common/ui.module.css`](src/renderer/src/ui/common/ui.module.css). Si este archivo y el CSS no coinciden, manda el
CSS y se corrige este archivo.

## 1. Tema visual y ambiente

- **Qué es**: un estudio de trabajo para un equipo de agentes de IA (chat, tareas, archivos, terminales). Sobrio,
  denso pero respirable, pensado para pasar horas delante. El mundo 3D de agentes es **secundario**: decora, no manda.
- **Personalidad**: tranquilo, preciso y cálido. Nada de neón gratuito ni efectos que distraigan del trabajo.
- **Un solo estilo** (7 dic 2026, el equipo eligió la maqueta «AF»; después grafito neutro y acento **cobre** —naranja metalizado— en vez
  del petróleo: «no me enamoran los acentos azules»), sin cajas ni cristal:
  un solo fondo de ondas de seda quietas para toda la ventana, en claro y en oscuro (`styles/theme-petroleo.css`). Letra Inter. Por defecto sigue el modo del
  sistema.
- **La marca**: las tres gotas del logo (azul `#207efe`, verde `#08ba7d`, naranja `#fe7c13`). Solo aparecen juntas en
  el logo y en las barras de progreso (`--k-marca`); no las uses como decoración suelta.
- **Solo claro y oscuro** (7 dic 2026): no hay más temas de colores, ni estilos listos, ni rueda de acento.
  - *Apariencia* (por dispositivo): Automática (la del sistema, `prefers-color-scheme`), Clara u Oscura.
  - *Espacio 3D* (lo guarda el servidor): la Oficina o la Ciudad digital. La Oficina es de día en claro y de noche en
    oscuro; la Ciudad es Perla (`marfil`) en claro e Índigo (`clasico`) en oscuro. Son los únicos `data-theme`.
  - Ya no hay *Interfaz* que elegir (se quitaron Sólido clásico, Vidrio líquido como opción y Remolino): siempre lleva
    `data-glass='liquid'` (por compatibilidad) pero `theme-petroleo.css` lo vuelve opaco, con los colores petróleo encima de los de cada `data-theme`. El espacio 3D solo
    cambia la escena. Un mod instalado puede traer su tema.
  - Ver `src/renderer/src/lib/theme.ts`. Android e iOS siguen el modo claro u oscuro del móvil.
  - Órbita (Android) copia estos colores en `OrbitaTheme.kt` y sus superficies en `Surfaces.kt` (`panel`, `card`, `ring`,
    `option`): paneles opacos, radios 16/12/10, Inter, Instrument Serif en los títulos grandes y anillo de metal en lo
    elegido. Si cambia un color aquí, cambia también allí.

## 2. Paleta de colores y papeles

**Regla de oro: nunca escribas un color a mano en un componente.** Usa siempre la variable. Así funciona con los ~25
temas (claro y oscuro, con la Oficina o la Ciudad) y los temas de mod.

| Variable | Papel | Claro · Oscuro |
|---|---|---|
| `--bg-app` | Fondo de la ventana | `#f3f4f5` · `#141517` |
| `--bg-panel` | Paneles grandes (barra lateral, chat) | `#f8f8f9` · `#1b1c1f` |
| `--bg-surface` | Tarjetas y bloques dentro de un panel | `#fbfbfc` · `#202226` |
| `--bg-elevated` | Lo que flota: botones, menús, campos elevados | `#ffffff` · `#272a2e` |
| `--bg-input` | Campos de texto | `#ffffff` · `#18191c` |
| `--bg-hover` / `--bg-active` | Al pasar el ratón / elegido | gris 5 % / cobre 12–16 % |
| `--border` / `--border-strong` | Líneas finas / líneas que separan de verdad | 9 % / 16 % |
| `--border-focus` | Anillo de foco | cobre al 70–85 % |
| `--text-1` | Texto principal y títulos | `#1a1c1f` · `#ededee` |
| `--text-2` | Texto secundario | `#464a50` · `#b9bcc1` |
| `--text-3` | Ayudas, horas, pies (mínimo 4,5:1) | `#5d6269` · `#90949b` |
| `--cyan` | **El acento** (cobre; el nombre es histórico): acción principal, lo elegido, enlaces | `#a4561f` · `#e39a62` |
| `--on-accent` | Tinta encima de un fondo de acento | `#ffffff` · `#241104` |
| `--accent-text` | Texto de los botones principales | `#7c3f14` · `#f6d9c2` |
| `--af-accent` | Lo elegido, botón principal y tus mensajes: cobre metalizado (degradado con una banda más oscura en medio), letra blanca | igual en los dos |

**Inicio «A · Centrado y sereno» (8 dic 2026, el equipo la eligió entre 3 maquetas):** columna única de 760 px centrada; saludo
según la hora en Instrument Serif grande; la caja de escribir como protagonista; debajo, «Rutinas»: tres casillas finas (icono, nombre y hora) y «Ver todas», que abre
una ventana con todas y filtros por categoría (24 dic 2026, el equipo; antes eran
ideas en píldoras); «Próximo» con los
3 siguientes eventos del calendario (tarjetas con la fecha); «Recientes | Resultados» en lista fina; los accesos en una
fila discreta al pie. Sin cinta en Inicio: un brillo radial suave del acento detrás del saludo. Sin columna derecha.

**Gama alta (8 dic 2026):** el acento solo en la acción principal (enviar, «Chat»), el foco, enlaces y lo que avanza.
Lo elegido (pestañas, tono, «Próximo», barra lateral) es una pieza neutra elevada (`--af-selected`, `--af-selected-shadow`,
`--bg-active` gris); los iconos de listas van en `--text-2`; tus mensajes en grafito (claro: blanco) con borde fino.
Inter con `cv11`, `ss01`; títulos a −0,022em. Los títulos grandes (saludo de Inicio, «Calendario», el mes) en **Instrument Serif** 400
(`--font-display`, `styles/fonts.css`); los títulos de sección en versalitas de 11,5 px, espaciado 0,1em, `--text-3`. La cabecera
no lleva el texto «Tu equipo de agentes», solo su punto de estado.

El acento se puede cambiar en Ajustes → Apariencia → «Color de acento» (`lib/acento.ts`, `data-acento` en `<html>`): cobre (de
fábrica), oro, oro rosa, plata, cromo, cromático (blanco perla con reflejos de arcoíris; texto oscuro encima, `--af-on-accent`), bronce, petróleo, azul, verde, violeta y grafito; todos metalizados (8 dic 2026):
`--af-accent` es un degradado de 4 paradas con una banda más oscura en medio, como un reflejo. Cada uno solo cambia las
variables de acento y el color de la cinta. El acento se ve en enviar, en tus mensajes (tinte suave, `--glass-bubble-user`), en
los interruptores y en lo elegido. `--accent` y `--k-blue` valen lo mismo que el acento (theme-petroleo.css): ningún
componente usa un azul fijo para «lo elegido / la acción»; el azul de la marca solo queda en degradados decorativos.
| `--live` | En marcha, conectado, éxito | `#2fd27a` |
| `--demo` / `--warn` | Demostración / aviso | ámbar |
| `--alert` | Error y acciones destructivas | `#ff5468` |
| `--update` | Hay una actualización (el ⚙ brilla) | amarillo |
| `--c-claude`, `--c-codex`, `--c-gemini`… | Color de cada agente | uno por agente |

- Cada color de estado tiene su versión suave (`--cyan-soft`, `--live-soft`, `--warn-soft`, `--alert-soft`) para
  fondos de insignias y avisos.
- Para mezclar usa `color-mix(in srgb, var(--cyan) 18%, var(--bg-elevated))`, no opacidades sobre colores fijos.
- Las líneas y lavados usan `rgba(var(--line-rgb), α)`: cada tema define `--line-rgb`.
- **Contraste**: texto ≥ 4,5:1 sobre su fondo en todos los temas (WCAG AA). Lo desactivado usa `--op-disabled` (0,7),
  nunca menos: tiene que leerse.

## 3. Tipografía

- **Letra**: `var(--font)` = Inter Variable (servida desde el proyecto) con reservas para chino y devanagari.
  Código y terminales: `var(--mono)` (Cascadia Code, Consolas). Sin serifas.
- **Base**: 14 px, interlineado 1,5, `-webkit-font-smoothing: antialiased`.
- **Escala** (la que ya usa la app; no inventes tamaños nuevos):

| Uso | Tamaño | Peso |
|---|---|---|
| Etiquetas mínimas, insignias | 10,5–11 px | 600 |
| Ayudas, metadatos, botones pequeños | 11,5–12,5 px | 500 |
| Botones, filas, texto de interfaz | 13 px | 500 |
| Cuerpo del chat | 13,5–14 px | 400 |
| Títulos de sección | 15–16 px | 600 |
| Títulos de ventana | 17–18 px | 600 |
| Títulos grandes (bienvenida, vacíos) | 22 px | 650 |

- Títulos con `text-wrap: balance`; párrafos con `text-wrap: pretty` (ya está global).
- Etiquetas de sección (`u.sectionLabel`): 11,5 px / 600, en mayúsculas con 0,04 em de espaciado, color `--text-3`.
- Números que cambian (contadores, costes): `font-variant-numeric: tabular-nums`.

## 4. Componentes

Usa los de `ui/common/ui.module.css` (importado como `u`) antes de crear uno nuevo.

- **Botón** `u.btn`: 32 px de alto, 0 12 px de relleno, `--radius-ctl` (10 px), fondo `--bg-elevated`, borde
  `--border-strong`, 13 px / 500. Al pulsar baja a `scale(0.96)` y vuelve con muelle.
  - `u.btnPrimary`: la acción principal (una por vista). Cian mezclado al 18 % con el fondo, borde cian al 40 %.
  - `u.btnGhost`: transparente, para acciones terciarias.
  - `u.btnDanger`: borrar o quitar; fondo `--alert-soft`.
  - `u.btnSm`: 28 px de alto, 12,5 px, `--radius-chip`.
- **Botón de icono** `u.iconBtn`: 36 × 36 (`u.iconBtnSm` 28 × 28), color `--text-2`, sin borde hasta que se pasa el
  ratón. Siempre con `aria-label` y `title`.
- **Iconos**: `lucide-react`, 14–16 px en filas y botones, 18–20 px en cabeceras. Trazo por defecto. Nada de emojis
  como iconos de interfaz (sí en el contenido del usuario).
- **Campos**: fondo `--bg-input`, borde `--border`, `--radius-ctl`, foco con `--border-focus`. El placeholder ya
  tiene su color global; no lo cambies.
- **Tarjetas**: fondo `--bg-panel` o `--bg-surface`, borde 1 px `--border`, `--radius-card` (12 px), relleno 12 px,
  separación 8–10 px. Elegida: borde con `--cyan` al 55 %.
- **Interruptor** `u.switch` / `u.switchOn`; **barras** `u.track` + `u.fill` (o `u.trackMarca` con el degradado de
  la marca); **vacíos** `u.empty` + `u.emptyIcon` + `u.emptyTitle` + `u.emptyText`; **teclas** `u.kbd`.
- **Cargas** (24 dic 2026): al abrir la app, «Seda» (las ondas con un reflejo de cobre); al actualizarla, la ventana
  que se dibuja (las dos en `src-tauri/cargando/index.html`). Un panel o una ventana entera que tarda enseña `SeDibuja`
  (`ui/common/SeDibuja.tsx`) con la forma de lo que va a salir, nunca un hueco vacío. En un botón o una línea, `LoaderCircle`.
- **Novedades** (31 dic 2026, el equipo eligió «Índice y vista»): índice de destacados a la izquierda y, a la derecha, el dibujo y la
  explicación. Cada destacado lleva su `dibujo` (`DibujoNota`) o el icono de su tema (`temaNota.ts`), en grafito y acento;
  nunca el mismo icono para todos.
- **Ventanas emergentes**: usa el molde `--dlg-*` de `tokens.css` (velo `--dlg-scrim`, ventana `--dlg-fill`,
  borde `--dlg-line`, sombra `--dlg-shadow`) para que se vean igual en todas partes. Llévalas a `<body>` con
  `toBody`, ciérralas con Escape (`useEscapeClose`) y, si son grandes, hazlas redimensionables (`useResizableWin`).

## 5. Diseño y espaciado

- **Rejilla de 4 px**: separaciones de 4, 6, 8, 10, 12, 16, 20 y 24 px. Dentro de una fila 6–8 px; entre tarjetas
  10 px; entre secciones 16 px; relleno de ventana 16–20 px.
- **Radios** (solo estos): `--radius-sm` 6, `--radius-chip` 8, `--radius-ctl` 10, `--radius-card` 12,
  `--radius-panel` 16, `--radius-pill` 999.
- **Inicio primero** (dic 2026): kywai se abre siempre en Inicio, la portada con lo de hoy (si la página se recarga con la app abierta, sigue donde estabas; la vista es de cada ventana). Arriba, las secciones Inicio, Espacio de trabajo, Calendario y Colab (`RemolinoNav`; «Espacio de trabajo» se llamaba «Chats» hasta el 24 dic 2026). En Espacio de trabajo la conversación ocupa todo (sin
  columna de resumen); el 3D/2D se abre con «Espacio digital» del borde derecho y se cierra con su botón de ocultar.
  No hay sección Equipo aparte. Calendario (maqueta AF): título con icono y botón «Chat»; tres tarjetas: «Próximo» a la
  izquierda, el mes en el centro (rejilla de líneas finas, eventos como píldora con punto, título y hora) y a la derecha
  «Detalle del día» con «Nota | Recordatorio» para apuntar; sin leyenda de colores. Las notas y recordatorios van en azul (la gota azul del logo).
  Los accesos de Inicio abren su ventana encima (Archivos, Rutinas, En vivo, Uso y coste…), sin cambiar de sección.
  Inicio en dos columnas (maqueta del equipo, 7 dic 2026): a la izquierda fecha, título grande, subtítulo, la caja de
  pedir (adjuntar y enviar redondo de acento), ideas con icono y «Más ideas», y conversaciones recientes en una
  tarjeta con filas separadas; a la derecha, tras una línea fina, el proyecto, «Accesos rápidos» en lista y
  «Resultados» plegados. Títulos de bloque en frase normal y negrita, no en mayúsculas. Bajo 980 px, una columna.
- **Panel del chat** (15 dic 2026, el equipo eligió la maqueta A2): el chat ya no lleva fila de pestañas. A su derecha va
  el panel «Panel» (`ui/left/WorkspacePanel.tsx`, 300 px, liso, título en Instrument Serif): «Entorno»
  (Archivos, Memoria) y «Lo que van haciendo» (Tareas, Resultados, Rutinas…). Una sección solo sale cuando los agentes
  tienen algo en ella, cuando la persona la fija con «Añadir al panel» o cuando está abierta (`shared/espacioTrabajo.ts`).
  Cada fila se despliega con lo último (hasta 3) y «Ver todo» abre la sección en el sitio del chat, con «‹ Chat» para
  volver. Se cierra con su ✕ y vuelve con la pestaña «Panel» del borde derecho del chat, en columna con la de
  «Espacio digital» (`EdgeTabs` en `ChatResizer.tsx`): cada una sale mientras lo suyo está cerrado. Con el chat estrecho va
  encima, por la derecha.
- **Chat a todo el ancho**: los mensajes y la caja de escribir usan todo el ancho del chat (sin franjas vacías); tu
  burbuja mide lo que mide tu mensaje. Un tema o mod puede limitarlo con `--chat-max`.
- **Estructura**: barra lateral + conversación en el centro + paneles a la derecha. El modo «En vivo» es una
  cuadrícula de tarjetas, una por agente, con su terminal.
- Listas de tarjetas con `grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr))`.
- Zona táctil mínima de 32 px (`--hit-min`): los botones pequeños la amplían con un `::after` invisible.

## 6. Profundidad y elevación

- Tres sombras y nada más: `--shadow-1` (apenas despegado), `--shadow-2` (flotante), `--shadow-pop` (ventanas y
  menús). Lo más alto proyecta más.
- En temas oscuros la profundidad sale sobre todo del **fondo** (`app` → `panel` → `surface` → `elevated`, cada uno un
  poco más claro), no de sombras fuertes.
- **Un solo fondo, sin cristal** («quiero que el fondo entero sea una sola imagen»): las ondas quietas cubren
  toda la ventana (cabecera y barra de abajo incluidas) y los paneles no tienen caja (ni relleno, ni borde, ni sombra);
  solo llevan fondo liso las tarjetas de contenido (mensajes, caja de escribir, listas). Con el 3D detrás, los paneles
  son opacos. No pongas
  `backdrop-filter` en un componente suelto: usa las variables `--glass-*` / `--dlg-*`.
  Todo panel de cristal lleva `data-refract="before"` y el relleno en su `::before` (como el chat): así todos tienen
  el mismo color y la misma densidad. Detrás de Inicio, Calendario y Colab van las mismas ondas que detrás del chat.
  El fondo (`ui/glass/GlassBackdrop.tsx`) es liso y tranquilo, como la maqueta AF: gris azulado casi blanco en claro
  (`#f3f5f8`) y grafito neutro en oscuro (`#18191c` → `#111214`; sin azul: «el oscuro no quiero que sea azul»; con tarjetas con degradado y contraste para que no se vea desteñido), con UNA sola cinta de seda luminosa arriba, entre la cabecera y el título (hebras finas que se retuercen
  y pasan de azul claro a turquesa). Nunca ondas grandes cruzando el contenido. La cinta solo sale en Inicio, Calendario y Colab; en Espacio de trabajo y el resto el fondo
  es liso (la seda no debe cruzar la barra lateral ni las pestañas). La caja de escribir del chat es una sola tarjeta, sin
  marco alrededor. En Espacio de trabajo la barra lateral es una tarjeta (`--af-card`; plegada, la misma tarjeta estrecha, sin el líquido que la unía al logo; se abre y se pliega sin animación de ancho). El logo son solo las tres gotas, sin esfera ni tesela y las pestañas una
  cápsula: la elegida en `--af-accent` con letra blanca, sin raya deslizante. Inicio y Calendario crecen solo un poco con la pantalla
  (`zoom` 1.1 desde 1900 px y 1.2 desde 2400; la cabecera no crece) e Inicio empieza arriba, sin hueco vacío (la cinta pasa a un 7 % del alto), con filas compactas
  («todo ocupa mucho espacio»). Arriba a la derecha, tras la cuota, el botón de cuenta: tu cara (la del chat) en un círculo de 32 px; abre
  tu tarjeta y el menú de ajustes. Menús y Ajustes siempre opacos (`--popover-rgb`), también sobre las ondas. Inicio: «¿Qué hacemos hoy?», la caja de escribir,
  «Acciones útiles», conversaciones recientes y, a la derecha, una sola tarjeta suave; arriba a la derecha, Claro/Oscuro.
  Las tarjetas usan `--af-card` (degradado con canto de luz y sombra honda), lo elegido y el botón principal `--af-accent`
  (cobre metalizado, texto blanco). Inicio limita el ancho y conserva márgenes amplios sin ampliar toda la interfaz; Líneas discretas separan la cabecera, la barra lateral
  y las pestañas del chat.

## 7. Movimiento

- Duraciones: `--dur-fast` 120 ms, `--dur` 200 ms, `--dur-slow` 380 ms; al pasar el ratón `--dur-hover-in` 70 ms.
- Curvas: `--ease` para casi todo; muelles `--spring`, `--spring-bouncy` (lo que «salta») y `--spring-soft` (paneles
  grandes) en `styles/motion.css`.
- Respeta `prefers-reduced-motion` y el modo tranquilo (`--m: 0`): multiplica los desplazamientos por `var(--m)`.
- Casi todo es automático en toda la app (`lib/detallesGlobales.ts`, arrancado en `start.tsx`): un icono de lucide que
  se cambia por otro dentro de un botón se cruza solo, y si es un ✓ el botón late; cualquier lista que se desplaza se
  estira al pasarse (salvo editores, terminales, `canvas` y `[data-no-rubber]`); las imágenes grandes se descubren la
  primera vez (`[data-no-reveal]` para evitarlo); las ventanas crecen desde el punto del clic que las abrió.
- Transiciones (`lib/transiciones.ts`, también automáticas): en cualquier `role="tablist"` (o `data-sweep`) la marca de
  la pestaña elegida se desliza a la nueva; las cuadrículas con `data-reflow` se reordenan deslizando al filtrar; las
  listas con `data-stagger` aparecen en cascada la primera vez; los contadores (`u.count`, `data-badge`) saltan al
  aparecer y laten al cambiar; las tarjetas que se pueden pulsar llevan una luz de acento que sigue al ratón por el
  borde (`data-no-spotlight` para quitarla); lo que se despliega bajo un botón con `aria-expanded` crece y empuja lo de
  debajo (`data-no-fold`); la cabecera de las ventanas se queda arriba y se compacta al bajar; y en el móvil las
  ventanas salen como hoja desde abajo con muelle.
- Movimiento premium (`lib/movimientoPremium.ts`, también automático): al cambiar de pestaña lo viejo se funde con lo
  nuevo (`role="tabpanel"` o `data-crossfade` junto a su fila; `data-no-crossfade` para quitarlo); al abrir algo de una
  lista que se sustituye por su detalle, su título viaja a la cabecera (`h1`–`h4`, `role="heading"` o
  `data-shared-title`; `data-no-shared`); en las barras de iconos (`role="toolbar"` o `data-magnify`, 4 botones
  cuadrados o más) el icono bajo el ratón crece hasta ×1,35 y sus vecinos menos (`data-no-magnify`); y en las listas de
  cifras con `data-focus-blur` (cuota, uso, coste, créditos) la fila bajo el ratón se queda nítida y las demás se apagan.
- Detalles finos (`lib/detalles.ts` y `styles/motion.css`): lo que sale bien late con el aro verde (`pulseOk`); un
  icono que cambia por otro va dentro de `IconSwap` (se cruzan con escala y desenfoque); lo que se abre en grande crece
  desde su sitio (`morph`/`morphBack`, transición de vista); las listas largas se estiran al llegar al borde
  (`attachRubberBand`, salvo en Mac e iPhone, que ya lo hacen); las imágenes del chat se descubren con máscara
  (`data-reveal` + `revealImage`).
- Estado de los agentes: siempre `HazDeTrabajo` (borde) y `DotMatrix` con el patrón de `PUNTOS[estado]`
  (`lib/estadoAgente.ts`); no inventar otro movimiento para lo mismo. Colores de la voz en escritorio, Órbita y Pocket:
  cian `#16c7ff` = te oye, cálido `#ffb060` = habla.
- El metal líquido va solo en Enviar. Todo efecto continuo nuevo usa `useMovimiento()` y `useVigilaEfecto()`
  (`lib/efectos.ts`): se para con movimiento reducido, en segundo plano y en equipos lentos.
- Para decidir si algo nuevo se anima y revisarlo: habilidad `animaciones-que-se-sienten-bien` (`src/main/animacionesSkill.ts`).
  Un panel que empuja al chat cambia el sitio de una vez y solo se anima su entrada; nada retrasa el primer clic.
- Lo que se usa a diario apenas se anima (menús en 90 ms, Buscar al instante). En los menús, lo que se usa poco va
  con `more: true` y se recoge en «Más opciones» (ley de Hick). Los clics responden al momento (interfaz optimista,
  menos de 400 ms) y se deshacen si el servidor falla.

## 8. Sí y no

**Sí**
- Variables para todo color, radio, sombra y duración.
- Una sola acción principal por vista.
- Texto corto, en español, empezando por lo importante; traducido en los 5 idiomas (`src/shared/i18n-*.ts`).
- Probar el cambio en claro y en oscuro (con la Oficina y con la Ciudad).
- Lo que se quita en escritorio se quita también en Android e iOS si existe allí.

**No**
- Colores, sombras o radios escritos a mano (`#fff`, `12px` de radio suelto, `box-shadow` propio).
- Degradados de colores de la marca como fondo de paneles.
- Texto gris por debajo de 4,5:1, ni `opacity` menor que `--op-disabled` en lo desactivado.
- Copiar la identidad de otra marca (logotipos, nombres, su paleta exacta) en temas o estilos.
- Animaciones largas o que se repiten sin parar en zonas de trabajo.

## 9. Adaptable

- Cortes que ya usa la app: 900, 760 (`max-width: 759.98px`, móvil), 640, 560 y 520 px.
- Por debajo de 760 px la barra lateral se pliega y las ventanas ocupan casi toda la pantalla.
- En móvil (Android, iOS y la web en el teléfono) los botones de icono no bajan de 36 px.

## 10. Temas y mods

- Los **temas de kywai** viven en `lib/theme.ts` + `styles/themes.css`: solo `clasico` y `marfil` (la Ciudad oscura
  y clara) y `oficina` y `sede` (la Oficina de día y de noche). Encima, `styles/theme-petroleo.css` pone los colores
  del estilo único según `data-apariencia`. No se añaden temas ni estilos nuevos sin el sí del equipo.
- Un **mod** puede traer `themes` con los colores de la lista `MOD_THEME_COLORS` (`src/shared/extensions.ts`). En un
  tema claro, da también `on-accent` y `accent-text`.

## 11. Guía rápida para agentes

Antes de entregar un cambio de interfaz, comprueba:

1. ¿Todos los colores, radios, sombras y duraciones salen de variables?
2. ¿Usaste `u.btn`, `u.iconBtn`, tarjetas y ventanas del molde en vez de crear otros?
3. ¿Se lee bien en claro y en oscuro, sobre el cristal y las ondas?
4. ¿Cada texto visible está en los 5 idiomas?
5. ¿Los tamaños de letra y separaciones son de la escala de arriba?

Frase para pedir algo «con el estilo de kywai»: *«Interfaz de paneles lisos sobre ondas de seda quietas, acento cobre metalizado,
en claro (casi blanco) u oscuro (grafito neutro, sin azul), sobria y densa, letra Inter 13–14 px, bordes finos,
radios de 10–12 px, un único acento cobre para la acción principal y verde para lo que está en marcha.»*
