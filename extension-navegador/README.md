# kywai para el navegador

Extensión de Chrome y Edge (Manifest V3) para que tus agentes de kywai Cloud usen **tu navegador**, con tus cuentas ya
abiertas, solo en los sitios que tú permitas.

## Probarla

1. `chrome://extensions` (o `edge://extensions`) → activa «Modo de desarrollador» → «Cargar descomprimida» → esta carpeta.
2. Abre la extensión → «Vincular con mi cuenta» → confirma el código en cuenta.kywai.app.
3. Enciende «Dejar que los agentes usen este navegador» y permite los sitios que quieras («Permitir este sitio»).
4. En kywai, pide algo que necesite tu navegador: los agentes verán las herramientas `mi_navegador_…`.

## Reglas que no se saltan

- Apagada y sin ningún sitio permitido de serie. Sin permiso del sitio, la extensión no lee ni toca nada.
- Nunca lee ni escribe contraseñas, códigos de un solo uso ni tarjetas; no ejecuta código en la página ni ve cookies.
- Pagar, comprar, borrar, enviar o publicar se pregunta siempre en kywai.
- Ventanita en la página con «Parar»; si tocas la página, el control es tuyo.
- Su llave solo sirve para el puente del navegador (nada de chat, archivos ni modelos) y se quita en Mi cuenta → Seguridad.

## Archivos

| Archivo | Qué hace |
|---|---|
| `manifest.json` | Permisos: `storage`, `tabs`, `scripting`, `alarms`; hosts de kywai; el resto de sitios, opcionales y pedidos uno a uno |
| `background.js` | Vincula, pregunta al espacio cada pocos segundos y hace el trabajo en las pestañas permitidas |
| `content.js` | Lo que se hace dentro de la página (leer, clic, escribir, teclas) y la ventanita; se inyecta a petición |
| `lib/rules.js` | Reglas puras: sitios permitidos, campos privados, palabras sensibles (las prueba `src/shared/remoteBrowser.test.ts`) |
| `lib/i18n.js` | Textos en es, en, pt, fr, zh y hi |
| `popup.*` | La ventana de la extensión |
| `conectada.*` | «Cuenta conectada»: lo que se ve al volver de iniciar sesión para el OmniRoute de tu espacio (la extensión recoge la vuelta a `localhost:1455…` solo cuando el espacio lo pide) |
| `icons/` | El robot verde de kywai |

## Publicar (cuando el equipo lo apruebe)

Chrome Web Store: 5 USD una sola vez (necesita el sí del equipo). Edge Add-ons: gratis. Se sube el contenido de esta carpeta en
un `.zip` sin `README.md` ni `icons/robot.svg`. La ficha necesita una política de privacidad (la extensión no manda a nadie
más que al espacio de la persona, y solo lo que un agente pida de un sitio permitido).
