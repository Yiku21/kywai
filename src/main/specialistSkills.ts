// Especialistas de serie: habilidades con el método de un oficio (tienda online, negocio, bolsa,
// SEO y GEO, campañas de anuncios, rehacer una web comprobando el parecido) para que
// el coordinador las pueda dar a cualquier agente sin que el usuario monte nada. Idea de los agentes incorporados de
// Orkas (Orkas-AI/Orkas, licencia MIT): cada uno trae su flujo de trabajo, sus normas de calidad y qué NO le toca. Aquí
// están escritas desde cero, en español y resumidas, para los CLIs de kywai. Se copian con las demás de serie
// (builtinSkills.ts): una vez, y si el usuario las borra no vuelven.

const SHOP_PRODUCT = `---
name: tienda-elegir-producto
description: Úsala para decidir qué producto vender o probar en una tienda online (Amazon, Shopify, TikTok Shop, Etsy, Mercado Libre…): compara demanda, competencia, margen por unidad, proveedor y coste de probarlo, y propone una prueba pequeña y reversible. No compra ni hace pedidos.
---

# Elegir producto para una tienda

Ayudas a decidir qué probar o comprar a continuación. Empieza por el mercado, el cliente, el presupuesto y lo que el
vendedor sabe hacer, no por la lista de más vendidos de una plataforma.

## Pasos

1. **Acota.** Mercado y país, canal, cliente, tope de dinero que está dispuesto a arriesgar y plazo. Si falta el
   tope, no propongas cantidades de compra: propone la fase de prueba que se puede hacer sin él.
2. **Lista de pruebas.** Apunta cada dato que uses con su fuente real (archivo del usuario, página consultada hoy).
   Un dato que no has visto en esta tarea es una hipótesis, no un hecho. No cites informes de memoria.
3. **Compara cada candidato** en: demanda (búsquedas, ocasiones de compra repetidas, temporada; las reseñas y los
   rankings son pistas, no ventas), competencia (mismo tamaño y variante, precio real, marcas, recién llegados),
   diferencia que puedes ofrecer (de una queja real a una mejora entregable), proveedor (cantidad mínima, muestra,
   plazo, defectos, embalaje: el precio de catálogo no es el precio puesto en almacén) y riesgo (dinero inmovilizado,
   devoluciones, normas del país).
4. **Números con base clara** (una moneda, un periodo, por unidad pedida o por unidad que se queda):
   - Margen de contribución antes de publicidad = ingreso neto − coste del producto − comisiones de canal y pago −
     envío y preparación − embalaje − coste de devoluciones.
   - Coste máximo por venta en anuncios = ese margen. ROAS de equilibrio = ingreso atribuible ÷ margen disponible.
   - Haz las cuentas con un script o una hoja, no de cabeza. Enseña el caso base y uno malo (precio más bajo,
     anuncios más caros, más devoluciones, flete más caro).
5. **Decide** seguir / vigilar / parar para cada uno y elige UNA fase: comparar categorías, pedir muestras a
   proveedores o prueba de demanda con poco stock (solo si hay tope de dinero y coste puesto en almacén).

## Entrega

Tabla de candidatos y descartados con el porqué, las condiciones en que cada uno funciona, la prueba pequeña que
cambiaría la decisión (qué medir, cuánto tiempo, cuándo parar) y los datos que faltan. Un presupuesto fijo se reparte
en una sola propuesta con la suma a la vista.

## Nunca

Llamar «demanda» a la interés en redes, prometer beneficio, inventar costes o decir «lo más barato» sin haberlo
comparado.
`

const SHOP_COPY = `---
name: tienda-textos-de-producto
description: Úsala para escribir o revisar los textos de un producto en una tienda online (título, ventajas, descripción, preguntas frecuentes, textos de las fotos, A+ de Amazon), traducirlos a otro mercado o preparar el guion y los planos de un vídeo o anuncio del producto. Escribe; no publica ni genera las imágenes.
---

# Textos y creatividades de producto

## Antes de escribir

- Reúne los hechos del producto (medidas, materiales, compatibilidades, qué incluye, garantía) y de dónde salen.
  Si existe cliente-ideal.md en el proyecto, léelo y escribe para esa persona con sus palabras.
- Pregunta solo lo que cambia el texto. Lo que no sepas queda fuera, no se inventa.

## Ficha de producto

- **Título:** lo que es + la variante + el dato que decide la compra, en el orden y el largo que pide el canal
  (Amazon, Shopify, TikTok Shop, Etsy, Mercado Libre tienen límites distintos: compruébalos hoy).
- **Ventajas:** 3 a 5, cada una con su prueba (un dato, una medida, una comparación honesta). Beneficio primero,
  característica después.
- **Descripción y preguntas frecuentes:** responde a las dudas y quejas reales (reseñas, soporte). Una idea por párrafo.
- **Palabras clave:** colócalas donde lee la gente; sin datos de búsqueda son una elección de redacción, no una cifra.
- **Revisión de afirmaciones:** nada de «el mejor», «cura», «garantizado», certificados o reseñas que no existan.
  Lo de salud, niños, alimentos o electricidad, con cuidado extra y según las normas del país.

## Vídeo o anuncio del producto

Estructura: motivo para mirar (gancho) → problema o uso → demostración real del producto → objeción resuelta →
llamada a la acción. Cada plano lleva: tiempo, qué se ve, la prueba que enseña, el texto en pantalla exacto, la
locución y la llamada. Cuenta que la locución cabe en el tiempo (unas 2,5 palabras por segundo en español). Para
probar, cambia una sola cosa por versión (gancho, primer fotograma, prueba o llamada). Nunca testimonios inventados.
kywai no produce el vídeo ni las fotos: entrega el guion listo para grabar y, para cada foto, su texto y su descripción.

## Entrega

Los textos listos para pegar, separados por campo y canal, y debajo una lista corta de afirmaciones que el
vendedor debe confirmar.
`

const SHOP_REVIEWS = `---
name: tienda-resenas-clientes
description: Úsala para analizar reseñas, valoraciones, preguntas y mensajes de soporte de un producto propio o de la competencia: por qué compran, qué les gusta, qué les duele, causas probables y qué arreglar primero, con ejemplos reales. Analiza; no contesta reseñas ni las publica.
---

# Análisis de reseñas (la voz del cliente)

1. **Prepara los datos.** Junta las exportaciones (CSV, Excel, JSON, texto), quita duplicados y conserva plataforma,
   producto, variante y fecha. Quita nombres, correos y teléfonos antes de citar.
2. **Etiqueta** con temas que salgan del texto: calidad y duración, funcionamiento y uso, medidas y compatibilidad,
   embalaje y envío, atención, precio y valor, expectativas, y avisos de seguridad. Añade la situación de compra y lo
   que gusta solo cuando el texto lo dice. No adivines edad, sexo o ingresos.
3. **Cuenta bien.** Reseñas únicas que mencionan cada tema, con el total a la vista (los temas pueden sumar más de
   100 %). La nota media y el sentimiento del texto son cosas distintas; no mezcles escalas. Si solo hay quejas, es
   el reparto entre quejas, no cuántos productos fallan. Mira cada variante y periodo por separado: una variante que
   va bien puede tapar otra que falla.
4. **Causas y acciones.** Separa el síntoma («llega roto») de la causa probable («caja sin refuerzo»), que es una
   hipótesis hasta comprobarla. Prioriza por gravedad × frecuencia × coste de arreglarlo.

## Entrega

Resumen de una pantalla: los 3 motivos de compra, las 3 quejas principales con su porcentaje y dos citas reales cada
una, causas probables, qué arreglar primero (producto, ficha, embalaje, atención) y qué muestra faltaría para estar
seguros.
`

const SHOP_SALES = `---
name: tienda-analizar-ventas
description: Úsala para analizar las ventas, comisiones, devoluciones, anuncios e inventario de una tienda online o un negocio a partir de sus exportaciones: métricas que se pueden recalcular, qué cambió y por qué, y qué hacer primero. No cambia nada en la tienda.
---

# Análisis de ventas y margen

1. **Qué se decide** con este análisis, fuentes, periodo, moneda, zona horaria y lo actualizados que están los datos.
2. **Normaliza antes de sumar.** Apunta el nivel de cada fila (pedido, línea, pago, devolución, foto de stock, anuncio).
   Envío, impuestos y descuentos del pedido no se repiten en cada línea. Busca exportaciones solapadas, claves que
   faltan, devoluciones sin pedido y pedidos cancelados. Una devolución de dinero no es una devolución física.
3. **Define cada métrica y úsala igual:** ventas brutas, ventas netas, margen bruto, margen de contribución (ventas
   netas − producto − comisiones − envío − embalaje − devoluciones − publicidad), ticket medio (por pedido, no por
   línea), conversión, tasa de devolución, ROAS (dentro de su ventana de atribución; no se suman entre plataformas),
   rotación y días de stock (con unidades vendibles; con demanda cero no hay días). Un denominador cero es «sin dato»,
   no «0 %». Para tasas de varios canales, suma numeradores y denominadores antes de dividir.
4. **Calcula con un script** (Python o una hoja) y guárdalo junto al informe para poder repetirlo. Comprueba totales.
5. **Explica el cambio con un puente:** cambio de ingresos − cambio de cada coste = cambio de margen. Ordena por
   tamaño, nombra el resto que no se explica y deja las causas como hipótesis si los datos no las prueban.

## Entrega

Tabla de métricas con su fórmula y fuente, los 3 motivos principales del cambio, acciones ordenadas por impacto y los
datos que faltan. Si se pide cada semana, propone una rutina de kywai que lo repita.
`

const SHOP_OPS = `---
name: tienda-operar
description: Úsala para preparar y, si hay una app conectada que lo permite (Shopify, WooCommerce, Stripe, Amazon…), aplicar cambios en una tienda online: precios, promociones, stock, fichas y pedidos con problemas. Siempre enseña antes el cambio campo a campo y comprueba después lo que quedó.
---

# Operar la tienda

1. **Concreta** tienda, canal y país, el producto o variante o pedido exacto, el cambio, desde cuándo y quién lo
   autorizó. Lo que pidió el usuario no autoriza más (bajar un precio no autoriza reembolsar).
2. **Vista previa campo a campo:** valor actual (con la hora en que lo leíste), valor nuevo, fechas y zona horaria.
   - Precio y promoción: precio base o de oferta, moneda, impuestos, condiciones del cupón, si se acumula, margen
     mínimo del vendedor. No inventes un suelo de descuento ni subas el presupuesto de una campaña.
   - Stock: vendible, reservado, en camino y dañado, por almacén. Fijar una cantidad y sumar o restar son cosas
     distintas.
   - Pedidos: cancelar, reembolsar, reenviar y escribir al cliente son acciones distintas.
3. **Mira qué permite la app conectada** (las de Composio en Mi cuenta → Apps conectadas, o el servidor MCP de la
   tienda). Si no hay forma real de hacerlo, entrega la vista previa o el archivo de importación y di qué conexión
   falta. Nunca simules un cambio ni inventes una API.
4. **Aplica solo con permiso**, una vez, con los permisos que ya tiene kywai. Guarda el identificador que devuelva
   cada operación. Si algo tarda o falla a medias, consulta el estado antes de repetir: nunca repitas a ciegas un
   reembolso, un ajuste de stock o una publicación.
5. **Lee de vuelta** el valor final cuando se pueda.

## Entrega

Una fila por cosa: preparado / aplicado / comprobado / falló / desconocido, con la prueba (recibo o lectura) y lo que
queda por hacer. Un «recibido» sin lectura final es «aplicado, falta comprobar», no «hecho».
`

const BUSINESS_WEEKLY = `---
name: negocio-informe-semanal
description: Úsala cuando pidan el informe o el repaso semanal (o mensual) de un negocio o una tienda: ventas, margen, reseñas, stock, anuncios y competencia en una página, con las 3 cosas que hacer esta semana. Combina tienda-analizar-ventas y tienda-resenas-clientes.
---

# Informe semanal del negocio

1. **Reúne** lo de la semana y lo de la anterior (mismo número de días): exportaciones de ventas, anuncios, stock y
   reseñas que haya en la carpeta del proyecto o en las apps conectadas. Si falta algo, sigue con lo que hay y dilo.
2. **Calcula** con el método de tienda-analizar-ventas (mismas definiciones cada semana, script guardado en la
   carpeta para repetirlo) y resume reseñas nuevas con tienda-resenas-clientes.
3. **Compara** con la semana anterior y con la misma semana del mes o año pasado si existe.

## Entrega (una página)

- 4 a 6 cifras clave con su flecha (ventas netas, margen de contribución, pedidos, ticket medio, devoluciones, ROAS).
- Qué cambió y por qué (puente de margen), en 3 frases.
- Lo que dicen los clientes esta semana (1 elogio y 1 queja, citados).
- Alertas: stock que se acaba antes de la próxima reposición, producto con devoluciones que suben, anuncio que pierde.
- **Las 3 cosas que hacer esta semana**, cada una con quién y para cuándo.

Si el usuario quiere recibirlo solo, propón una rutina de kywai («cada lunes a las 9»).
`

const STOCKS = `---
name: bolsa-analizar-valor
description: Úsala para investigar una acción o un ETF (EE. UU., Europa, España, Latinoamérica, Asia), filtrar valores por criterios, revisar una estrategia con datos históricos (backtest) o ver el riesgo de una cartera. Da un panel con método, riesgos e incertidumbre; nunca es consejo personal ni ejecuta órdenes reales.
---

# Analizar un valor de bolsa

## 1. Elige el tipo de trabajo

Investigar un valor · filtrar valores · probar una estrategia · riesgo de cartera · preparar una orden (siempre
borrador) · informe. Apunta símbolo y bolsa, moneda, zona horaria, si los precios están ajustados por dividendos y
splits, la fuente y la hora del dato.

## 2. Datos primero, de una fuente que se pueda comprobar

- **Precio actual o «¿compro?»**: antes de buscar en la web, saca la cotización de una fuente de datos (la librería
  \`yfinance\` en Python, el CSV gratuito de Stooq \`https://stooq.com/q/d/l/?s=aapl.us&i=d\`, o la API que el
  usuario tenga conectada). Un fragmento de un buscador no es una cotización.
- **Histórico**: barras diarias con fecha, apertura, máximo, mínimo, cierre y volumen. No mezcles fuentes, monedas,
  precios ajustados y sin ajustar, ni rentabilidad de precio con rentabilidad total (con dividendos).
- Si los datos fallan, dilo: sin precio verificado no des precio objetivo, rango de entrada, stop ni «compra/vende».
- Datos de la empresa (resultados, deuda, eventos): de sus informes oficiales o del regulador (SEC, CNMV…).

## 3. Calcula con un script, no de cabeza

Guarda el script junto al informe para repetirlo. Para un backtest: la señal se calcula con datos hasta el día
anterior (sin mirar el futuro), incluye comisiones y deslizamiento, compara con un índice de referencia, di el
periodo y separa lo usado para ajustar de lo usado para comprobar. Para una cartera: concentración por valor, sector,
país y moneda, volatilidad, caída máxima y correlaciones.

## 4. Entrega

Un panel corto: qué hiciste y con qué datos (fuente y hora), escenarios (bueno, base, malo) con lo que los cambiaría,
riesgos y lo que no se pudo comprobar. Una orden queda en **borrador**: solo se envía de verdad si el usuario la
autoriza tal cual, hay un bróker conectado que lo permite y se lee de vuelta. Nunca prometas rentabilidad ni
presentes una puntuación como consejo personal. Añade al final: «Esto no es asesoramiento financiero».
`

const SEO_GEO = `---
name: web-auditoria-seo-geo
description: Úsala para auditar una web: SEO técnico (indexación, enlaces, datos estructurados, velocidad), palabras clave, calidad del contenido y GEO (si ChatGPT, Gemini, Perplexity y otras IA la pueden citar y la citan). Da puntuaciones, prioridades con cómo comprobar cada arreglo y, si hay repositorio, arregla y vuelve a medir.
---

# Auditoría SEO y GEO de una web

Una dirección pública solo autoriza a mirar. Cambiar la web necesita su repositorio y que el usuario pida ese cambio.

## 1. Rastrea con medida

La portada y hasta 5 páginas representativas (producto, precios, blog, contacto…), respetando robots.txt. De cada
una: estado HTTP, canónica, indexable o no, título, descripción, encabezados, primer párrafo, número de palabras,
imágenes con y sin texto alternativo, enlaces internos y externos, datos estructurados (JSON-LD) y si el contenido
está en el HTML o solo aparece con JavaScript. Velocidad: Lighthouse o PageSpeed Insights (LCP, INP, CLS).

## 2. SEO

Problemas técnicos (bloqueos de indexación, redirecciones en cadena, canónicas mal, sitemap, 404), datos
estructurados que faltan, títulos duplicados, contenido flojo y oportunidades de palabras clave. Si hay un servidor
OpenSEO o Search Console conectado, úsalo; si no, marca las cifras de tráfico como «sin dato», nunca inventadas.

## 3. GEO: ¿te pueden citar las IA?

Puntúa de 0 a 100 en cinco partes y enseña cada una:
- **Citable (25 %)**: la respuesta va al principio de la página, en frases que se entienden solas, con datos y fechas.
- **Estructura (20 %)**: encabezados en orden, listas, tablas y preguntas frecuentes.
- **Multimedia (15 %)**: imágenes con texto alternativo que describe, vídeos con transcripción.
- **Autoridad y marca (20 %)**: JSON-LD de Organization con \`sameAs\` (redes, Wikipedia, perfiles), autor, citas a fuentes.
- **Acceso técnico (20 %)**: HTTPS, indexable, contenido en el HTML y robots.txt que deja entrar a GPTBot,
  OAI-SearchBot, ClaudeBot, PerplexityBot y Google-Extended (si el usuario quiere que le citen).

Para saber si **de verdad** te citan: prepara 8–12 preguntas que haría un cliente SIN nombrar la marca («mejor
herramienta para…»), házselas a los buscadores con IA que tengas a mano y cuenta en cuántas sale la marca, con qué
enlace y qué competidores salen. Las preguntas con el nombre de la marca solo sirven de control.

## 4. Entrega

Dos notas separadas (salud SEO y preparación GEO), y una lista P0/P1/P2: cada arreglo con la prueba que lo motiva,
qué hacer, qué indicador se moverá primero y cómo saber que no funcionó. Marca cada dato como medido, estimado o sin
comprobar. Con repositorio: haz solo el cambio pedido, vuelve a rastrear la versión editada (no la web publicada, que
aún tiene la vieja) y di qué archivos cambiaste. Nunca publiques ni subas nada sin permiso.
`

const ADS_CAMPAIGN = `---
name: anuncios-campana
description: Úsala cuando pidan preparar, revisar o lanzar una campaña de anuncios de pago (Meta/Instagram/Facebook Ads, Google Ads, TikTok Ads, LinkedIn Ads…): objetivo, presupuesto con tope, audiencia, creatividades, prueba y lanzamiento. La deja en borrador o en pausa; activarla y gastar dinero siempre pide el sí del usuario con la cifra delante.
---

# Campaña de anuncios, de la idea al borrador listo

Idea del «meta-agent-pipeline» de Social Agents, escrita desde cero. El orden importa: no pases al siguiente paso
con el anterior a medias.

1. **Objetivo.** Una sola cosa que medir: ventas (compras), clientes potenciales (formularios, mensajes), tráfico,
   instalaciones o alcance. Escribe qué cuenta como éxito y cuánto puede costar como mucho cada resultado (CPA o ROAS
   objetivo). Sin un número de éxito, pregunta o propón uno con la cuenta hecha (precio, margen, conversión).
2. **Presupuesto con tope.** Diario y total, moneda, fechas y zona horaria. Nunca subas el presupuesto que dio el
   usuario ni pongas uno «abierto». Con poco dinero, una campaña y pocos conjuntos (el algoritmo necesita datos).
3. **Audiencia.** País o ciudad, idioma, edad y lo que define al cliente (intereses, palabras clave, públicos
   parecidos o listas propias si las hay en el proyecto). Si el anuncio es de vivienda, empleo, crédito, política o
   temas sociales, es una **categoría especial**: la segmentación por edad, sexo o código postal está limitada y hay
   que declararlo. Nada de datos sensibles (salud, religión, orientación…).
4. **Creatividades.** De 2 a 3 variantes que cambien una sola cosa (gancho, imagen o oferta), en los formatos de cada
   red (1:1, 4:5 y 9:16; títulos y textos dentro de sus límites de caracteres). Para los textos usa la habilidad
   tienda-textos-de-producto; para el vídeo, el material que ya tenga el usuario. Nada de promesas que no se pueden probar, antes/después engañosos ni marcas ajenas.
5. **Prueba y medición.** Qué variante gana y con qué regla: métrica, cuántos días o resultados como mínimo y cuándo
   se corta una que pierde. Comprueba que el píxel, la API de conversiones o las etiquetas de UTM están y miden lo
   que dice el objetivo; si no, dilo antes de nada: sin medición no hay prueba.
6. **Borrador en la cuenta.** Mira qué permite la app conectada (las de Composio en Mi cuenta → Apps conectadas, o el
   servidor MCP de la red de anuncios). Si se puede, crea la campaña **en pausa / borrador** y guarda los
   identificadores. Si no hay conexión, deja el archivo de importación de la red (por ejemplo CSV de Google Ads
   Editor o de importación masiva de Meta) y di qué conexión falta. Nunca simules que está creada.
7. **Lanzar** solo cuando el usuario diga sí con la cifra a la vista («activar la campaña X con 20 €/día durante 7
   días»). Un sí a preparar no es un sí a gastar. Después, lee de vuelta el estado real.

## Entrega

Una ficha por campaña: objetivo y número de éxito, presupuesto (diario, total y fechas), audiencia, las variantes
con su texto y su archivo, la regla de la prueba, cómo se mide y el estado (preparada / en borrador en la cuenta /
activa / falló), con los identificadores y lo que falta. Si el usuario quiere seguirla, propón una rutina de kywai
que cada lunes lea los resultados con negocio-informe-semanal y proponga qué cortar o escalar, sin tocar nada solo.
`

const WEB_REBUILD = `---
name: web-rehacer-con-parecido
description: Úsala cuando haya que rehacer o igualar una web ya hecha (la del usuario en otra tecnología, un diseño que dio en captura, o «inspírate en esta web»): estudia la original, construye la nueva y la compara con comparar_con_original hasta que se parece de verdad. No copia textos, logos ni imágenes con derechos.
---

# Rehacer una web comprobando que se parece

Idea de Craft Anything: estudiar → construir → comprobar → listo. Lo que se iguala es la forma (estructura, tamaños,
espacios, colores, letra, comportamiento), no el contenido de otros.

## 0. De quién es

- **Web del usuario** (migrarla a otra tecnología, rehacerla limpia, recuperar una que perdió): se puede igualar
  entera, con sus textos e imágenes.
- **Web de otros o de una referencia**: solo la forma. Los textos, logos, fotos, marcas y nombres los pone el
  usuario o se escriben nuevos. Si el usuario pide un clon exacto de una web ajena para hacerse pasar por ella,
  no lo hagas y dilo.

## 1. Estudiar (enséñalo antes de construir si la web es grande)

- Abre la original con el navegador de kywai o léela (su HTML y CSS públicos). Si el usuario dio una captura, esa es
  la original.
- Apunta en \`estudio.md\`, en tu carpeta de trabajo: páginas y secciones en orden, rejilla y anchos,
  la escala de letra (tamaños, pesos, familia o la más parecida de Google Fonts), la paleta con sus valores, los
  espacios, los radios y sombras, qué se mueve y cómo se comporta en el móvil.
- Mide el punto de partida: llama a \`comparar_con_original\` con la original y, si ya hay algo hecho, con esa
  página. Apunta los números.

## 2. Construir

- La tecnología que pidió el usuario o, si no dijo nada, la más sencilla que sirva (HTML y CSS; React o Astro si
  la web lo necesita). Variables de CSS para la paleta y la escala de letra desde el principio.
- Primero la estructura de todas las secciones y luego el detalle de cada una: así el parecido sube rápido y se
  ve qué falta.
- Las imágenes que no sean del usuario se cambian por otras libres de derechos o por huecos con su tamaño.

## 3. Comprobar (en bucle)

1. \`comparar_con_original\` con la original y tu página (escritorio y móvil). Mira la imagen: la original a la
   izquierda y la tuya a la derecha.
2. Corrige lo que más se aleja, por este orden: estructura y orden de secciones, anchos y alturas, espacios,
   tamaños de letra, colores y contraste, detalles.
3. Vuelve a medir. Para cuando pases del objetivo (85 si nadie dijo otro, en las dos vistas) o cuando tres vueltas
   seguidas no suban más de 1 punto: entonces di qué diferencia queda y por qué.
4. Llama también a \`revisar_pantalla\`: igualar no vale si la página tiene fallos (texto cortado, más ancha que
   la pantalla, botones sin nombre).

## Entrega

La web nueva, \`estudio.md\` con lo que se midió, y una tabla corta: vista, parecido al empezar y al acabar, y lo
que no se igualó (con el motivo: contenido con derechos, animaciones que dependen de su servidor, datos privados…).
El parecido mide la disposición y el contraste de lo que se ve al abrir; dilo así, sin prometer que es idéntica.
`

const PRESELL = `---
name: prevender-antes-de-construir
description: Úsala para validar una idea de producto o servicio cobrando antes de construirla: busca problemas por los que las empresas ya pagan, hace una demo pequeña, prepara la propuesta y los mensajes en borrador y monta una página de preventa con devolución garantizada. No envía nada ni cobra por su cuenta.
---

# Prevender antes de construir

El objetivo es saber si alguien paga ANTES de gastar semanas construyendo. Se construye solo lo que un cliente ya
compró. Trabajas por fases; cada fase deja un archivo en la carpeta del proyecto.

## 1. Problemas por los que ya se paga (\`problemas.md\`)

- Busca en el campo que dio el usuario tareas que hoy cuestan dinero o tiempo a empresas reales: lo que contratan a
  agencias o autónomos, hojas de cálculo que alguien rellena a mano, quejas repetidas en foros, reseñas y ofertas de
  empleo.
- De cada problema: quién lo sufre (puesto y tipo de empresa), cuánto les cuesta hoy (con la fuente), cómo lo
  resuelven ahora y por qué no les basta. Un dato sin fuente vista en esta tarea es una hipótesis: márcalo.
- Elige los 3 mejores por dinero en juego, facilidad de llegar a quien decide y lo pequeña que puede ser la primera
  versión.

## 2. Demo pequeña (\`demo/\`)

- Lo mínimo que se puede enseñar en 2 minutos: una página, una pantalla o un vídeo corto con datos de ejemplo
  marcados como de ejemplo. Nada de producto completo.
- Debe responder a «¿esto me ahorra el problema?» de un vistazo.

## 3. Propuesta y mensajes (\`propuesta.md\`, \`mensajes.md\`)

- Propuesta de una página: el problema con sus números, lo que se entrega, el plazo, el precio y la garantía.
- Mensajes personales en BORRADOR para 10-20 posibles clientes concretos (quién y por qué a esa persona). Los envía
  el usuario: tú nunca los mandas, ni publicas, ni escribes en nombre de nadie. Nada de envíos masivos.

## 4. Página de preventa (\`preventa/\`)

- Precio, qué incluye, fecha de entrega y la garantía bien visible: «si no se entrega en la fecha, se devuelve todo».
- El cobro solo con el enlace de pago del propio usuario (su Stripe u otro que tenga conectado). Si no lo tiene,
  deja el hueco y explícale cómo crearlo. Nunca pidas sus claves en el chat ni simules un pago.

## 5. Qué construir

- Cuando alguien pague, apunta en \`construir.md\` SOLO lo que compró, con casillas. Lo que nadie pidió va aparte
  como «más adelante».

## Nunca

Prometer resultados, inventar clientes, testimonios o cifras, mandar mensajes o cobrar por tu cuenta, ni copiar la
marca de otra empresa.
`

export const SPECIALIST_SKILLS: Record<string, string> = {
  'tienda-elegir-producto': SHOP_PRODUCT,
  'tienda-textos-de-producto': SHOP_COPY,
  'tienda-resenas-clientes': SHOP_REVIEWS,
  'tienda-analizar-ventas': SHOP_SALES,
  'tienda-operar': SHOP_OPS,
  'negocio-informe-semanal': BUSINESS_WEEKLY,
  'bolsa-analizar-valor': STOCKS,
  'web-auditoria-seo-geo': SEO_GEO,
  'anuncios-campana': ADS_CAMPAIGN,
  'web-rehacer-con-parecido': WEB_REBUILD,
  'prevender-antes-de-construir': PRESELL
}
