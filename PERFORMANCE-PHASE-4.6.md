# Fase 4.6 — Optimización gráfica de Three.js

Fecha: 2026-12-18. Base: commit `2bf4b75` (fases 4.5 y 4.5.1). Sin commits ni despliegues.

## Resumen

| Decisión | Antes | Ahora | Motivo |
| --- | --- | --- | --- |
| Pixel ratio del canvas en móvil | 2 como máximo | **2** (sin cambios) | En una pantalla 3x el canvas ya está a 2/3 de la resolución nativa. A 1,5 los textos de las etiquetas del producto se ven algo más blandos. Sin medir un iPhone real, no hay datos que justifiquen esa pérdida. |
| Pixel ratio del canvas en tableta | 2 | **1,5** | Es la pantalla más pesada: 3,9 MP y un búfer de dibujo de 148 MB. A 1,5 baja a 2,2 MP y 83 MB, con −35 % de coste por píxel. La diferencia visual es mínima (0,04 % de píxeles). |
| Pixel ratio en escritorio | 2 | **2** (sin cambios) | El escritorio ya funcionaba bien. |
| Resolución adaptativa | — | **Implementada, desactivada** | No distingue un hilo principal ocupado de una GPU ocupada. Bajó la resolución en un equipo cuya GPU tardaba 0,1 ms por fotograma. |
| MSAA 4× | activado | **activado** | Sin él aparecen escalones visibles en los bordes. En GPU Apple (por teselas) cuesta poco. |
| Materiales PBR (clearcoat, sheen, mapas) | completos | **completos** | Quitar clearcoat y sheen no cambia la imagen (0,00 %) ni el coste en las escenas actuales. |
| Suavizado de saltos de GSAP | `lagSmoothing(500, 33)` | **`lagSmoothing(100, 33)`** | El tirón al entrar en un ritual pasa de un salto del 30 % del recorrido a una pausa breve. Curvas y duraciones intactas. |
| Modo diagnóstico | — | **`?diag=1` (solo desarrollo)** | Se usa desde el teléfono. No existe en producción. |

No se han tocado GLB, composiciones JSON, fondos, textos, HTML, animaciones ni decoración. KTX2 sigue desactivado.

---

## 0. Cierre de la fase 4.5.1: copias solo para la decoración colocada

- `tools/image-sizes.mjs` genera copias reducidas solo para los recortes que aparecen en alguna composición (`src/data/scenes/<colección>/*.json`, cualquier dispositivo).
  - Antes generaba copias para toda la carpeta `parallax/`.
  - Resultado: de 433 copias de decoración a 265; `public/images/sizes` pasa de 34,0 a 30,3 MB (−3,7 MB).
- Los originales y la biblioteca completa del Scene Editor no cambian.
- **Un elemento añadido después desde el editor funciona sin copias**:
  - `srcsetOf()` devuelve `undefined` y se dibuja con su original;
  - `npm run optimize:sizes -- --check` lo anota como «Sin copias todavía», sin fallar.
- Prueba nueva en `tests/imageLoading.test.ts`.
- Se mantienen las vistas previas ligeras de los fondos y su precarga, el límite de 1440 px para fondos móviles y las calibraciones.

---

## 1. Auditoría del renderer

Datos de `renderReport()` en la build de laboratorio, perfil 430×932 @3x:

| Parámetro | Valor |
| --- | --- |
| Renderer | Un solo `WebGLRenderer` persistente, transparente, dibujo bajo demanda, ACES |
| Pixel ratio efectivo | 2 (DPR 3 limitado a 2; presupuesto de 5,2 MP) |
| Canvas interno | 860×1864 (1,6 MP) |
| Antialiasing | MSAA 4× (`antialias: true`) |
| Draw calls | 10–14 en el carrusel, 3–4 en el ritual |
| Triángulos | ~19,5 k en el carrusel, ~6 k en el ritual |
| Programas de shader | 6 |
| Geometrías / texturas | 10 / 32 |
| Memoria estimada: búfer de dibujo | 61 MB (ancho × alto × 8 B × (1 + muestras)) |
| Memoria estimada: texturas | 77–131 MB (texturas de los GLB sin comprimir, con mipmaps) |
| Materiales | Los GLB como vienen; los procedurales con `MeshPhysicalMaterial` (clearcoat, sheen) |
| Iluminación | RoomEnvironment y softboxes mediante PMREM, dos `DirectionalLight` y un `PointLight` de acento |

Búfer de dibujo por pantalla con la configuración anterior:

| Pantalla | Canvas | Búfer |
| --- | --- | --- |
| 390×844 @2/@3 | 780×1688 | 50 MB |
| 430×932 @2/@3 | 860×1864 | 61 MB |
| Tableta 820×1180 @2 | 1640×2360 | 148 MB |
| Escritorio 1920×1080 | 1920×1080 | 79 MB |

**Conclusión de la auditoría.** La geometría y el número de draw calls son muy bajos, así que no son el problema. El coste que crece con el dispositivo es **por píxel**: número de píxeles × muestras MSAA × sombreado PBR. Por eso los parámetros con más impacto son el pixel ratio del canvas y el MSAA. El búfer de dibujo es además la partida de memoria más fácil de reducir sin tocar los recursos.

Solo `Stage.ts` depende del DPR. Posiciones, gizmos, raycasting y sombras CSS trabajan en píxeles CSS (ver § 6).

---

## Cómo se ha medido (léase antes de las tablas)

| Medio | Qué representa | Qué **no** representa |
| --- | --- | --- |
| **GPU real** (RTX 3070 Ti mediante ANGLE/D3D11, Chromium 160) | Tiempo real de GPU por fotograma, con `EXT_disjoint_timer_query_webgl2`. En los perfiles de teléfono la CPU va ralentizada 4× para acercarse a un móvil. | Una GPU móvil: una GPU de escritorio dibuja esta escena en ≤ 0,5 ms con cualquier DPR. |
| **SwiftShader** (WebGL rasterizado por CPU) | Proxy relativo del coste por píxel: escala con píxeles, MSAA y sombreado. | Los milisegundos de un iPhone, ni el comportamiento de una GPU por teselas (Apple), donde el MSAA cuesta mucho menos. |
| **Emulación de CPU 4×/6×** | Un hilo principal lento (montaje de Vue, layout). | La GPU de un móvil. |
| **WebKit de Playwright** | Comprobaciones funcionales. No tiene timer query. | Safari de iOS. |

**No se ha medido ningún iPhone ni iPad físico.** Ninguna cifra de este documento es de un dispositivo Apple. Para medirlo, ver el modo diagnóstico (§ 7.3).

Recorrido idéntico en cada ejecución (`tools/perf/render46.mjs`):

1. Carga y espera.
2. **Carrusel**: cuatro veces «Colección siguiente».
3. **Entrada**: «Descubrir ritual».
4. **Zonas**: End y Home.
5. **Vuelta**: «Colecciones».

Se miden los intervalos entre fotogramas (p95, p99, fotogramas por encima de 16,7 y 33,3 ms) y el tiempo de GPU por fotograma. Datos brutos: `scratchpad/p46/{dpr,materials,adaptive,final}.json`.

---

## 2. Comparativa de resoluciones (solo el canvas WebGL)

Mismos modelos, escenas y animaciones. Solo cambia el pixel ratio del canvas (`?dpr=`). Fondos, textos, botones y HTML conservan su resolución.

### 2.1 GPU real (RTX)

En los 26 perfiles y variantes, todas las fases dan **p95 de 16,7–16,8 ms** (60 fps) y una GPU media de 0,0–0,5 ms. En una GPU potente el DPR no cambia nada. Los pocos fotogramas largos aparecen en la entrada de la primera ejecución en frío (ver § 5) y no dependen del DPR.

### 2.2 SwiftShader: coste relativo por píxel

GPU media por fotograma en ms (proxy). Entre paréntesis, el p95 del intervalo:

| Perfil | DPR | Canvas | Búfer | Carrusel | Entrada | Zonas | Vuelta |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 430×932 @3 | actual (2) | 860×1864 | 61 MB | 91 (117) | 129 (150) | 94 (133) | 103 (117) |
| | 1,5 | 645×1398 | 34 MB | 61 (67) | 86 (83) | 47 (67) | 62 (67) |
| | 1,25 | 537×1165 | 24 MB | 51 (50) | 73 (67) | 40 (50) | 50 (50) |
| | 1 | 430×932 | 15 MB | 40 (33) | 56 (50) | 32 (50) | 38 (33) |
| 390×844 @3 | actual (2) | 780×1688 | 50 MB | 72 (83) | 105 (100) | 62 (100) | 76 (83) |
| | 1,5 | 585×1266 | 28 MB | 56 (50) | 76 (67) | 40 (50) | 52 (50) |
| | 1 | 390×844 | 13 MB | 37 (33) | 50 (50) | 28 (33) | 32 (17) |
| Tableta 820×1180 @2 | actual (2) | 1640×2360 | 148 MB | 167 (200) | 214 (283) | 251 (300) | 214 (233) |
| | **1,5** | 1230×1770 | **83 MB** | 114 (133) | 161 (183) | 162 (183) | 116 (133) |
| | 1 | 820×1180 | 37 MB | 67 (67) | 96 (83) | 55 (67) | 87 (83) |
| Escritorio 1920×1080 @1 | todas | 1920×1080 | 79 MB | sin cambios (DPR 1) | | | |

- Pasar de 2 a 1,5 recorta el coste por píxel un 30–50 % y el búfer de dibujo un 44 %.
- Los perfiles @2 y @3 coinciden porque el límite de 2 ya se aplicaba.

### 2.3 Calidad visual

Diferencia con DPR 2, medida sobre la etiqueta del producto en capturas de 430×932 @3. Se da el error medio (0–255) y el porcentaje de píxeles con más de 24 niveles de diferencia:

| DPR | Carrusel | Ingredientes |
| --- | --- | --- |
| 1,5 | 0,81 / 0,19 % | 0,67 / 0,22 % |
| 1,25 | 1,35 / 0,98 % | 0,84 / 0,38 % |
| 1 | 1,66 / 1,52 % | 1,01 / 0,61 % |
| Tableta 1,5 (frente a 2) | 0,27 / 0,04 % | 0,15 / 0,00 % |

Capturas en `docs/screenshots/phase-4.6/`:

- `dpr-carousel-430x932@3.png` y `dpr-ingredients-430x932@3.png`: de izquierda a derecha y de arriba abajo, DPR 2 · 1,5 · 1,25 · 1.
- `tablet-dpr2-vs-1.5.png`.

**Lectura:**

- A 1,25 y 1 el texto de la etiqueta («THE RITUAL OF AYURVEDA», «whipped body cream») se ve claramente borroso y con dientes. Eso cambia el aspecto del producto, así que se descarta.
- A 1,5 la pérdida es pequeña pero visible en el texto fino.
- En tableta a 1,5 es prácticamente imperceptible, porque el producto ocupa más píxeles CSS.

---

## 3. Resolución adaptativa

Implementada en `AdaptiveResolution` (`src/three/core/renderQuality.ts`):

| Elemento | Valor |
| --- | --- |
| Niveles | 2 → 1,75 → 1,5 |
| Ventana mínima | 90 fotogramas consecutivos de movimiento |
| Bajar un nivel | Más del 25 % de los fotogramas por encima de 25 ms |
| Subir un nivel | Menos del 5 % por encima de 25 ms, y 30 s desde el último cambio |
| Estabilización tras cada cambio | 8 s |
| Pausas | Se ignoran intervalos de más de 250 ms |
| Cuándo se aplica | Solo con la escena **quieta** (400 ms sin animación); nunca durante una transición |
| Dónde nunca actúa | Con movimiento reducido y en el marco del Scene Editor |

Medición en 430×932 @3, con el mismo recorrido con y sin adaptación:

| Escenario | Qué ocurrió |
| --- | --- |
| SwiftShader, CPU 1× (limitado por la GPU) | Solo bajó de 2 a 1,75 al final del recorrido. A ~10 fps tarda más de 9 s en reunir la ventana y luego espera la estabilización. No mejoró ninguna fase del recorrido medido. |
| GPU real, CPU 6× (limitado por la CPU; GPU 0,1 ms) | **Bajó de 2 a 1,75 y luego a 1,5 sin ninguna necesidad**: la lentitud venía del hilo principal, y bajar la resolución no la arregla. |

**Conclusión.** Con intervalos de fotograma no se sabe si el cuello de botella es la GPU, y Safari de iOS no expone timer queries. El sistema adaptativo sería lento para reaccionar cuando hace falta y se equivocaría cuando no hace falta. Además cambia la nitidez del producto de una visita a otra.

**Se recomienda un límite fijo por tipo de pantalla.** El código queda disponible y desactivado (`GRAPHICS.*.adaptive = false`), con pruebas, y se puede ensayar con `?adaptive=1`.

---

## 4. Antialiasing y materiales

SwiftShader, 430×932 @3. GPU media en ms; entre paréntesis, el búfer de dibujo:

| Variante | Carrusel | Entrada | Zonas | Vuelta |
| --- | --- | --- | --- | --- |
| DPR 2 + MSAA (actual) (61 MB) | 91 | 133 | 113 | 102 |
| DPR 2 sin MSAA (12 MB) | 57 | 90 | 50 | 69 |
| DPR 2, PBR ligero (sin clearcoat ni sheen) | 93 | 135 | 110 | 111 |
| DPR 1,5 + MSAA (34 MB) | 76 | 113 | 57 | 83 |
| DPR 1,5 sin MSAA (7 MB) | 46 | 72 | 32 | 44 |

En escritorio, quitar el MSAA da 97 → 53 ms en zonas (SwiftShader). En la RTX no hay diferencia en ningún caso.

**MSAA.** En SwiftShader es la palanca más grande, pero:

- **Visualmente se nota.** En `msaa-bordes-430x932@3.png` (de izquierda a derecha: DPR 2 con MSAA · DPR 2 sin MSAA · 1,5 con MSAA · 1,5 sin MSAA), sin MSAA aparecen escalones en el borde de la tapa y en la silueta del producto contiguo.
- **SwiftShader exagera su coste para iPhone.** Las GPU de Apple son de renderizado diferido por teselas: resuelven el MSAA dentro de la tesela y el sobrecoste es pequeño. El ahorro real en iOS sería sobre todo de memoria (el búfer pasa de 61 a 12 MB), no de tiempo.
- **Se mantiene activado.** Se puede probar en el teléfono con `?aa=0`.

**PBR.** El modo ligero (`?pbr=lite`) quita clearcoat y sheen en tiempo de ejecución:

- no cambia la imagen: 0,00 % de píxeles distintos (`pbr-completo-vs-lite-430x932@3.png`);
- no cambia el coste: 91 frente a 93 ms;
- motivo: los productos visibles usan los materiales de sus GLB, sin clearcoat ni sheen apreciables.

**No hay nada que ganar, así que no se elimina nada.** Reflejos, texturas, roughness, normal maps y clearcoat se mantienen. No se han modificado archivos GLB.

---

## 5. Fotograma lento al entrar en un ritual

Al pulsar «Descubrir ritual» hay dos costes distintos.

**1. La tarea del clic, en el hilo principal.** Mide 172 ms con la CPU ralentizada 4× y ~25 ms sin ralentizar:

| Parte | Tiempo (CPU 4×) |
| --- | --- |
| Montaje de Vue de la escena del ritual (script y microtareas) | ~68 ms |
| Layout | 79 ms |
| Estilos | 23 ms |

- El perfil sin ralentizar reparte el trabajo de Vue entre muchos componentes, **sin una función dominante**.
- No hay compilación de shaders: siguen siendo 6 programas antes y después.
- No hay subidas de texturas nuevas en ese fotograma.
- Reducirlo exigiría montar el ritual por partes, lo que cambia el orden de aparición. **No se ha tocado**, para no alterar la animación.

**2. Un tirón a mitad de la transición** (hacia el 20 % del recorrido). Dura ~150 ms y **solo aparece la primera vez en una sesión del navegador**.

- No depende del DPR: es igual con deviceScaleFactor 1 y 3.
- No es WebGL ni Vue.
- La traza muestra al proceso GPU de Chromium compilando pipelines de Skia Graphite (`RasterDecoderImpl::DoEndRasterCHROMIUM::Flush`, 49–141 ms) la primera vez que rasteriza el contenido nuevo.
- Es propio del motor. Safari compone de otra forma, así que no sabemos si en iOS ocurre igual.

**Corrección aplicada** (`src/experience/motionTiming.ts`, llamada desde `main.ts`): `gsap.ticker.lagSmoothing(100, 33)` en lugar del valor por defecto de GSAP, `(500, 33)`.

- Antes, un fotograma de 150 ms hacía avanzar la transición de golpe: el producto saltaba ~30 % de su recorrido.
- Ahora, cualquier fotograma de más de 100 ms avanza como uno de 33 ms: el movimiento se detiene un instante y continúa sin salto.
- Tres arranques en frío por variante, mayor avance de la transición en un fotograma:

| | Mayor avance en un fotograma |
| --- | --- |
| Antes | 0,305 – 0,321 |
| Después | 0,064 – 0,071 |

- **Curvas, duraciones y coreografía no cambian.** Solo se nota cuando un fotograma supera 100 ms (menos de 10 fps): ahí la animación se alarga en lugar de saltar.
- En la comparación final (RTX, CPU 4×), los fotogramas de más de 33 ms en la entrada bajan de 4 a 1 (390×844 @2, primera ejecución) y de 3 a 0 en escritorio. En la vuelta al carrusel de escritorio, de 2 a 0.
- Por esa misma regla, en SwiftShader (fotogramas de más de 100 ms en todo momento) la animación dura más en tiempo real. Por eso las cifras de SwiftShader no sirven para comparar el suavizado.
- Para comparar en el teléfono: `?lag=gsap` restaura el valor de GSAP (solo en desarrollo).

---

## 6. Compatibilidad con el Scene Editor

- **Solo `Stage.ts` usa el DPR**, para `setPixelRatio` y `setSize`. Posiciones, escala de modelos, gizmos, raycasting, sombras CSS, calibraciones de pedestal, coordenadas guardadas y composiciones por dispositivo trabajan en píxeles CSS.
- **Comprobado en el marco del editor** (`?scene-frame=1`). Con deviceScaleFactor 1 y 2, y 3 forzado a `?dpr=1`, el canvas cambia (1440×900 · 2880×1800 · 1440×900) y los rectángulos de todas las imágenes de la composición son idénticos.
- **En el marco del editor la resolución adaptativa está siempre apagada** (prueba unitaria y comprobación en navegador: `adaptive: null`). La composición se ve siempre estable.
- No se ha modificado ningún JSON de composición.

---

## 7. Validación

### 7.1 Antes y después (configuración final)

**Teléfonos y escritorio.** La configuración final no cambia su pixel ratio (siguen en 2), así que su resultado de GPU es el de la columna «actual» de § 2.

**Antes y después de todo el código de la fase 4.6, en la GPU real.** Mismo build; `?lag=gsap` reproduce el comportamiento anterior. Fotogramas de más de 33 ms por fase (carrusel / entrada / zonas / vuelta):

| Perfil | Antes | Después |
| --- | --- | --- |
| 390×844 @2 (primera ejecución, en frío) | 0 / 4 / 2 / 0 | 0 / 1 / 0 / 0 |
| 390×844 @3 | 0 / 1 / 0 / 0 | 0 / 1 / 0 / 0 |
| 430×932 @2 | 0 / 1 / 0 / 0 | 0 / 1 / 0 / 0 |
| 430×932 @3 | 0 / 2 / 0 / 0 | 0 / 1 / 0 / 0 |
| Tableta 820×1180 @2 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| Escritorio 1920×1080 | 0 / 3 / 0 / 2 | 0 / 0 / 0 / 0 |

- p95 en todas las fases: 16,7–16,8 ms antes y después.
- p99: entrada en 390 @2 de 83,4 a 16,8 ms; escritorio de 66,7 a 16,8 ms.

**Tableta (cambio de 2 a 1,5).**

| | Antes | Después |
| --- | --- | --- |
| Canvas | 1640×2360 | 1230×1770 |
| Búfer de dibujo | 148 MB | 83 MB |
| Coste por píxel (SwiftShader, zonas) | 251 ms | 162 ms (−35 %) |
| Coste por píxel (SwiftShader, carrusel) | 167 ms | 114 ms (−32 %) |
| Diferencia visual | — | 0,04 % de píxeles |

**Memoria GPU estimada** (texturas de 77–131 MB en ambos casos):

| Pantalla | Búfer de dibujo |
| --- | --- |
| 390×844 | 50 MB (sin cambios) |
| 430×932 | 61 MB (sin cambios) |
| Tableta | 148 → **83 MB** |
| Escritorio | 79 MB (sin cambios) |

### 7.2 Comprobaciones

| Prueba | Resultado |
| --- | --- |
| `vue-tsc -b` | sin errores |
| `eslint .` | sin errores |
| Prettier (`src`, `tests` y herramientas nuevas) | todo formateado salvo `src/data/experiences/sakura.ts`, que ya venía así y no se ha tocado |
| Vitest | **482/482** (28 archivos). `tests/renderQuality.test.ts` tiene 14 pruebas: pixel ratio, clases de pantalla, decisiones de `GRAPHICS`, parámetros de laboratorio, resolución adaptativa, estadísticas y suavizado de GSAP. |
| `npm run build` | correcto; `index` 1423 KB (311 KB gzip) |
| Código de laboratorio en `dist` | **0** fragmentos (`RenderDiagnostics`, `renderReport`, `__rituals3d`, `__ritualTransition`, `parseRenderLab`) |
| `npm run optimize:sizes -- --check` | al día |
| `npm run optimize:images -- --dry-run` | 39 fondos personalizados protegidos; nada modificado |
| Playwright, build de producción (390×844 @3, 430×932 @3, tableta, escritorio y movimiento reducido) | recorrido completo con **0 errores**. Canvas: 780×1688, 860×1864, **1230×1770**, 1920×1080 y 860×1864. `?diag=1&dpr=1` se ignora en producción. |
| Playwright, marco del Scene Editor | posiciones idénticas con cualquier DPR; sin resolución adaptativa |
| WebKit (Playwright) | La build de laboratorio arrancó en una sesión anterior de esta fase (informa «Apple GPU», sin timer query). **En la comprobación final del panel de diagnóstico la navegación de WebKit no llegó a cargar** (tiempo de espera agotado; el ejecutable WebKit disponible no coincide con la versión de Playwright). El panel no se ha verificado en WebKit. |

### 7.3 Modo diagnóstico (solo desarrollo, también desde el teléfono)

1. `npm run dev -- --host`.
2. En el teléfono, en la misma red: `http://<IP-del-PC>:5173/?diag=1`.
3. El panel (abajo a la izquierda, respeta el safe area) muestra:
   - DPR del dispositivo y pixel ratio efectivo;
   - tamaño CSS y del canvas;
   - MSAA y muestras; PBR; resolución adaptativa;
   - fotogramas (media, p50, p95, p99, más de 16,7 y de 33,3 ms);
   - tiempo de CPU de `render()`;
   - draw calls, triángulos, shaders;
   - memoria estimada.
4. «Reiniciar» pone las estadísticas a cero antes de una prueba. «×» o «diag» lo pliega.

Parámetros para comparar en el propio iPhone (solo en desarrollo o en builds con `VITE_RENDER_LAB=1`):

| Parámetro | Efecto |
| --- | --- |
| `?dpr=actual \| 2 \| 1.5 \| 1.25 \| 1` | límite del pixel ratio del canvas |
| `?aa=0` | sin MSAA |
| `?pbr=lite` | sin clearcoat ni sheen |
| `?adaptive=1` | resolución adaptativa |
| `?lag=gsap` | suavizado de GSAP por defecto |

Se pueden combinar: `?diag=1&dpr=1.5&aa=0`.

En producción (`npm run build`) todo esto desaparece del bundle.

**Prueba recomendada en un iPhone real.** Con `?diag=1`, hacer el recorrido carrusel → ritual → zonas → vuelta con `dpr=actual` y luego con `dpr=1.5`.

- Si con `actual` el p95 supera 16,7 ms y con 1,5 baja, la GPU es el límite. En ese caso, cambiar `GRAPHICS.phone.maxPixelRatio` a 1,5 en `src/three/core/graphics.ts` (coste visual en § 2.3).
- Si no mejora, el límite es el hilo principal y la resolución no es la palanca.

---

## 8. Configuración gráfica recomendada (aplicada)

`src/three/core/graphics.ts`:

```ts
phone:   { maxPixelRatio: 2,   adaptive: false }
tablet:  { maxPixelRatio: 1.5, adaptive: false }
desktop: { maxPixelRatio: 2,   adaptive: false }
antialias: true            // MSAA 4×
// presupuesto de 5,2 MP por canvas; PBR y materiales de los GLB intactos
// gsap.ticker.lagSmoothing(100, 33)
```

Razonamiento:

- **Se elige un límite fijo, no adaptativo**: es estable, predecible, no cambia la nitidez durante la visita y no se equivoca cuando la lentitud es de CPU.
- **Teléfonos a 2**: no hay medición en un iPhone que justifique perder nitidez en la etiqueta. El cambio a 1,5 está medido, documentado y se puede probar en el teléfono en segundos.
- **Tableta a 1,5**: ahorra un 44 % de píxeles y 65 MB de búfer, con una pérdida visual inapreciable.

---

## Archivos

**Nuevos:**

| Archivo | Contenido |
| --- | --- |
| `src/three/core/renderQuality.ts` | pixel ratio, parámetros de laboratorio, `AdaptiveResolution` |
| `src/three/core/graphics.ts` | configuración por tipo de pantalla |
| `src/three/core/frameStats.ts` | estadísticas de fotogramas |
| `src/three/core/renderReport.ts` | informe del renderer (solo laboratorio) |
| `src/dev/RenderDiagnostics.vue` | panel de diagnóstico (solo laboratorio) |
| `src/experience/motionTiming.ts` | suavizado de saltos de GSAP |
| `src/renderLab.d.ts` | declaración de `__RENDER_LAB__` |
| `tests/renderQuality.test.ts` | pruebas de la fase |
| `tools/perf/render46.mjs` | herramienta de medición |
| `docs/screenshots/phase-4.6/*.png` | capturas comparativas |

**Modificados:**

| Archivo | Cambio |
| --- | --- |
| `src/three/core/Stage.ts` | configuración por pantalla, estadísticas, adaptativo y MSAA configurable |
| `src/components/experience/ExperienceStage.vue` | panel y API de laboratorio, solo en desarrollo |
| `src/three/ritual/RitualDirector.ts` | registro de la transición, solo en laboratorio |
| `src/main.ts` | `configureMotionTiming` |
| `vite.config.ts`, `vitest.config.ts` | constante `__RENDER_LAB__` |
| `tools/image-sizes.mjs`, `src/data/imageSizes.json`, `tools/image-sizes-registry.json`, `tests/imageLoading.test.ts` | cierre de la fase 4.5.1 |

**Sin cambios:** GLB, composiciones JSON, fondos y sus originales, animaciones, decoración y KTX2. La fase 4.7 no se ha empezado.
