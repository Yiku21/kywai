<div align="center">

<img src="docs/img/readme/cabecera-es.jpg" alt="kywai: cuando un agente se queda sin cuota, tu equipo sigue trabajando. El espacio de trabajo enseña el plan en el chat y a los agentes trabajando en el espacio digital." width="100%">

**Claude, Codex, Gemini, modelos locales y cualquier otro agente de IA, como un solo equipo en tu ordenador.**

[English](README.md) · **Español** · [Português](README.pt-BR.md) · [Français](README.fr.md) · [简体中文](README.zh-CN.md)

[Web](https://kywai.app/es/) · [Descargar](https://github.com/Yiku21/kywai/releases/tag/kywai-2) · [Novedades](https://kywai.app/es/actualizaciones/) · [Manual](docs/MANUAL.es.md)

</div>

kywai es una app de escritorio para Windows, macOS y Linux. Maneja los agentes de IA que ya pagas, con tus propias cuentas, y los pone a trabajar juntos: uno planifica, varios construyen y otro comprueba. Está hecha para desarrolladores y para quien quiera llevar todos sus proyectos en un solo lugar.

## Instalar

**Windows 10 u 11**, en PowerShell:

```powershell
irm https://kywai.app/install.ps1 | iex
```

**macOS o Linux**, en la Terminal:

```bash
curl -fsSL https://kywai.app/install.sh | bash
```

También puedes [descargar el instalador](https://github.com/Yiku21/kywai/releases/tag/kywai-2). La primera vez que la abres, kywai te ayuda a elegir tus agentes, instala los programas que falten y abre el inicio de sesión oficial de cada uno.

<details>
<summary>Qué necesitas, y el aviso de app sin firmar</summary>

- Al menos un agente: una suscripción (Claude, ChatGPT…), una clave de API o un modelo local gratis.
- Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`. Si falta, lo instala kywai.
- Opcional: git, para deshacer cambios; Ollama o LM Studio, para modelos locales; Tailscale, para usar kywai desde otros dispositivos.

Los instaladores aún no van firmados. En Windows, elige «Más información» → «Ejecutar de todas formas». En macOS, la primera vez, haz clic derecho en la app y elige Abrir.

</details>

## Los seis pilares de kywai

**1. El trabajo no se para porque se pare un agente.** Si uno se queda sin cuota, pierde la sesión o se atasca, otro toma su tarea, con los archivos y las notas que haya hasta ese momento.

**2. Todo en un solo lugar.** Los agentes de distintas empresas, tus claves, tus ajustes y tus proyectos están en kywai. Se acabó copiar el contexto de una app a otra.

**3. Cada trabajo, para quien mejor lo hace.** El coordinador mira los puntos fuertes de cada agente, la cuota que le queda y cómo ha rendido. Lo fácil va a un modelo más ligero, y ahí ahorras tokens.

**4. Varios agentes a la vez, sin pisarse.** Las partes que no dependen entre sí van en paralelo, y cada agente sabe qué archivos son suyos.

**5. Hace, en vez de preguntar.** Las rutinas, el turno de noche y el modo «No estoy» mantienen el trabajo en marcha sin ti. Lo que no se puede deshacer te espera.

**6. Nada se da por hecho.** Cuando una tarea cambia archivos, un agente de otra familia compara el resultado con lo que pediste y con las pruebas que de verdad se ejecutaron. Si encuentra fallos, se corrigen y se vuelven a comprobar.

<img src="docs/img/es/uso.jpg" alt="La ventana Uso y modelos, con la cuota que le queda a cada agente y cuándo se renueva" width="100%">

<sub>Lo que le queda a cada agente, en una ventana. Estas capturas son del modo demo.</sub>

## Cómo funciona

1. Escribes o dictas lo que quieres.
2. El coordinador contesta al momento lo sencillo. Para lo grande te propone un plan: qué se hará y qué agente hace cada parte.
3. Lo apruebas o lo cambias con una frase. Este paso se puede apagar.
4. Los agentes trabajan en la carpeta de tu proyecto. Puedes ver cada orden, cada archivo y cada cambio.
5. Otro agente revisa el trabajo y te llega el resultado, con un resumen corto.

Cada tarea que cambia archivos tiene su propio **Deshacer**. kywai guarda esas copias fuera del `.git` de tu proyecto.

## Qué puedes hacer

| | |
|---|---|
| **Tablero** | Deja tareas en cola y el equipo las coge una tras otra. Con el turno de noche, las que marques salen mientras duermes, hasta el tope de cuota que pongas. |
| **Revisar código** | Los pull requests de tu cuenta de GitHub, lo que le falta a cada uno para fusionarse y la revisión de un agente. El piloto automático arregla lo que falla, pero nunca fusiona. |
| **Investigación** | Dale un repositorio y te lo explica por páginas, con diagramas y enlaces a las líneas exactas. |
| **Hilos** | Cada trabajo grande va en su propio hilo, y tú puedes seguir hablando en el chat principal. |
| **Rutinas y calendario** | Trabajo que se repite por hora, por un aviso de GitHub o cuando cambian archivos, junto a tu calendario. |
| **90 apps con conexión directa** | Notion, Linear, Jira, Canva, Supabase y más. Empiezan en solo leer; tú decides cuáles pueden actuar. |
| **Secretos** | Claves que tus agentes pueden usar sin que las pegues en el chat. |
| **Memoria** | Decisiones, preferencias y pendientes que leen todos los agentes. |
| **Habilidades, MCP y plugins** | Añade una herramienta una vez y compártela con todo el equipo. |
| **Espacio digital** | Mira a tu equipo en 3D o en 2D, o ciérralo y quédate solo con el chat. |

Escribe `/` en el chat para ver todas las órdenes. Por ejemplo, `/arreglar` arregla un fallo y abre un pull request en borrador, `/seguridad` hace una auditoría y `/consejo` pregunta lo mismo a varios agentes.

<img src="docs/img/es/inicio.jpg" alt="La pantalla de inicio de kywai, con el cuadro para escribir, las rutinas y lo próximo del calendario" width="100%">

## Tus agentes

Hermes, Claude Code, Codex, Gemini y Muse vienen listos para conectar, junto con un modelo local de Ollama o LM Studio. El catálogo añade más de 30, como Cursor, GitHub Copilot, Qwen Code, Kimi Code, OpenCode, Goose, Cline y Aider. Con «Otro programa…» conectas cualquier agente de línea de comandos.

Cualquier agente puede coordinar; por defecto lo hace Hermes. También puedes escribirle directamente a uno con `@Claude`.

## Desde el móvil y otros dispositivos

- **Navegador:** abre tu kywai desde otro dispositivo de tu red Tailscale.
- **Órbita:** la app para [Android](https://github.com/Yiku21/kywai/releases/latest/download/kywai-orbita.apk) y iPhone (en beta, en TestFlight).
- **Telegram, WhatsApp, Slack y Teams:** escribe a tu equipo desde el chat que ya usas.

## Si quieres más

kywai funciona solo y gratis en tu ordenador. Estos extras son opcionales y van aparte.

- **[kywai Cloud](https://kywai.app/es/cloud/):** tu propio kywai en la nube, siempre encendido, para no dejar un ordenador en marcha. Es un servicio de pago.
- **kywai Colab:** pizarras en directo para planear con tus amigos y tus agentes. Va con kywai Cloud.
- **kywai pocket:** un aparato pequeño con pantalla y voz. Pulsas, hablas, y su asistente lleva tu agenda y tus recordatorios o le pasa el trabajo a tu equipo. Funciona con kywai Cloud.

## Privacidad

- Tus proyectos, tu memoria y tu historial se quedan en tu ordenador. Lo que un agente necesita para una tarea va al proveedor de ese agente, salvo que uses un modelo local.
- kywai nunca ve tus contraseñas: cada agente usa su inicio de sesión oficial. Las claves de API se guardan cifradas.
- El acceso remoto está apagado hasta que lo enciendes, y solo funciona por tu red Tailscale.
- El dictado se hace en tu ordenador, con Whisper.
- Tú eliges qué pueden hacer los agentes: todo, solo la carpeta del proyecto o preguntarte antes.

## Desarrollo

```bash
npm ci
npm run web          # solo la interfaz, en modo demo: http://localhost:5199
npm run build        # compila la interfaz y el motor
npm start            # arranca el motor; se usa desde el navegador
npm run instalador   # crea el instalador de tu sistema (necesita Rust)
npm run typecheck && npx vitest run
```

```
src/main/       motor: agentes, planes, tareas, revisión y cuotas (Node.js)
src/renderer/   interfaz (React y Three.js)
src/shared/     lo común: tipos, valores por defecto y traducciones
src-tauri/      la ventana de escritorio y los instaladores (Tauri, Rust)
```

La app está en español, inglés, portugués, francés, chino e hindi. Las cuatro últimas son traducciones automáticas, así que se agradecen correcciones.

## Apoya kywai

Si te ahorra tiempo, puedes [invitarme a un café en Ko-fi](https://ko-fi.com/yilsander).

## Licencia

La app local es de código abierto con la licencia [AGPL-3.0](LICENSE). kywai Cloud, kywai pocket y las apps del móvil van aparte y no son de código abierto. El nombre y el logotipo tienen [sus propias reglas](TRADEMARKS.md). ¿Quieres ayudar? Empieza por la [guía para colaborar](CONTRIBUTING.md).


<div align="center">
<br>
<a href="https://www.nvidia.com/en-us/startups/"><img src="docs/img/readme/nvidia-inception.svg" alt="NVIDIA Inception Program" height="40"></a>
<br>
<sub>kywai es miembro del programa NVIDIA Inception. © 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</div>
