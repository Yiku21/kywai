// Habilidad de serie «animaciones-que-se-sienten-bien» (26 dic 2026): decidir si algo se anima, con qué duración y curva
// según el tipo de cambio, y repasarlo con una nota de 0 a 100. Complementa a «principios-ux-animacion» (qué detalles
// existen y su receta); aquí va el cuándo, el cuánto y la revisión.
//
// Escrita por kywai, sin texto ni código de nadie. Se estudió transitions.dev (Jakub Antalik): su licencia deja usar sus
// transiciones gratuitas en productos, pero no redistribuir la colección, así que aquí solo se enlaza su web oficial y
// nada suyo está copiado (ni sus transiciones, ni su habilidad, ni su puntuación).
export const TRANSITIONS_DEV_URL = 'https://transitions.dev'

export const ANIMACIONES_SKILL = `---
name: animaciones-que-se-sienten-bien
description: Úsala al añadir, corregir o revisar animaciones y transiciones de una interfaz (menús, paneles, ventanas, listas, avisos), o cuando algo «se siente brusco», «da saltos» o «va lento». Dice cuándo animar y cuándo no, la duración y la curva de cada cambio, y cómo puntuar el resultado de 0 a 100.
---

# Animaciones que se sienten bien

Una buena animación casi no se nota: explica de dónde sale algo y a dónde va, y se quita de en medio. Aquí se decide
**si** se anima, **cuánto** y **cómo se revisa**. Para recetas de detalles concretos (pulso, iconos cruzados, marca que se
desliza…), mira «principios-ux-animacion».

## 1. ¿Se anima? Tres preguntas, en orden

1. **¿Hay alguien esperando para seguir?** Si la animación retrasa el clic, la escritura o la lectura, fuera. Lo que
   aparece se puede usar desde el primer fotograma.
2. **¿Explica algo?** De dónde sale, qué cambió, qué respondió. Si solo adorna, fuera.
3. **¿Cuántas veces al día se ve?** Cien veces: instantáneo o menos de 100 ms. Unas pocas: 150–250 ms. Una vez en la
   vida (bienvenida, logro): puede lucirse.

**No animes nunca:** lo que se escribe, el autocompletado mientras se teclea, los atajos de teclado, el desplazamiento de
la página, los números que hay que leer ya, los errores que tapan el siguiente paso ni la carga inicial de una pantalla
que se abre a diario.

**Una animación no tapa una espera.** Si algo tarda, enseña el progreso real o el hueco de lo que viene. No alargues una
transición para «dar tiempo» a que lleguen los datos, ni hagas esperar a que termine para enseñar lo que ya está listo.

## 2. Duración y curva según el cambio

| Qué pasa | Duración | Curva | Qué se mueve |
|---|---|---|---|
| Responder a un toque (pulsar, marcar) | 80–120 ms | frena al llegar | escala 0,97 o color |
| Aparecer: menú, globo, submenú | 80–140 ms | frena al llegar | opacidad y 3–6 px desde su botón |
| Aparecer: panel lateral, ventana, aviso | 180–260 ms | frena al llegar | opacidad y 10–24 px desde su borde |
| Moverse o reordenarse | 200–300 ms | arranca y frena suave | \`translate\` desde donde estaba |
| Expandirse o plegarse | 180–280 ms | frena al llegar | el alto, y el contenido funde |
| Cerrar o irse | 60–75 % de lo que tardó en entrar | acelera al salir | opacidad y muy poco recorrido |
| Cambiar de color o estado | 100–200 ms | suave | color, fondo, borde |

Curvas para copiar:

\`\`\`css
:root {
  --llega: cubic-bezier(0.2, 0, 0, 1);   /* entra rápido y frena */
  --viaja: cubic-bezier(0.4, 0, 0.2, 1); /* de un sitio a otro */
  --se-va: cubic-bezier(0.4, 0, 1, 1);   /* sale acelerando */
}
\`\`\`

- Si el proyecto ya tiene variables de movimiento, **usa las suyas**; no metas otra escala al lado.
- Cuanto más recorrido o más superficie, más tiempo; pero por encima de 300 ms necesitas un motivo.
- Velocidad fija (\`linear\`) solo para lo que gira o avanza sin parar.
- Rebote solo en piezas pequeñas y en momentos contados, nunca en paneles grandes ni en texto.

## 3. Cómo hacerlo sin que estorbe

- Anima \`transform\` y \`opacity\`. Cambiar \`width\`, \`top\` o \`margin\` recoloca toda la página en cada fotograma; si un
  panel empuja a lo demás, que el sitio cambie de una vez y anima solo la entrada del panel.
- Nunca \`transition: all\`: nombra las propiedades.
- Que nazca de su origen: \`transform-origin\` hacia el botón que lo abrió, o desde el borde donde vive.
- Que se pueda interrumpir: si la persona cierra a mitad, sale desde donde esté, sin esperar al final.
- Una sola cosa protagonista a la vez. En una lista, cascada de 20–40 ms y como mucho 8–10 elementos.
- Nada parpadea ni se repite sin parar, salvo un indicador de que algo está en marcha.

## 4. «Reducir movimiento» no es opcional

Hay personas a las que el movimiento les marea. Con el ajuste del sistema activado se quitan desplazamientos, escalas,
rebotes y bucles; puede quedar un fundido corto o nada, y todo sigue funcionando y diciendo lo mismo.

\`\`\`css
@media (prefers-reduced-motion: reduce) {
  .panel { animation: none; }
}
\`\`\`

En JavaScript: \`matchMedia('(prefers-reduced-motion: reduce)').matches\`. En Android e iOS, el ajuste equivalente del
sistema.

## 5. La nota, de 0 a 100

Diez comprobaciones de 10 puntos: 10 si se cumple, 5 a medias, 0 si no. **Es criterio de diseño para comparar un antes con
un después, no una medida objetiva**: dilo siempre que des la nota.

1. Se puede hacer clic o escribir desde el primer momento.
2. Con «reducir movimiento» no se desplaza nada y no se pierde información.
3. Cada animación explica algo; ninguna sobra.
4. Lo que se usa a diario tarda menos de 150 ms.
5. Las duraciones encajan con la tabla y se repiten las mismas en toda la app.
6. Lo que sale tarda menos que lo que entra.
7. Cada cosa aparece desde donde nace.
8. Solo se animan propiedades baratas y no hay tirones en un equipo modesto.
9. Nada salta: ni lo de alrededor, ni el texto, ni el foco del teclado.
10. Si se interrumpe a mitad, no se rompe ni se queda a medias.

**Topes:** si falla la 1 o la 2, la nota no pasa de 40, por bonito que quede el resto.

## 6. Cómo trabajar

1. Mira la interfaz en marcha y apunta los sitios bruscos: archivo, componente y qué se nota.
2. Elige los dos o tres que más se usan o más molestan. No rediseñes la pantalla.
3. Graba o captura el «antes» con una acción concreta.
4. Haz el cambio más pequeño que lo arregle, con las variables del proyecto.
5. Repite **la misma acción** y graba el «después»; mide que el primer clic no llega más tarde.
6. Prueba con «reducir movimiento», con el teclado y abriendo y cerrando deprisa.
7. Entrega la lista, la nota de antes y de después con sus motivos, y lo que no probaste.

## Si quieres un catálogo ya hecho

transitions.dev (${TRANSITIONS_DEV_URL}), de Jakub Antalik, tiene transiciones CSS listas, unas gratis y otras de pago
(Pro). Su licencia deja usar las gratuitas en productos, también comerciales, pero no volver a publicar la colección.
Propónselo a la persona y que lo instale ella desde su web o desde Extensiones → Habilidades; lee antes las condiciones
vigentes, no copies su colección en un proyecto que se distribuya como biblioteca o plantilla y no uses nada de Pro sin
su licencia.
`
