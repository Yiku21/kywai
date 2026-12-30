// Habilidad de serie «rendimiento-apps» (3 dic 2026): la lista para que una app o web hecha con IA vaya rápida. Idea
// de un reel público de @bybrayan.ai con 31 mejoras de rendimiento para apps «vibe-coded»; aquí está escrita desde
// cero, con palabras de kywai y ordenada por dónde se nota (no se copia su texto). Pedida por el equipo («necesito esto»).
// Los agentes de web y de conversión la tienen asignada; «Hagamos una app» y el diseño de webs la nombran.
export const RENDIMIENTO_SKILL = `---
name: rendimiento-apps
description: Úsala al construir, revisar o arreglar una app o web que va lenta (sobre todo si la hizo una IA): 31 comprobaciones ordenadas por dónde se nota, de la pantalla al servidor y la base de datos, con cómo medir antes y después. También antes de publicar una app nueva.
---

# Que la app vaya rápida (31 comprobaciones)

Una app hecha deprisa funciona en tu ordenador y se arrastra con 100 personas o con un móvil barato. Esta lista
repasa lo que más se nota, de lo que ve la persona hacia dentro. **Regla de oro: mide primero, cambia una cosa,
vuelve a medir.** No apliques las 31 a ciegas: muchas sobran en una app pequeña. Elige las que ataquen lo que la
medición dice que es lento y explica en una frase por qué cada cambio.

## 1. Medir antes de tocar nada
1. **Mide en condiciones reales:** móvil de gama baja y red lenta (en Chrome, «Rendimiento» con CPU ×4 y red «3G
   rápida»). Si en tu portátil va bien, no prueba nada.
2. **Datos de personas reales (RUM):** Core Web Vitals (LCP, INP, CLS) desde el navegador de quien usa la app, no solo
   la nota de Lighthouse.
3. **Trazas del servidor:** mide cuánto tarda cada petición y cada consulta (OpenTelemetry o el registro del propio
   servicio) para saber dónde se va el tiempo.

## 2. Lo que la persona ve (sensación de rapidez)
4. **Esqueletos de carga** en lugar de pantallas en blanco o ruedas que giran.
5. **Interfaz optimista:** al pulsar «Guardar» o «Me gusta», muestra el resultado al momento y deshazlo solo si el
   servidor falla.
6. **Respuestas de IA en directo:** enseña el texto según llega (streaming), no esperes a la respuesta entera.
7. **Listas largas virtualizadas:** pinta solo las filas que caben en pantalla.
8. **Evita repintados de más:** en React, estado lo más abajo posible, memo solo donde la medición lo pida, claves
   estables en las listas.
9. **Carga perezosa** de imágenes, vídeos y secciones que no están a la vista.

## 3. Lo que se descarga
10. **Imágenes en WebP o AVIF**, con el tamaño justo para cada pantalla (\`srcset\`) y ancho y alto puestos.
11. **Divide el código por pantallas:** que la portada no descargue el panel de ajustes.
12. **Quita dependencias que no usas** o que pesan mucho para lo que hacen (revisa el informe del empaquetador).
13. **Scripts de terceros diferidos** (analítica, chats, píxeles): \`defer\` o después de la primera interacción.
14. **Fuentes alojadas en tu dominio**, solo los pesos que usas y con \`font-display: swap\`.
15. **Compresión Brotli o gzip** activada en el servidor o la CDN.
16. **Caché del navegador:** archivos con huella en el nombre y caché larga; el HTML, corta.
17. **CDN** para todo lo estático.
18. **Renderizado en el servidor o páginas estáticas** (SSR/SSG) para lo que se ve antes de iniciar sesión.

## 4. Peticiones y API
19. **No repitas la misma petición:** junta las iguales y guarda la respuesta un rato en el cliente.
20. **Peticiones en paralelo** cuando no dependen una de otra (no una detrás de otra).
21. **Espera al escribir (debounce)** en buscadores y autoguardado: no una petición por letra.
22. **Paginación** o carga por tramos: nunca devolver 10 000 filas de golpe.
23. **Tiempo máximo en cada llamada externa** (IA, pagos, APIs) y un mensaje claro si se pasa.
24. **Trabajo pesado en una cola:** vídeo, correos masivos o informes se encolan y se avisa al terminar.

## 5. Servidor y base de datos
25. **Índices** en las columnas por las que filtras u ordenas (compruébalo con \`EXPLAIN\`).
26. **Sin consultas N+1:** una consulta con unión o «IN» en lugar de una por fila.
27. **Pide solo las columnas que usas**, no \`SELECT *\`.
28. **Agrupación de conexiones** (pool) a la base de datos.
29. **Caché de resultados** caros o que cambian poco (Redis o memoria), con caducidad clara.
30. **Servidor cerca de la base de datos** (misma región): cada viaje lejano suma.
31. **Reparto de carga** entre varias copias cuando un solo servidor no da abasto.

## Cómo entregar el trabajo
- Un informe corto: qué medías antes, qué cambiaste (números de la lista) y qué mides después, con cifras reales.
  Si algo no se pudo medir, dilo tal cual.
- Cambios pequeños y separados, uno por mejora, para poder deshacer el que falle.
- No cambies el comportamiento de la app para ganar velocidad sin preguntar (por ejemplo, quitar una función o
  mostrar datos viejos).
- Lo que cueste dinero (CDN de pago, Redis gestionado, más servidores) se propone con su precio y lo decide la persona.
`
