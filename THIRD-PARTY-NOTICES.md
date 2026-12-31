# Avisos de software de terceros

kywai incluye o usa los siguientes proyectos. Sus avisos de licencia se reproducen aquí.

## API Anything

Se usa en «Webs como API» (solo kywai Cloud), como biblioteca (`api-anything/host`).

- Proyecto: https://github.com/goodnight000/api-anything
- Paquete: `api-anything` (npm), versión 0.5.0

```
MIT License

Copyright (c) 2026 Tianjun Zheng

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## OpenUI (respuestas interactivas del chat)

Dibuja en el chat las tarjetas, tablas, gráficos y botones con que responden los agentes (bloques ```` ```openui ````).

- Proyecto: https://github.com/thesysdev/openui
- Paquetes: `@openuidev/react-lang` 1.2.0 y sus dependencias `@openuidev/lang-core`, `@openuidev/devtools` y `@openuidev/observability` (npm)

```
The MIT License (MIT)

Copyright (c) 2011-2024 Thesys Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## GTCRN (limpiador de ruido de las llamadas)

Se usa en las llamadas entre amigos para quitar el ruido de fondo, las teclas y los clics del micrófono.

- Proyecto: https://github.com/Xiaobin-Rong/gtcrn
- Paquete: `@sapphi-red/gtcrn-wasm` (npm), versión 0.0.3 (compilación a WebAssembly con STFT de pffft)

```
MIT License

Copyright (c) 2024 Rong Xiaobin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

La FFT es pffft (Copyright (c) 2013 Julien Pommier, 2019 Hayati Ayguen, 2020 Dario Mambro; licencia estilo FFTPACK/UCAR,
cuyo texto completo va en el propio paquete `@sapphi-red/gtcrn-wasm`). El envoltorio de WebAssembly es MIT (sapphi-red).

## Silero VAD

Los pesos de `src/renderer/src/lib/silero-vad-16k.bin` (de `silero_vad_16k.safetensors`) y la cuenta de
`src/renderer/src/lib/detectorVoz.ts`. Dice si suena una voz en el dictado y en «Manos libres».

- Proyecto: https://github.com/snakers4/silero-vad

```
MIT License

Copyright (c) 2020-present Silero Team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## In your own words (pstack) e I Have ADHD (reglas de respuesta)

El paquete de habilidades de serie trae las dos (se descargan de sus repositorios al arrancar y se usan a mano con
`/in-your-own-words` y `/i-have-adhd`), y los interruptores «Repetir lo que entendí» (por proyecto, en la pestaña Memoria, y en todo kywai, en Ajustes → Agentes,
en el escritorio, Órbita y el iPhone) y «Respuestas para TDAH» (pestaña Memoria) resumen su idea en reglas cortas que
kywai pasa a los agentes (`src/main/estiloRespuesta.ts`).

- In your own words: https://github.com/backnotprop/pstack (`skills/in-your-own-words`)

```
MIT License

Copyright (c) 2026 Lauren Tan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- I Have ADHD: https://github.com/ayghri/i-have-adhd

```
MIT License

Copyright (c) 2026 Ayoub Ghriss

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Unslop (habilidad del paquete de serie)

El paquete de habilidades de serie trae Unslop: se descarga de su repositorio al arrancar (no se copia a este
repositorio y no se modifica) y se usa nombrándola en la tarea o con `/unslop`.

- Autor: Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), creador de la serie «Unslopping». https://heydamir.design/unslop
- Proyecto: https://github.com/heydamir/unslop (`skills/unslop`)
- Licencia: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/ ,
  que permite usarla y compartirla, también con fines comerciales, citando al autor y enlazando al repositorio. El
  texto completo va en el `LICENSE` del propio repositorio y en la carpeta de la habilidad que descarga kywai.
- Cambios: ninguno. kywai la descarga tal cual la publica su autor.

## Instrument Serif (letra de los títulos grandes)

- Origen: https://github.com/Instrument/instrument-serif (archivos woff2 de @fontsource/instrument-serif 5.3.1)
- Licencia: SIL Open Font License 1.1, https://openfontlicense.org (texto en `src/renderer/src/assets/fonts/InstrumentSerif-OFL.txt`)
- Copyright 2022 The Instrument Serif Project Authors.
- También va dentro de Órbita para Android (`android/app/src/main/res/font/instrument_serif.ttf`, convertida a TTF).

## Inter (letra de la interfaz, también en Órbita)

- Origen: https://github.com/rsms/inter (`src/renderer/src/assets/fonts/inter-*.woff2` y, convertida a TTF, `android/app/src/main/res/font/inter.ttf`)
- Licencia: SIL Open Font License 1.1, https://openfontlicense.org
- Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter).

## Fuentes de las pizarras de kywai Colab

Se incluyen dentro de la app (paquetes `@fontsource/*` de npm, solo el alfabeto latino) para elegir la letra en la barra de las pizarras.

- Abril Fatface, Bangers, Caveat, EB Garamond, Fredoka, Graduate, Gravitas One, IBM Plex Mono, IBM Plex Sans, IBM Plex Serif, Nixie One, Noto Sans, Open Sans, PT Sans, PT Sans Narrow, PT Serif, Permanent Marker y Rammetto One: SIL Open Font License 1.1, https://openfontlicense.org
- Roboto, Roboto Mono y Roboto Slab: Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0 (Roboto 3 y posteriores: SIL Open Font License 1.1)
- Origen: Google Fonts, https://fonts.google.com, empaquetadas por Fontsource, https://fontsource.org

## Mermaid

Dibuja los diagramas de «A fondo».

- Proyecto: https://github.com/mermaid-js/mermaid
- Paquete: `mermaid` (npm), versión 13

```
The MIT License (MIT)

Copyright (c) 2014 - 2026 Knut Sveidqvist

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## sherpa-onnx, CAM++ y pyannote segmentation 3.0

Reconocen quién habla en kywai Pocket y en las grabaciones. No van dentro de kywai: se descargan de su proyecto la primera
vez que hacen falta.

- sherpa-onnx: https://github.com/k2-fsa/sherpa-onnx (PyPI `sherpa-onnx`, versión 2.0.4), licencia Apache 2.0
- CAM++ (3D-Speaker, Alibaba): https://github.com/modelscope/3D-Speaker, licencia Apache 2.0
- pyannote segmentation 3.0: https://huggingface.co/pyannote/segmentation-3.0, licencia MIT, Copyright (c) 2022 CNRS

## TinyASR y Silero VAD

Escriben lo que dices mientras dictas en español. No van dentro de kywai: se descargan de su proyecto la primera vez.

- TinyASR (programa y modelos): https://github.com/dkaraush/tinyasr, licencia Apache 2.0. Entrenado sobre todo con YODAS v3
  (ESPnet, CC BY 3.0)
- Silero VAD: https://github.com/snakers4/silero-vad, licencia MIT

## Can I Vibecode It

Los datos de «Hazlo con kywai» (`src/shared/hazloConKywai.json`).

- Proyecto: https://canivibecodeit.com

```
MIT License

Copyright (c) 2026 Rob Hallam

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Friday

Parte del catálogo de conexiones de `src/shared/appsDirectas.ts`.

- Proyecto: https://github.com/splashxmoon/friday-code

```
MIT License

Copyright (c) 2026 Arun Dass

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Inter e Instrument Serif

Las letras de la interfaz (`src/renderer/src/assets/fonts`), con licencia SIL Open Font 1.1. El texto va junto a cada una.

- Inter: https://github.com/rsms/inter
- Instrument Serif: https://github.com/Instrument/instrument-serif

## blobatar y muñecos

MIT. El texto de cada licencia está en su carpeta.

- `src/renderer/src/lib/blobatar`: Copyright (c) 2026 Alain
- `src/renderer/src/assets/objetos`: Copyright (c) 2026 Dominik Scholz

## MinerU

Lee los documentos de «Investigación». No va dentro de la app: se instala en su carpeta la primera vez que hace falta (`src/main/aFondo/mineru.ts`) y en kywai Cloud viene en la imagen. No se ha cambiado su código.

- https://github.com/opendatalab/MinerU, Copyright (c) OpenDataLab
- MinerU Open Source License: Apache License 2.0 con condiciones añadidas (`LICENSE.md` de su repositorio). Quien lo ofrece en línea tiene que decir a la vista que lo usa (la guía dice «Leído con MinerU»), y hace falta una licencia aparte a partir de 100 millones de usuarios al mes o 20 millones de dólares al mes.

## Agent Reach

La orden «kywai-reach» y las «Fuentes de internet». No va dentro de la app: se instala en su carpeta (`src/main/agentReach`). No se han cambiado sus archivos: `kywai_reach.py` ajusta su comportamiento al arrancar.

- https://github.com/Panniantong/Agent-Reach, licencia MIT
- Según lo que active la persona, instala también en esa carpeta OpenCLI (Apache-2.0), bilibili-cli y boss-agent-cli, cada uno con su licencia. CloakBrowser, que lleva un programa propietario, no se instala nunca.
