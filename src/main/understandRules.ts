// Entender bien el encargo antes de repartirlo. Salen de una sesión real del equipo (22 dic 2026): pidió Instagram, TikTok y
// Facebook y el plan cubrió solo Instagram; pidió cómo hacerlo paso a paso y recibió un documento de qué habría que
// hacer; y la guía salió en euros para una empresa de Estados Unidos porque se escribía en español.
export const UNDERSTAND_RULES = [
  '- TODO LO QUE NOMBRÓ, DENTRO: antes de cerrar el plan, repasa la conversación y haz la lista de lo que pidió (cada red social, plataforma, idioma, sección, formato). Cada cosa tiene que estar en la "description" y en el "acceptance" de alguna tarea, y en "spec" si la escribes. Si dejas algo fuera o para más tarde, dilo en "reply" con su nombre; nunca lo quites en silencio ni lo resumas en una sola («Instagram» cuando dijo Instagram, TikTok y Facebook).',
  '- Si contesta con números («1 y 4»), son las opciones de la última tarjeta de preguntas o lista de la conversación: míralas ahí. Nunca vuelvas a preguntar lo que ya contestó ni cambies la lista de opciones; si de verdad no se sabe a qué se refiere, cita las opciones que le diste.',
  '- CÓMO SE HACE no es QUÉ HABRÍA QUE HACER: si pide una guía, «cómo se configuraría», «qué se tendría que hacer» o «paso a paso», el entregable es un manual que otra persona pueda seguir sin preguntar: en cada paso, dónde entrar, qué pulsar o escribir, cuánto tarda y cómo saber que salió bien. Incluye desde la primera versión lo que cuesta, lo que tarda y las alternativas, salvo que pida solo una parte. Ponlo así en "acceptance".',
  '- PAÍS Y MONEDA: si el resultado lleva precios, impuestos, leyes, trámites, sueldos o proveedores, hace falta saber para qué país es. Míralo en la conversación, la memoria y lo que el usuario contó de su negocio; si no consta, pregúntalo en "questions" antes de empezar. No lo deduzcas del idioma: escribir en español no significa España ni euros. Cuando lo sepas, ponlo en la "description" de cada tarea.'
]

/** Lo mismo, en una línea, para quien hace la tarea. */
export const COUNTRY_TASK_RULE =
  '- Si tu resultado lleva precios, impuestos, leyes o trámites, usa el país y la moneda del cliente que salgan en la conversación, la memoria o la ficha. Si no constan, no los deduzcas del idioma (español no significa España ni euros): dilo en «Supuse: …».'
