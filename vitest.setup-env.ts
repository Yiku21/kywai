// Las pruebas no ven las claves de quien las corre: con GEMINI_API_KEY en el entorno (como en el PC del equipo), /video
// pasaba a Cine IA y otras pruebas cambiaban de camino. Cada prueba que necesita una clave la pone ella misma.
for (const k of [
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'GOOGLE_GENERATIVE_AI_API_KEY',
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_BASE_URL',
  'ANTHROPIC_AUTH_TOKEN',
  'OPENROUTER_API_KEY',
  'MESHY_API_KEY',
  'HEYGEN_API_KEY',
  'ELEVENLABS_API_KEY',
  'RUNPOD_API_KEY',
  'KYWAI_CLOUD',
  'KYWAI_VOZ_URL',
  'KYWAI_VOZ_SECRETO'
])
  delete process.env[k]
