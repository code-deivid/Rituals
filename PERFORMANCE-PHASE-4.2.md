# Fase 4.2 — Materiales, shaders, preparación progresiva de los GLB y texturas compartidas

Fecha: 9 de diciembre de 2026. Punto de partida: commit `ffe9f95`, cuya referencia está en la
sección 13 de `PERFORMANCE-AUDIT.md`. Sin commits ni despliegues.

**Alcance.** Solo la parte 3D: descarga, decodificación y preparación de los GLB, compilación de
materiales y shaders, texturas compartidas y el arranque del renderer. Quedan para la fase 4.3 el
parallax y los recálculos de estilo, que el perfil vuelve a señalar (sección 6). No se ha tocado:

- los archivos GLB originales ni las demás imágenes del proyecto;
- el Scene Editor ni las composiciones JSON;
- el fondo de ingredientes;
- el diseño, las animaciones y las transiciones;
- la resolución WebGL, el antialiasing, KTX2, Draco ni Meshopt.

## 1. Diagnóstico previo [Medido]

Perfil de CPU (muestreo cada 0,25 ms) en emulación móvil (390 × 844, DPR 3, CPU 4×), sobre un build
sin minificar de `ffe9f95`, para leer los nombres de las funciones. Script:
`.playwright-mcp/perf/profile.js`, fuera del repositorio.

| Momento                          | Qué bloqueaba el hilo principal                                                                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arranque (un bloque de ≈ 880 ms) | Evaluación del bundle, montaje de Vue y, **en la misma tarea**: el renderer, el entorno PMREM (157 ms), el primer render y la **primera maquetación de la página**. Esa maquetación (217 ms) la forzaba la lectura de `innerWidth` al crear el renderer |
| 1,0–1,6 s (bloques de 90–150 ms) | **Subidas de texturas dentro de un fotograma** (`setTexture2D` → `texSubImage2D` desde `WebGLRenderer.render`) y algún programa compilado en el render                                                                                                  |
| Navegación por el carrusel       | La preparación de los modelos que entran en el conjunto coincidía con la animación                                                                                                                                                                      |
| Zonas de la experiencia          | Estilo, maquetación forzada (`scrollHeight`) y pintado del DOM (**fase 4.3**, sin tocar)                                                                                                                                                                |

**La causa de las subidas dentro del render** estaba en `ProductCarousel.build`:

1. El modelo se añadía a la escena y se marcaba como disponible **antes** de prepararlo.
2. `prepare` lo hacía visible para `compileAsync`.
3. Mientras compilaba sus shaders y subía sus texturas «una por franja», cualquier fotograma
   (la animación de entrada, por ejemplo) ya lo dibujaba. Three.js subía entonces de golpe, en ese
   fotograma, todas las texturas que faltaban: la etiqueta de 1500 × 1500, la tapa, la normal…

Además:

- **Los dos modelos adicionales de móvil** (el segundo vecino de cada lado) se descargaban y
  preparaban junto a los tres visibles, durante la animación de entrada. Eran trabajo de arranque
  que nadie veía.
- **Descarga y preparación iban encadenadas** en `GLTFLoader.loadAsync`: el modelo siguiente no
  empezaba a descargarse hasta que el anterior estaba preparado.
- **Texturas idénticas** (`tools/perf/inspect-glb.mjs`, sección 6 de la auditoría):
  - el color, la normal y el metal/rugosidad de la tapa de Mehr, Karma y Amsterdam (×2);
  - el color de la tapa de Sakura, Yozakura y Jing.

  Cada producto las decodificaba, subía y guardaba por separado.

## 2. Cambios

### 2.1 Preparación fuera de escena (`ProductCarousel.build` / `prepare`)

- El modelo se decodifica y se prepara **sin estar en la escena**:
  - `compileAsync(modelo, cámara, escena)` compila con las luces y el entorno reales de la escena
    (los mismos programas que usará el render);
  - después sube sus texturas, una por franja ociosa.
- Solo cuando todo está listo se añade al grupo y se marca como disponible. **Ningún fotograma
  puede dibujar un modelo a medio preparar**, así que el render ya no compila ni sube texturas.
- La decodificación (`GLTFLoader.parseAsync`) y la preparación gráfica van en tareas distintas,
  separadas por un momento ocioso.
- `isModelReady` / `whenModelReady` significan ahora «listo para dibujar».
  - Un paso del carrusel hacia un modelo sin preparar espera como antes (como máximo 1,5 s; regla
    de la fase 4.1), pero ya no arranca con el modelo a medio subir.
  - Si el modelo llega cuando ya está a la vista, sigue apareciendo con el fundido de 0,45 s.
- Si el carrusel se desmonta durante la preparación, el modelo se libera allí mismo: nunca llegó
  a la escena.

### 2.2 Descarga separada de la decodificación (`models/modelDownloads.ts`)

- Los GLB del conjunto necesario se piden en cuanto entran en él, sin esperar a que se decodifique
  el anterior:
  - los que están en pantalla (o en el destino), con prioridad alta y **de uno en uno**, en el
    orden pedido (el producto activo primero); el que el decodificador ya está esperando pasa
    delante. Con el ancho de banda compartido, en paralelo el producto activo terminaba más tarde
    en red lenta (Speed Index con estrangulamiento real: 7,1 s en paralelo frente a 6,0 s en
    serie). La decodificación de uno se solapa con la descarga del siguiente;
  - los demás, cuando no queda ninguna descarga urgente, de dos en dos y con prioridad baja.
- `take` entrega los bytes al decodificador y los olvida: cada archivo está en memoria solo entre su
  descarga y su decodificación.
- Los errores de red se entregan a quien decodifica, que, como antes, recurre al modelo procedural.
  Un archivo que ya no hace falta no genera errores sin gestionar.
- Al desmontar, las descargas en curso se cancelan (`AbortController`).

### 2.3 Los modelos fuera de pantalla esperan a que el carrusel esté quieto

**Urgente** es un modelo:

- visible en la posición actual o en el destino (activo ± vecinos del perfil);
- o esperado por la página (un paso retenido).

Los demás son el vecino adicional de cada lado: los dos de móvil y uno en escritorio.

- Esos modelos no urgentes se **descargan** en segundo plano, pero se **decodifican y preparan
  solo con el carrusel quieto**: sin la animación de entrada, sin un desplazamiento en curso y
  fuera de la experiencia.
- La espera se comprueba cada 250 ms con un temporizador, no con fotogramas: la página no se
  mantiene despierta para esperar.
- Una petición urgente que llega durante la espera la despierta al momento.

### 2.4 Texturas compartidas (`materials/sharedTextures.ts`, `GltfProduct.shareTextures`)

Tras decodificar un GLB, cada textura incrustada se busca en una caché del mundo 3D:

- **Identificación exacta:** SHA-256 de los bytes de la imagen incrustada, más su tipo y tamaño y
  **todos** los parámetros que influyen al muestrear o subir:
  - espacio de color, `flipY`, repetición y filtros;
  - mipmaps, anisotropía y canal UV;
  - formato, tipo, premultiplicación y alineación;
  - transformación (desplazamiento, repetición, centro, rotación, matriz).

  Una sola diferencia y no se comparte.

- **Solo lo que se puede identificar con certeza:**
  - no se comparten las texturas sin imagen incrustada ni las que usan extensiones (WebP, KTX2,
    transformaciones);
  - tampoco los clones por canal UV, que `GLTFLoader` no asocia a su definición;
  - sin Web Crypto (origen no seguro) no se comparte nada.
- **Gestión segura:**
  - cada uso cuenta: `share` suma uno, `release` resta uno y la textura se libera con el último
    usuario;
  - `GltfProduct.dispose` libera, nunca destruye, las compartidas;
  - las copias sustituidas nunca se suben a la GPU, y sus bitmaps decodificados se cierran si
    ninguna otra textura del modelo usa la misma imagen;
  - las texturas compartidas no se modifican después: lo que cambia por producto (color, brillo,
    clearcoat) está en los materiales, que siguen siendo propios de cada producto.
- Al subir un modelo, una textura que ya está en la GPU no consume franja: `initTexture` no hace
  nada.

### 2.5 Arranque del mundo 3D en tareas propias (`useThreeScene`)

- El renderer se crea **después del primer pintado** de la página, y el entorno PMREM en la tarea
  siguiente.
  - La primera maquetación de la página se hace en su momento normal, no forzada dentro de la
    creación del renderer.
  - Montaje de Vue, renderer y entorno dejan de compartir un mismo bloqueo.
- Nada se dibuja antes de que exista el mundo, y los modelos ya llegaban después, con su fundido.
  El resultado en pantalla es el mismo (comparación de píxeles, sección 4).
- Al desmontar entre una tarea y otra, el renderer a medio crear se libera.

### 2.6 Materiales y shaders

- Los shaders de cada producto se compilan con `compileAsync`, en paralelo si el driver lo permite
  (`KHR_parallel_shader_compile`), contra la escena real. Así:
  - el primer render reutiliza los programas sin recompilar;
  - los productos con el mismo tipo de material comparten programa (caché de Three.js).
- **Comprobado en el perfil:** durante la navegación, la entrada, las zonas y el regreso no se
  compila ningún programa (`getProgram` ya no aparece dentro de `render`).
- **Sin cambios en los materiales:**
  - se siguen clonando por producto, porque el brillo, el color y el clearcoat se atenúan por
    producto;
  - se conservan el clearcoat, los mapas y los valores tal como se exportaron. Eliminar el
    clearcoat de la etiqueta sería una decisión artística (auditoría, sección 6) y no se ha
    tomado.
- **Valorado y descartado:**
  - _Comprobación de WebGL sin contexto de prueba:_ el contexto extra cuesta solo unos
    milisegundos, porque el primer `getContext` calienta el canal de la GPU que reutiliza el
    segundo. Quitarlo cambiaría el comportamiento en equipos sin WebGL.
  - _PMREM precalculado:_ exigiría descargar un mapa de entorno en coma flotante de varios MB para
    ahorrar ≈ 130 ms (a 4×) que ahora van en una tarea propia.
  - _Calentar `onFirstUse` de los programas fuera del fotograma:_ exige tocar el estado interno de
    Three.js; ahorra ≈ 5 ms por programa nuevo.

## 3. Resultados en ejecución (móvil) [Medido]

Mismas condiciones que la referencia (auditoría, sección 13): Chromium de Playwright, 390 × 844 a
DPR 3, táctil, CPU 4×, red local.

- **Referencia:** código de ffe9f95.
- **Optimizada:** código de esta fase.
- Las dos compiladas con **los mismos datos y recursos** del árbol de trabajo actual, incluida la
  composición de ingredientes que el usuario cambió durante la fase: solo cambia el código.
- Producción, servidas a la vez y **alternadas** en 3 rondas (referencia/optimizada,
  optimizada/referencia…). Mediana de las 3 rondas.
- Script: `.playwright-mcp/perf/ab-runtime.js` (sonda `tools/perf/probe.js` + `PerformanceObserver`
  de tareas largas).

### 3.1 Arranque (10 s desde la navegación)

| Medida                                  | Referencia    | Optimizada    | Cambio    |
| --------------------------------------- | ------------- | ------------- | --------- |
| Primer pintado con contenido (FCP)      | 500 ms        | 272 ms        | −46 %     |
| Tarea larga más larga                   | 407 ms        | 125 ms        | −69 %     |
| Tiempo de bloqueo (suma de exceso > 50) | 357 ms        | 172 ms        | −52 %     |
| Tareas largas                           | 1             | 3             | troceadas |
| GLB activo (Ayurveda) descargado        | 556 ms        | 511 ms        | −8 %      |
| Los 5 GLB descargados                   | 1205 ms       | 626 ms        | −48 %     |
| Texturas subidas a la GPU al arrancar   | 99 · 133,8 MB | 91 · 117,8 MB | −16 MB    |
| Programas de shader                     | 13            | 13            | =         |

- El bloqueo único de ≈ 0,4 s (montaje + renderer + PMREM + primera maquetación) queda en tres
  tareas de ≈ 0,1 s: la página pinta antes y responde entre ellas.
- No hay ninguna tarea larga después de los 3 primeros segundos: la decodificación y la subida
  de los productos, incluidos los dos adicionales, caben en franjas cortas.

### 3.2 Los dos modelos adicionales de móvil

Comprobado con las peticiones de red y las tareas largas:

- Al arrancar se piden 5 GLB:
  - los 3 visibles (Ayurveda, Mehr, Yozakura), uno tras otro;
  - después los 2 adicionales (Karma, Sakura), que empiezan cuando termina el último urgente
    (≈ 610–640 ms).

  Tras un paso se pide uno más (Jing), como antes.

- Los adicionales se decodifican y preparan solo con el carrusel quieto y en momentos ociosos.
  **No generan ninguna tarea larga** (ninguna > 50 ms después de los 3 s en ninguna ronda).
- No retrasan los visibles: el activo llega antes que en la referencia.

### 3.3 Navegación, entrada y zonas

Fotogramas > 16,7 ms / > 33 ms y la tarea larga más larga, si la hay:

| Paso                       | Referencia     | Optimizada     |
| -------------------------- | -------------- | -------------- |
| 3 cambios de colección     | 5 / 3 · —      | 6 / 2 · —      |
| Entrar al ritual           | 2 / 2 · 151 ms | 2 / 2 · 144 ms |
| Ingredientes → propiedades | 3 / 0 · —      | 3 / 0 · —      |
| Propiedades → cierre       | 0 / 0 · —      | 0 / 0 · —      |
| Regreso al carrusel        | 0 / 0 · —      | 0 / 0 · —      |

- Iguales dentro del ruido. La tarea de ≈ 150 ms al entrar está en las dos versiones y es trabajo
  del DOM (estilos y maquetación de la experiencia): queda para la fase 4.3.
- Durante las transiciones de zona ninguna de las dos versiones sube texturas ni compila
  programas. Comprobado aparte: 3 rondas × 3 transiciones, 0 subidas y 0 programas.
  - Las diferencias de fotogramas lentos entre rondas, en un sentido u otro, vienen de ese
    trabajo del DOM.
- En todo el recorrido se suben 135 texturas · **242,7 MB** en la referencia frente a
  113 · **198,7 MB** (−44 MB, −18 %), gracias a las texturas compartidas.
  - 14 programas en ambas.

## 4. Lighthouse [Medido]

Mismas dos compilaciones, alternadas, 5 pares por perfil. Resultados en
`tools/perf/lighthouse-4.2/`: `summary.json` y los 3 primeros informes de la optimizada. Medianas.

| Perfil     | Medida                     | Referencia | Optimizada |
| ---------- | -------------------------- | ---------- | ---------- |
| Móvil      | Puntuación                 | 72         | 70         |
|            | TBT                        | 2074 ms    | 1359 ms    |
|            | Ejecución de JS (bootup)   | 3336 ms    | 2038 ms    |
|            | Trabajo del hilo principal | 3895 ms    | 2976 ms    |
|            | Speed Index                | 2689 ms    | 2615 ms    |
|            | FCP / LCP simulados        | 753 ms     | 2291 ms    |
| Escritorio | Puntuación                 | 77         | 90         |
|            | TBT                        | 538 ms     | 262 ms     |
|            | Ejecución de JS (bootup)   | 1106 ms    | 552 ms     |
|            | Speed Index                | 956 ms     | 854 ms     |

**La puntuación de móvil baja 2 puntos, por un FCP simulado que no se corresponde con la
realidad.**

Lighthouse estima el FCP de móvil (Lantern) a partir del grafo de dependencias. Ahora coloca el
primer pintado detrás de tareas que en la realidad van después. Lo medido en realidad:

- FCP **observado** en el mismo informe: 478 ms (referencia) frente a 187 ms (optimizada);
- con estrangulamiento real (`throttlingMethod: devtools`, 3 pares alternados,
  `summary-devtools-throttling.json`): FCP 3,52 s → **3,01 s** y Speed Index 6,40 s → **6,03 s**.

**En ese modo real la puntuación también baja (78 → 75).** El motivo:

- La referencia hace todo su trabajo, una tarea de ≈ 750 ms, **antes** del primer pintado. El TBT
  solo cuenta lo que ocurre después, así que marca 0 ms.
- La optimizada pinta antes y hace el trabajo después, en trozos de ≈ 430, 170, 95 y 90 ms.
  Hace menos trabajo en total y muestra la pantalla antes, pero su TBT es ≈ 380 ms.

No se ha retrasado el primer pintado para recuperar puntos: sería empeorar la carga real para
mejorar la nota.

## 5. Calidad visual [Medido]

Capturas deterministas de las dos compilaciones (`.playwright-mcp/perf/visual.js`, sin minificar,
mismos datos), 18 capturas en total:

- escritorio 1440 × 900 y móvil 390 × 844;
- carrusel, siguiente, dos siguientes y dos anteriores, con animación;
- ingredientes, propiedades, cierre y regreso, con movimiento reducido.

**Resultado:**

- 16 de las 18 capturas son idénticas: diferencia máxima 0–1/255 y 0 % de píxeles por encima de 2.
- En «ingredientes» y «propiedades» de escritorio hay diferencias débiles en el fondo fotográfico
  (máximo 6 y 13/255; 0,001 % y 0,25 % de píxeles > 2).
  - Es el DOM, no tocado en esta fase; el producto 3D es idéntico.
  - Corresponden a un fundido aún en curso al hacer la captura: en una pasada anterior esas mismas
    capturas dieron 0.
- La tapa compartida de Karma, Mehr y Sakura se ve igual.

Comprobado también en Playwright MCP sobre la compilación final, sin errores de consola en
ninguna prueba:

- navegación rápida en los dos sentidos con red lenta (+1,5 s por GLB): todos los productos
  aparecen con su fundido;
- GLB ausente (404 en Mehr): modelo procedural, sin errores;
- movimiento reducido (escritorio): entrada, zonas y regreso;
- sin WebGL: carrusel fotográfico, ningún GLB pedido;
- 320 × 568: sin desbordamiento horizontal;
- Scene Editor (servidor de desarrollo): Karma e ingredientes de Ayurveda cargan con su fondo, y
  muestra «Sin cambios respecto al proyecto».

## 6. Pendiente para la fase 4.3

Fuera del alcance de esta fase, tal como se pidió, y visto en los perfiles:

- maquetación forzada por `scrollHeight` en `handleLayerScroll` / `paint` del parallax;
- recálculo de estilos por las propiedades personalizadas de CSS animadas;
- pintado durante las transiciones de zona y la tarea de ≈ 150 ms al entrar en la experiencia.

Siguen excluidos:

- KTX2, Draco y Meshopt;
- la reducción de la resolución de WebGL;
- los cambios globales de antialiasing.

## 7. Archivos y validación

Nuevos:

- `src/three/models/modelDownloads.ts`;
- `src/three/materials/sharedTextures.ts`;
- `tests/modelDownloads.test.ts`;
- `tests/sharedTextures.test.ts`;
- `tools/perf/lighthouse-4.2/`.

Modificados:

- `src/three/carousel/ProductCarousel.ts`;
- `src/three/models/GltfProduct.ts`;
- `src/three/models/createProductModel.ts`;
- `src/three/models/modelContext.ts`;
- `src/composables/useThreeScene.ts`.

Sin tocar:

- los GLB y el Scene Editor;
- las composiciones JSON y el fondo de ingredientes;
- las animaciones, el diseño y las transiciones.

**Validación:**

| Comprobación                                         | Resultado                                       |
| ---------------------------------------------------- | ----------------------------------------------- |
| `vue-tsc -b`                                         | sin errores                                     |
| `eslint .`                                           | sin errores en el proyecto                      |
| `prettier --check src tests` y archivos de esta fase | todo formateado                                 |
| `vitest run`                                         | 15 archivos, 168 pruebas superadas              |
| `npm run build`                                      | correcto, sin código del Scene Editor en `dist` |
| Playwright MCP                                       | las comprobaciones de las secciones 3 a 5       |
