# Auditoría de rendimiento — Fase 4 (referencia inicial)

Fecha: 8 de diciembre de 2026. Build de producción servido con `vite preview` (puerto 4173), estado
actual del repositorio sin commits nuevos. **No se ha modificado ningún archivo de producción**: solo
se han añadido herramientas de diagnóstico en `tools/perf/` (fuera del bundle) y este informe.

> **Fase 4.1 (8 de diciembre de 2026).** Las secciones 1–11 son la referencia inicial y no se han
> reescrito. Los cambios de la fase 4.1 y la nueva medición de Lighthouse están en la
> [sección 12](#12-fase-41-carga-progresiva-y-carrusel-móvil-de-tres-productos).
>
> **Referencia previa a la fase 4.2 (9 de diciembre de 2026).** Tras el fondo fotográfico de la
> zona de ingredientes, la referencia vigente es la de la
> [sección 13](#13-referencia-previa-a-la-fase-42-fondo-de-ingredientes).
>
> **Fase 4.2 (materiales, shaders, GLB progresivos y texturas compartidas):** cambios y
> resultados en [PERFORMANCE-PHASE-4.2.md](PERFORMANCE-PHASE-4.2.md).
>
> **Fase 4.3 (parallax, animaciones ambientales, transiciones y recálculos de estilo):** cambios y
> resultados en [PERFORMANCE-PHASE-4.3.md](PERFORMANCE-PHASE-4.3.md).
>
> **Fase 4.3.1 (transiciones entre colecciones del carrusel):** cambios y resultados en
> [PERFORMANCE-PHASE-4.3.1.md](PERFORMANCE-PHASE-4.3.1.md).
>
> **Fase 4.4 (texturas KTX2 de los GLB, piloto Ayurveda y Amsterdam):** resultados y recomendación
> en [PERFORMANCE-PHASE-4.4.md](PERFORMANCE-PHASE-4.4.md). Producción sigue con los GLB originales.

> **Cómo leer este documento.** Cada dato lleva una etiqueta:
>
> - **[Medido]** — obtenido en esta auditoría, con la herramienta y el perfil indicados.
> - **[Estimado]** — calculado a partir de datos medidos (fórmula indicada) o de experiencia con
>   hardware similar. Hay que confirmarlo en un teléfono físico.
>
> **No se ha usado ningún teléfono físico.** «Emulación móvil» significa Chromium en el PC de
> desarrollo con viewport de 390 × 844, DPR 3, táctil y CPU ralentizada 4×. La GPU sigue siendo la
> del PC (NVIDIA RTX 3070 Ti), así que **la emulación no reproduce el coste gráfico de un móvil**.
> Solo es representativa del trabajo de CPU del hilo principal.

---

## 1. Resumen ejecutivo

La lentitud en móvil tiene tres causas principales, por orden de impacto:

1. **Se descargan y procesan los ocho GLB al abrir la web** [Medido]. Son 8,6 MB, el 94 % del peso
   de la página. Cada modelo se decodifica, se compila y sus texturas se suben a la GPU durante el
   arranque. Esto produce el **Total Blocking Time de 2,7 s** en Lighthouse móvil, que es lo que
   hunde la puntuación (71). Sobre la referencia anterior de unos 66: el entorno era otro y
   Lighthouse varía entre máquinas.
2. **Las texturas de los productos son PNG sin comprimir en GPU** [Medido + Estimado]:
   - las etiquetas miden 1500 × 1500 y ocupan unos 12 MB de VRAM cada una con mipmaps;
   - el total estimado para los ocho modelos es de **unos 159 MB de memoria gráfica**, excesivo para
     un móvil;
   - además hay texturas idénticas repetidas entre modelos, y dentro de Amsterdam Collection.
3. **El parallax y las transiciones de zona recalculan estilos de todo el árbol decorativo en cada
   fotograma** [Medido]:
   - las variables CSS `--px/--py/--slide` se escriben en el contenedor y obligan a recalcular los 70
     elementos de las zonas 3 y 4;
   - las animaciones ambientales usan `var()` en los keyframes, así que se ejecutan en el hilo
     principal y no en el compositor;
   - en emulación móvil, la transición de la zona 2 a la 3 dedica 1,2 s de cada 2,6 s a recalcular
     estilos, con percentil 95 de 16,7 ms.

Además, en móvil el canvas WebGL se dibuja a 780 × 1688 con MSAA 4× y material
`MeshPhysicalMaterial` con clearcoat. Con una GPU móvil esto probablemente es el factor dominante
durante las animaciones del carrusel [Estimado; requiere dispositivo físico].

Lo que ya funciona bien [Medido]:

- **Renderizado bajo demanda**: 0 fotogramas WebGL en reposo, tanto en el carrusel como en las zonas
  con parallax.
- **Pestaña oculta**: las animaciones se pausan y el parallax vuelve al reposo.
- **Sin fugas** tras tres ciclos de entrar en Ayurveda y volver a Colecciones.
- **Los recursos interiores de Ayurveda no se descargan en la carga inicial.**
- **CLS de 0,008.**
- **LCP inferior a 0,8 s.**

---

## 2. Metodología y entorno

| Elemento   | Valor                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Equipo     | Windows 11, 16 hilos de CPU, NVIDIA RTX 3070 Ti (ANGLE D3D11), pantalla de 240 Hz                                                                                                                                                          |
| Navegador  | Chromium 1255 de Playwright (Lighthouse y Playwright MCP)                                                                                                                                                                                  |
| Servidor   | `vite preview` sobre `dist/` (build de producción), sin compresión gzip                                                                                                                                                                    |
| Lighthouse | 13.x, solo categoría Performance, 3 pasadas por perfil, valores en mediana. Móvil: preset por defecto (Moto G Power, CPU 4×, 4G lento simulado). Escritorio: preset desktop                                                                |
| Escenarios | `tools/perf/scenario.js` (Playwright MCP) con `tools/perf/probe.js` inyectado                                                                                                                                                              |
| Sonda      | Envuelve el contexto WebGL: draw calls, triángulos, subidas de texturas y enlazado de shaders. Registra intervalos de `requestAnimationFrame` y long tasks. Lee las métricas de CPU de Chrome DevTools Protocol (`Performance.getMetrics`) |
| GLB        | `tools/perf/inspect-glb.mjs`: lectura binaria, sin escribir. Hash SHA-1 de los ocho archivos antes y después: idénticos                                                                                                                    |

**Limitaciones importantes**:

- La pantalla es de 240 Hz, así que los FPS medidos en escritorio son el límite de vsync (unos 235)
  y no la capacidad de la aplicación. Por eso se dan también los **costes por fotograma** y los
  **milisegundos de estilo y script por segundo**.
- El ralentizado de CPU 4× afecta al hilo principal, no a la GPU.
- Lighthouse en móvil usa throttling simulado (Lantern): el TBT es una proyección de las tareas
  medidas.

---

## 3. Lighthouse (build de producción, mediana de 3 pasadas) [Medido]

Informes originales en `tools/perf/lighthouse/` (`mobile-run1..3` y `desktop-run1..3`, en `.html` y
`.json`) y resumen en `tools/perf/lighthouse/summary.json`.

| Métrica                    | Móvil (mediana) | Pasadas               | Escritorio (mediana) | Pasadas            |
| -------------------------- | --------------- | --------------------- | -------------------- | ------------------ |
| **Performance**            | **71**          | 71 · 71 · 71          | **75**               | 75 · 75 · 75       |
| First Contentful Paint     | 0,75 s          | 0,75 · 0,75 · 0,75    | 0,20 s               | 0,20 · 0,20 · 0,20 |
| Largest Contentful Paint   | 0,75 s          | 0,75 · 0,75 · 0,75    | 0,20 s               | 0,20 · 0,20 · 0,20 |
| Speed Index                | 2,61 s          | 2,61 · 2,63 · 2,60    | 0,84 s               | 0,83 · 0,84 · 0,85 |
| **Total Blocking Time**    | **2,72 s**      | 2,80 · 2,72 · 2,50    | **667 ms**           | 668 · 667 · 660    |
| Cumulative Layout Shift    | 0,008           | 0,008 · 0,009 · 0,008 | 0,005                | 0,005 ×3           |
| Transferencia total        | 8,9 MB          | 9 112 085 B           | 9,1 MB               | 9 328 039 B        |
| Ejecución de JavaScript    | 3,88 s          | 4,02 · 3,88 · 3,67    | 0,98 s               | 0,99 · 0,98 · 0,99 |
| Trabajo del hilo principal | 4,53 s          |                       | 1,15 s               |                    |

**Desglose (pasada mediana móvil)**:

- **Evaluación de script: 3,89 s**, casi todo en `index-*.js`. El parseo y la compilación del
  JavaScript son solo 3 ms: el coste es lo que ejecuta el código (Three.js), no su descarga.
- Long tasks: 1444 ms, 804 ms y 625 ms, las tres en `index-*.js`.

**Principales oportunidades que señala Lighthouse**:

- **Peso total de 8,9 MB**: los ocho GLB suman 8,4 MB transferidos. En orden: Amsterdam 2,3 MB,
  Hammam 1,6, Ayurveda 1,3, Mehr 0,9, Karma 0,9, Yozakura 0,5, Jing 0,5 y Sakura 0,5.
- **JavaScript sin usar**: 88 KiB.
- **Imágenes** (solo escritorio): 31 KiB de ahorro posible.

**El TBT pesa el 30 % de la nota y es el problema.** FCP, LCP y CLS ya están en verde.

---

## 4. Carga inicial [Medido]

Orden real de las peticiones, desde la apertura hasta tener el carrusel interactivo, en escritorio
(en emulación móvil es igual, con las variantes `portrait`):

1. `index.html` (1,2 KB), `index-*.css` (7,4 KB) y **`index-*.js` (253 KB gzip, 928 KB sin
   comprimir, un solo chunk)**.
2. Fotografía del carrusel activo `ayurveda-1920.webp` (132 KB, prioridad alta) y del vecino
   `yozakura-1920.webp` (162 KB, diferido tras la primera).
3. **Seis fuentes WOFF2** (unos 148 KB):
   - Cormorant 400, 500, 600 y 400 itálica;
   - EB Garamond 400;
   - Geist variable.
4. **Los ocho GLB, uno tras otro**, ordenados por cercanía al producto activo: Ayurveda, Yozakura,
   Mehr, Sakura, Karma, Jing, Amsterdam y Hammam. En total 8,6 MB. Cada uno genera entre 3 y 9
   peticiones `blob:` para decodificar sus texturas PNG.

**Hallazgos**:

| Comprobación                                                | Resultado                                                                                                                                           |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Se cargan los ocho GLB al inicio?                          | **Sí** (`ProductCarousel.load()`): todos, uno por fotograma, aunque solo se ven 1–3 productos                                                       |
| Prioridad                                                   | Las fotos y las fuentes van primero (correcto). Los GLB son `fetch` sin prioridad explícita                                                         |
| Decodificación de texturas                                  | `createImageBitmap` fuera del hilo principal (bien), pero el PNG de 1500² sigue costando y ocupa memoria RGBA                                       |
| Subida a la GPU                                             | `renderer.compile()` tras cada modelo. Las texturas suben en el primer render: unos 77 ms de `upload` en el perfil a 4×                             |
| Compilación de materiales                                   | 20 programas y 40 shaders, 82 ms de enlazado medido con la GPU de escritorio (en móvil, varias veces más [Estimado])                                |
| Entorno PMREM (`RoomEnvironment`)                           | Generado en tiempo real al arrancar: unos 100 ms de CPU en el perfil a 4×                                                                           |
| Fotografías del carrusel                                    | Activa y vecina, con prioridad y diferido correctos. Las demás colecciones no tienen foto                                                           |
| Escenarios interiores, ingredientes, decoración de Ayurveda | **No se descargan en la carga inicial**: se piden al entrar en Ayurveda                                                                             |
| Fuentes                                                     | 6 archivos al inicio. La itálica de Cormorant y el peso 600 podrían no hacer falta para la primera vista (pendiente de confirmar)                   |
| Bundle JS                                                   | 928 KB sin comprimir. Por código fuente: three (núcleo) unos 2,1 MB, addons 171 KB, Vue 430 KB, GSAP 233 KB, app 293 KB. El editor no está incluido |
| Tiempo hasta el botón visible                               | 150 ms en escritorio y 613 ms en emulación móvil                                                                                                    |

**Perfil de CPU de la carga en emulación móvil (CPU 4×, 9 s)**, en tiempo inclusivo:

| Actividad                                       | Tiempo |
| ----------------------------------------------- | ------ |
| `render` (primer dibujo con shaders y texturas) | 327 ms |
| `handleResize`                                  | 112 ms |
| `fromScene` (PMREM)                             | 99 ms  |
| `load` (GLTFLoader)                             | 86 ms  |
| `upload` de texturas                            | 77 ms  |
| `compile`                                       | 37 ms  |

Long tasks en emulación: 426 ms la más larga, 509 ms en total. Con la GPU de un teléfono, la parte de
shaders y texturas aumentaría claramente [Estimado].

---

## 5. Three.js y WebGL

### Configuración actual (`src/three/core/Stage.ts`) [Medido en el código y en ejecución]

| Aspecto                    | Estado                                                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renderer                   | `WebGLRenderer` WebGL2, `alpha: true`, `antialias: true`, `powerPreference: 'high-performance'`, tone mapping ACES, sRGB                                              |
| Pixel ratio                | `min(devicePixelRatio, 2, √(5,2 Mpx / píxeles CSS))`, con mínimo 1. **Fijo: no se adapta al rendimiento**                                                             |
| Resolución real del canvas | Escritorio DPR 1: **1440 × 900**. Escritorio DPR 2: **2880 × 1800**. Emulación móvil DPR 3: **780 × 1688**                                                            |
| Antialiasing               | MSAA con **4 muestras** en todos los perfiles                                                                                                                         |
| Canvas                     | A pantalla completa y transparente sobre la fotografía: el compositor mezcla toda la superficie                                                                       |
| Iluminación                | `studioLighting`: luces direccionales y de relleno, más entorno PMREM de `RoomEnvironment` generado en tiempo real                                                    |
| Materiales                 | GLB: `MeshPhysicalMaterial` (KHR_materials_clearcoat) en los tres materiales de cada modelo. Amsterdam tiene uno sin clearcoat, de doble cara. Se clonan al adoptarse |
| Environment map            | Un único PMREM compartido (`scene.environment`), bien liberado en `dispose`                                                                                           |
| Compilación de shaders     | `renderer.compile()` síncrono tras cada modelo. **No se usa `compileAsync`** (KHR_parallel_shader_compile)                                                            |
| Transparencias             | Halo (`glowMaterial`, aditivo y sin escritura de profundidad). La etiqueta procedural es transparente, pero no se usa con GLB                                         |
| Renderizado bajo demanda   | **Funciona**: `requestRender()` con callbacks que piden fotograma solo mientras animan                                                                                |
| Liberación                 | `dispose` del entorno, las texturas, la geometría y el renderer. Al volver a Colecciones el canvas se conserva (es persistente), sin fugas medidas                    |

### Coste por fotograma [Medido con la sonda]

| Situación                      | Escritorio: draw calls / triángulos por fotograma GL (máx.) | Emulación móvil: draw calls / triángulos | Fotogramas GL                   |
| ------------------------------ | ----------------------------------------------------------- | ---------------------------------------- | ------------------------------- |
| Carrusel en reposo (5 s)       | 0                                                           | 0                                        | **0**                           |
| Cambio de colección            | 25 / 44 312 (28 / 49 600)                                   | 10 / 18 051 (11 / 20 944)                | 344 en 4,8 s / 281              |
| Zonas 1→4 (producto)           | 3–4 / 6 010                                                 | 3–4 / 6 010                              | 181–229 por transición          |
| Zona 4 en reposo con animación | 0                                                           | 0                                        | **0** (las animaciones son DOM) |
| Parallax con cursor            | 0                                                           | n/a (no hay ratón)                       | **0**                           |
| Pico en la carga (compilación) | 80 draw calls en un fotograma                               | 80                                       |                                 |

**Conclusiones**:

- **El carrusel y el parallax no se diferencian en WebGL**: el parallax es 100 % DOM/CSS y no pide
  fotogramas al renderer.
- En escritorio, durante el carrusel se dibujan **los ocho modelos** (25 draw calls = 8 × 3
  primitivas más el halo), aunque solo se vean 3–5.
- La geometría es ligera (6 000 triángulos por producto). **El coste gráfico está en los píxeles**:
  resolución × MSAA × shader físico con clearcoat, más el canvas transparente a pantalla completa.
  **No está en los triángulos.**

### Memoria gráfica

| Concepto                                                                  | Cifra                                              | Tipo                                                                                                       |
| ------------------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Texturas de los 8 GLB (RGBA8 + mipmaps, sin duplicados internos)          | **≈ 159 MB**                                       | Estimado (dimensiones medidas × 4 B × 4/3)                                                                 |
| Bytes subidos con `texImage2D` en la carga (escritorio)                   | 213 MB                                             | Medido. Incluye los render targets del PMREM y las reasignaciones; es un contador, no la memoria residente |
| Framebuffer en emulación móvil (780 × 1688, MSAA 4×, color y profundidad) | ≈ 42 MB                                            | Estimado                                                                                                   |
| Framebuffer en escritorio 1440 × 900                                      | ≈ 41 MB                                            | Estimado                                                                                                   |
| Imágenes decodificadas en la zona 3 (DOM)                                 | **67 MB** en escritorio y 48 MB en emulación móvil | Medido (`naturalWidth × naturalHeight × 4`)                                                                |
| Heap de JavaScript                                                        | 6–11 MB                                            | Medido                                                                                                     |

---

## 6. Los ocho modelos GLB [Medido con `tools/perf/inspect-glb.mjs`]

Todos se exportaron con Blender (glTF I/O 5.3.43). Ninguno usa compresión de geometría ni de texturas.
Todas las texturas son PNG embebidas.

| Modelo                     | Archivo     | Vértices | Triángulos | Mallas / primitivas | Materiales | Texturas (imágenes) | Peso imágenes | VRAM texturas* | Geometría |
| -------------------------- | ----------- | -------- | ---------- | ------------------- | ---------- | ------------------- | ------------- | -------------- | --------- |
| Ayurveda                   | 1,30 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 6 (6)               | 1,13 MB       | 20,5 MB        | 163 KB    |
| Sakura                     | 0,48 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 3 (3)               | 0,31 MB       | 14,8 MB        | 163 KB    |
| Yozakura (`yozkura-final`) | 0,49 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 3 (3)               | 0,33 MB       | 14,8 MB        | 163 KB    |
| Mehr                       | 0,90 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 7 (6)               | 0,73 MB       | 20,5 MB        | 163 KB    |
| Karma                      | 0,89 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 7 (6)               | 0,73 MB       | 20,5 MB        | 163 KB    |
| Jing                       | 0,49 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 3 (3)               | 0,32 MB       | 14,8 MB        | 163 KB    |
| Hammam                     | 1,68 MB     | 3 395    | 6 008      | 2 / 3               | 3          | 6 (6)               | 1,51 MB       | 20,5 MB        | 163 KB    |
| Amsterdam Collection       | 2,38 MB     | 4 521    | 7 540      | 3 / 5               | 5          | 9 (9)               | 2,17 MB       | 32,4 MB        | 208 KB    |
| **Total**                  | **8,61 MB** |          | **50 600** |                     |            |                     | **7,23 MB**   | **≈ 159 MB**   | 1,35 MB   |

\* VRAM: estimación sin comprimir (RGBA8 con mipmaps) de las imágenes únicas de cada archivo.

### Texturas por modelo (resolución, peso y uso)

- **Etiqueta**: 1500 × 1500 PNG en los ocho (90–121 KB en disco, **≈ 12 MB de VRAM cada una**). No
  es potencia de dos. Es la textura que más memoria ocupa del proyecto: **≈ 96 MB** sumando las ocho.
- **Tapa** (`lid`), 1024 × 512 PNG, cada una ≈ 2,8 MB de VRAM:
  - color base de 222–517 KB;
  - metal/rugosidad de 187–373 KB;
  - normal de 182–523 KB.

  Sakura, Yozakura y Jing solo tienen el color base.

- **Cuerpo**: tiras de degradado de 8 × 1024 (≈ 1 KB, despreciables).
- **Amsterdam**: material `Material` de 1500 × 1500 (840 KB) de doble cara y sin clearcoat.

### Texturas duplicadas (hash SHA-1 idéntico)

| Contenido                                | Aparece en                        | Copias redundantes        |
| ---------------------------------------- | --------------------------------- | ------------------------- |
| Tapa normal 1024 × 512 (182 KB)          | Amsterdam ×2, Karma, Mehr         | 3 (≈ 8,4 MB VRAM, 546 KB) |
| Tapa color 1024 × 512 (248 KB)           | Amsterdam ×2, Karma, Mehr         | 3 (≈ 8,4 MB VRAM, 744 KB) |
| Tapa metal/rugosidad 1024 × 512 (187 KB) | Amsterdam ×2, Karma, Mehr         | 3 (≈ 8,4 MB VRAM, 561 KB) |
| Tapa color 1024 × 512 (222 KB)           | Jing, Sakura, Yozakura            | 2 (≈ 5,6 MB VRAM, 444 KB) |
| Degradado 8 × 1024                       | Amsterdam, Jing, Sakura, Yozakura | despreciable              |

- **Dentro de Amsterdam**, `lid.001` y `lid.003` repiten las tres texturas: son 618 KB del archivo
  que sobran.
- **Entre modelos**, en total sobran unos 2,3 MB de descarga y unos 31 MB de VRAM [Estimado]. La
  causa es que cada GLB es independiente y Three.js crea texturas separadas.

### Materiales

- No hay materiales sin usar: todos los materiales declarados están asignados.
- El clearcoat está en los tres materiales de cada producto, cuerpo y etiqueta incluidos. Es el
  shader más caro de Three.js. Valorar visualmente si la etiqueta lo necesita es una decisión
  artística: **no se propone cambiarlo sin tu aprobación**.

### Posibilidades de compresión (sobre copias, nunca sobre los originales)

| Técnica                                                                                               | Aplica a        | Beneficio                                                                                                                                    | Pérdida visual                                                                                    |
| ----------------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **KTX2 / Basis Universal** (UASTC para etiqueta y normal, ETC1S o UASTC para color y metal/rugosidad) | Texturas        | **VRAM de unos 159 MB a unos 35–45 MB** [Estimado: 1 B/px en UASTC y 0,5 B/px en ETC1S]. Sin decodificar PNG; subida a la GPU casi inmediata | Baja con UASTC (etiqueta y normal). Media con ETC1S en degradados suaves: hay que revisarlo a ojo |
| Deduplicación (`gltf-transform dedup`)                                                                | Amsterdam       | −618 KB y −8 MB de VRAM                                                                                                                      | Ninguna                                                                                           |
| Texturas compartidas entre modelos                                                                    | Tapas repetidas | ≈ −31 MB de VRAM y −2,3 MB de descarga (externalizarlas o reutilizarlas en caché por hash)                                                   | Ninguna                                                                                           |
| Etiqueta a 1024 × 1024 o 2048 × 2048 POT                                                              | Etiquetas       | 1024²: −57 % VRAM. Pero la etiqueta se ve grande en el producto activo                                                                       | **Media en 1024** (texto fino de la etiqueta). Hay que validarla en el carrusel a 1920 px         |
| Meshopt / Draco                                                                                       | Geometría       | Solo unos 100–150 KB por modelo (≈ 1 MB en total); Meshopt decodifica más rápido que Draco                                                   | Ninguna (cuantización configurable)                                                               |
| WebP dentro del GLB (`EXT_texture_webp`)                                                              | Texturas        | Descarga de unos 7,2 MB a unos 2 MB [Estimado], **pero no reduce la VRAM**                                                                   | Baja                                                                                              |

**Mayor beneficio con menor pérdida**: deduplicar, compartir las texturas repetidas y pasar a KTX2
UASTC las etiquetas y las normales, con ETC1S en el resto tras revisarlo a ojo. Así se reducen a la
vez la descarga, la memoria y el tiempo de subida a la GPU.

---

## 7. Parallax de Ayurveda, zonas 3 y 4 [Medido]

| Aspecto                                                | Escritorio (1440 × 900)                                                                                                     | Emulación móvil (390 × 844)           |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Elementos decorativos en el DOM (zonas 3 y 4 a la vez) | **70**, 39 visibles en la zona 3                                                                                            | 28, 17 visibles                       |
| Animaciones CSS (pétalos)                              | 46 (23 en marcha; las de la zona oculta, en pausa)                                                                          | 20 (10 en marcha)                     |
| `will-change: transform`                               | **70 capas de composición**                                                                                                 | 28                                    |
| Desenfoques (`filter: blur`) en la decoración          | 0 activos. El fondo de escena sí usa `blur()` estático                                                                      | 0                                     |
| `mix-blend-mode: multiply`                             | En las sombras de contacto de los objetos apoyados                                                                          | Igual                                 |
| Controladores                                          | Un listener `pointermove` y un tick de GSAP solo mientras el parallax se asienta; GSAP para las transiciones                | Sin parallax de cursor (no hay ratón) |
| Reactividad de Vue                                     | Ninguna por fotograma: se escriben variables CSS directamente                                                               | Igual                                 |
| Imágenes decodificadas                                 | 67 MB                                                                                                                       | 48 MB                                 |
| Pestaña oculta                                         | 0 animaciones en marcha y parallax en reposo                                                                                | Igual                                 |
| Al volver a Colecciones                                | 0 elementos decorativos y 0 animaciones. Tres ciclos sin fugas: nodos 166 → 166 → 166, listeners 32, heap +0,2 MB por ciclo | Igual                                 |

### Coste medido (métricas del Chrome DevTools Protocol)

| Escenario                                   | Perfil          | Duración | Script | **Estilo**   | Recálculos | Por fotograma (estilo) |
| ------------------------------------------- | --------------- | -------- | ------ | ------------ | ---------- | ---------------------- |
| Zona 4 en reposo (solo animación ambiental) | Escritorio      | 5 s      | 10 ms  | 283 ms       | 1 203      | 0,24 ms                |
| Zona 4 en reposo (solo animación ambiental) | Emulación móvil | 5 s      | 62 ms  | 870 ms       | 1 203      | 0,72 ms                |
| Parallax con cursor, zona 4                 | Escritorio      | ≈ 7 s    | 57 ms  | **4 335 ms** | 1 507      | **2,9 ms**             |
| Parallax con cursor, zona 3                 | Escritorio      | ≈ 5,5 s  | 32 ms  | **3 270 ms** | 1 143      | **2,9 ms**             |
| Transición zona 2→3                         | Escritorio      | 2,6 s    | 126 ms | 869 ms       | 962        | 0,9 ms                 |
| Transición zona 2→3                         | Emulación móvil | 2,6 s    | 273 ms | **1 212 ms** | 476        | 2,5 ms (p95 16,7 ms)   |
| Transición zona 3→4                         | Escritorio      | 2,6 s    | 106 ms | 1 318 ms     | 1 013      | 1,3 ms                 |

**Causas, con evidencias en el código**:

1. `ParallaxScene.vue`: el `transform` de cada `.decor` es un `calc()` que depende de las variables
   `--px`, `--py`, `--pxs`, `--pys` y `--slide`. `usePointerParallax` las escribe **en el
   contenedor**. Al cambiar una variable heredada, Chrome invalida el estilo de **todos los
   descendientes**: unos 70 elementos con sus hijos, más de 300 nodos. Esto ocurre en cada
   fotograma del parallax y de la transición entre zonas.
2. `@keyframes decor-drift` usa `var(--dx)`, `var(--dy)` y `var(--dr)`. Los keyframes con variables
   no pueden ir al compositor: **se recalcula el estilo en cada fotograma** (1 203 recálculos en 5 s,
   uno por fotograma) aunque nadie interactúe.
3. Las zonas 3 y 4 se montan a la vez, con 70 capas `will-change`. La zona oculta no anima, pero sí
   ocupa memoria de composición.

**En móvil**, el parallax de cursor no existe. El coste viene de dos sitios:

- las transiciones entre zonas (punto 1, vía `--slide`);
- la animación ambiental (punto 2): unos 0,7 ms por fotograma con CPU 4×, más en un teléfono de gama
  media [Estimado].

---

## 8. Fluidez por escenario [Medido]

Las mediciones de escritorio y de emulación móvil se tomaron en el mismo PC. La emulación móvil **no
es un teléfono real**. Los FPS de escritorio están limitados por la pantalla de 240 Hz.

### Escritorio (1440 × 900, DPR 1, sin ralentizar)

| Escenario                      | FPS medios | Media / p95 (ms) | > 16,7 ms | > 33,3 ms | Long tasks         | Draw calls / triángulos (media) | Heap    |
| ------------------------------ | ---------- | ---------------- | --------- | --------- | ------------------ | ------------------------------- | ------- |
| Carga (0–8 s)                  | 234        | 4,3 / 4,3        | 4         | 2         | 1 (63 ms)          | 23 / 39 935                     | 22,7 MB |
| Carrusel en reposo             | 237        | 4,2 / 4,3        | 0         | 0         | 0                  | 0 / 0                           | 23 MB   |
| 3 cambios de colección         | 232        | 4,3 / 4,3        | 0         | 0         | 0                  | 25 / 44 312                     | 11,5 MB |
| Entrada en Ayurveda            | 223        | 4,5 / 8,2        | 1         | 1         | 0                  | 9 / 15 770                      | 11,1 MB |
| Zona 1→2                       | 234        | 4,3 / 4,3        | 0         | 0         | 0                  | 4 / 6 010                       | 11,4 MB |
| Zona 2→3                       | 230        | 4,4 / 4,4        | 0         | 0         | 0                  | 3 / 6 009                       | 10,7 MB |
| Zona 3→4                       | 213        | 4,7 / 8,4        | 1         | 0         | 0                  | 3 / 6 008                       | 10,9 MB |
| Zona 4, animación ambiental    | 240        | 4,2 / 4,3        | 0         | 0         | 0                  | 0                               | 11,1 MB |
| Parallax con cursor, zona 4    | 230        | 4,4 / 4,3        | 3         | 1         | 0                  | 0                               | 10,8 MB |
| Parallax con cursor, zona 3    | 238        | 4,2 / 4,3        | 0         | 0         | 0                  | 0                               | 11,2 MB |
| Regreso a Colecciones          | 213        | 4,7 / 8,3        | 5         | **4**     | **2 (68 + 50 ms)** | 13 / 24 203                     | 10,5 MB |
| Carrusel en reposo tras volver | 237        | 4,2 / 4,3        | 0         | 0         | 0                  | 0                               | 10,7 MB |

### Emulación móvil (390 × 844, DPR 3, táctil, CPU 4×; GPU de escritorio)

| Escenario                      | FPS medios | Media / p95 (ms) | > 16,7 ms | > 33,3 ms | Long tasks          | Draw calls / triángulos | Script / estilo (ms) |
| ------------------------------ | ---------- | ---------------- | --------- | --------- | ------------------- | ----------------------- | -------------------- |
| Carga (0–8 s)                  | 207        | 4,8 / 4,3        | 10        | **7**     | **2 (426 + 83 ms)** | 10 / 16 038             | 560 / 116            |
| Carrusel en reposo             | 237        | 4,2 / 4,3        | 0         | 0         | 0                   | 0                       | 19 / 0               |
| 3 cambios de colección         | 214        | 4,7 / 8,3        | 2         | 1         | 0                   | 10 / 18 051             | 886 / 572            |
| Entrada en Ayurveda            | 225        | 4,5 / 4,3        | 2         | 2         | 1 (161 ms)          | 4 / 6 949               | 337 / 243            |
| Zona 1→2                       | 222        | 4,5 / 8,3        | 0         | 0         | 0                   | 4 / 6 010               | 382 / 402            |
| **Zona 2→3**                   | **133**    | **7,5 / 16,7**   | 1         | 0         | 0                   | 3 / 6 009               | 273 / **1 212**      |
| Zona 3→4                       | 240        | 4,2 / 4,3        | 0         | 0         | 0                   | 3 / 6 008               | 97 / 420             |
| Zona 4, animación ambiental    | 240        | 4,2 / 4,3        | 0         | 0         | 0                   | 0                       | 62 / 870             |
| Regreso a Colecciones          | 234        | 4,3 / 4,3        | 1         | 0         | 0                   | 7 / 11 916              | 336 / 341            |
| Carrusel en reposo tras volver | 218        | 4,6 / 8,2        | 0         | 0         | 0                   | 0                       | 12 / 0               |

- **Memoria** (heap de JavaScript): 6–11 MB estables, sin fugas.
- **Dispositivo físico**: **no medido**. Es necesario para validar el coste de GPU (fill rate, MSAA,
  clearcoat) y la memoria de texturas. Sugerencia: Chrome remote debugging (`chrome://inspect`) con
  un Android de gama media, ejecutando la misma sonda `tools/perf/probe.js` desde la consola.

---

## 9. Cuellos de botella priorizados

| #   | Prioridad   | Problema                                                                                                         | Evidencia                                                                                                                             |
| --- | ----------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | **Crítica** | Los 8 GLB (8,6 MB) se descargan, se procesan, se compilan y se suben a la GPU al abrir la web                    | Lighthouse: TBT 2,72 s, long tasks de 1,4 s, 0,8 s y 0,6 s, 94 % del peso. Lista de peticiones. Perfil: render, PMREM, carga y subida |
| P2  | **Crítica** | Unos 159 MB de VRAM en texturas sin comprimir, con etiquetas de 1500² y duplicados                               | `inspect-glb.mjs` (medido); VRAM estimada. Riesgo de presión de memoria o pérdida de contexto en móvil                                |
| P3  | **Alta**    | Variables CSS heredadas en el contenedor del parallax: recálculo de estilo de todo el subárbol en cada fotograma | 2,9 ms de estilo por fotograma con cursor (escritorio rápido); 1,2 s de estilo en la transición 2→3 en emulación móvil                |
| P4  | **Alta**    | Canvas en móvil a DPR 2 y MSAA 4×, con shader físico y clearcoat a pantalla completa y transparente              | Resolución medida (780 × 1688, 4 muestras). Coste en GPU móvil **estimado**: falta dispositivo físico                                 |
| P5  | **Media**   | Animación ambiental con `var()` en los keyframes: no va al compositor                                            | 1 203 recálculos en 5 s sin interacción; 0,72 ms por fotograma con CPU 4×                                                             |
| P6  | **Media**   | Zonas 3 y 4 montadas a la vez, con 70 capas `will-change`, 67 MB de imágenes y `mix-blend-mode`                  | Recuento del DOM y de imágenes decodificadas                                                                                          |
| P7  | **Media**   | Compilación de shaders síncrona; PMREM generado en tiempo real                                                   | 20 programas y 82 ms de enlazado en GPU de escritorio; `fromScene` 99 ms a 4×                                                         |
| P8  | **Media**   | Regreso a Colecciones: 2 long tasks y 4 fotogramas de más de 33 ms (escritorio)                                  | Escenario «Regreso a Colecciones»                                                                                                     |
| P9  | **Baja**    | Ocho modelos dibujados en cada fotograma del carrusel aunque se vean 3–5                                         | 25 draw calls (8 × 3); solo 44 000 triángulos                                                                                         |
| P10 | **Baja**    | Bundle de un único chunk: 928 KB (253 KB gzip), 88 KiB sin usar                                                  | Lighthouse y source map. El parseo cuesta poco (3 ms): el impacto es sobre todo de red                                                |
| P11 | **Baja**    | Seis fuentes en la carga inicial (unos 148 KB)                                                                   | Lista de peticiones                                                                                                                   |
| P12 | **Baja**    | `handleResize` cuesta 112 ms en la carga (reasignación de buffers MSAA)                                          | Perfil de CPU                                                                                                                         |

---

## 10. Optimizaciones propuestas (no aplicadas)

| #   | Optimización                                                                                                                                                                                                                             | Resuelve | Impacto esperado [Estimado]                                                                                                | Riesgo visual                                                                                                                                 | Complejidad |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| O1  | **Carga progresiva de los GLB**: al inicio solo el activo y los vecinos ±1; el resto en `requestIdleCallback` o tras la primera interacción, y siempre antes de llegar a ellos. Precarga del siguiente al iniciar un cambio de colección | P1       | Descarga inicial de 8,6 MB a unos 2,3 MB. TBT móvil de unos 2,7 s a menos de 1 s. Performance móvil de unos 71 a más de 85 | Ninguno si la precarga va por delante; un producto lejano podría tardar en aparecer con un salto rápido (mostrar el procedural como respaldo) | Media       |
| O2  | **Copias optimizadas de los GLB** (gltf-transform, originales intactos): `dedup`, KTX2 (UASTC en etiqueta y normal, ETC1S/UASTC en el resto) y Meshopt; cargador `KTX2Loader` con su transcodificador Basis                              | P2, P1   | VRAM de unos 159 MB a unos 40 MB. Descarga total de 8,6 MB a unos 3 MB. Subida a la GPU casi inmediata                     | Bajo con UASTC; revisar ETC1S en degradados. **Hay que comparar capturas a 1920 px**                                                          | Media       |
| O3  | **Texturas compartidas entre modelos** (caché por hash al adoptar)                                                                                                                                                                       | P2       | −31 MB de VRAM (sin O2) y menos subidas                                                                                    | Ninguno                                                                                                                                       | Baja        |
| O4  | **Parallax sin invalidar el subárbol**: escribir `transform` por elemento desde el tick (la fórmula `decorOffset` ya existe en TS), o registrar las variables con `@property` y aplicarlas a cada capa                                   | P3       | Estilo con cursor de 2,9 ms a menos de 0,3 ms por fotograma; transiciones de zona con 2–4× menos estilo                    | Ninguno: misma fórmula y mismo resultado                                                                                                      | Media       |
| O5  | **Pixel ratio adaptativo**: tope de 1,5 en pantallas táctiles o pequeñas, y bajada dinámica si el p95 supera unos 20 ms durante una animación (volviendo a subir en reposo, con un render final a máxima resolución)                     | P4       | −44 % de píxeles en móvil (1,5 frente a 2)                                                                                 | Bajo: en reposo se puede renderizar a la resolución completa                                                                                  | Media       |
| O6  | **MSAA según dispositivo**: 2 muestras en móvil, o MSAA desactivado con DPR ≥ 1,5                                                                                                                                                        | P4       | −50 % a −75 % de ancho de banda de resolución                                                                              | Bajo con DPR alto; revisar los bordes del producto                                                                                            | Baja        |
| O7  | **Animación ambiental en el compositor**: keyframes con valores numéricos por elemento (Web Animations API) en lugar de `var()`                                                                                                          | P5       | Cero recálculos de estilo en reposo                                                                                        | Ninguno: misma trayectoria                                                                                                                    | Baja-media  |
| O8  | **Suspender la zona no visible**: `content-visibility`, o desmontar o `display:none` la zona que no es la actual ni la de destino; `will-change` solo en la zona activa                                                                  | P6       | −50 % de capas y de memoria de imágenes en Ayurveda                                                                        | Ninguno si se activa antes de la transición                                                                                                   | Media       |
| O9  | **`compileAsync` y PMREM precalculado o diferido** (KHR_parallel_shader_compile)                                                                                                                                                         | P7       | Quita la compilación del hilo principal: −100 a −300 ms de long tasks en móvil                                             | Ninguno                                                                                                                                       | Baja        |
| O10 | **Code splitting**: `RitualScene` y el parallax en un chunk diferido; `GLTFLoader` y el entorno por import dinámico                                                                                                                      | P10      | −20 % a −30 % del JS inicial                                                                                               | Ninguno                                                                                                                                       | Baja        |
| O11 | **Fuentes**: precargar solo las de la primera vista (comprobar si la itálica y el peso 600 se usan en el carrusel)                                                                                                                       | P11      | −50 KB en la carga inicial                                                                                                 | Ninguno (sin cambiar la tipografía)                                                                                                           | Baja        |
| O12 | No dibujar los productos que no se ven (`visible = false` fuera del abanico visible)                                                                                                                                                     | P9       | Menos draw calls en escritorio                                                                                             | Ninguno                                                                                                                                       | Baja        |
| O13 | Revisar el regreso a Colecciones (las long tasks de 68 y 50 ms coinciden con la reactivación del carrusel y la recompilación)                                                                                                            | P8       | Transición de vuelta sin tirones                                                                                           | Ninguno                                                                                                                                       | Baja-media  |

### Orden recomendado de ejecución

1. **O1 — carga progresiva de los GLB.** Es el mayor efecto sobre Lighthouse y la carga en móvil, y
   no tiene riesgo visual.
2. **O9 + O3** — `compileAsync`, texturas compartidas y PMREM. Son baratos y refuerzan O1.
3. **O4 + O7** — parallax por elemento y animación ambiental en el compositor. Mismo aspecto, mucho
   menos trabajo de estilo.
4. **O2 — KTX2 y deduplicación en copias de los GLB.** Requiere tu validación visual con capturas
   comparativas antes de adoptarlo.
5. **O5 + O6 — DPR y MSAA adaptativos.** Hay que **medirlos en un teléfono físico** antes y después.
6. **O8, O10, O11, O12, O13** — refinamientos.

**Criterio de éxito propuesto para la fase 4**:

- Lighthouse móvil igual o superior a 85, con TBT inferior a 600 ms.
- p95 por debajo de 16,7 ms en las transiciones en un Android de gama media real.
- VRAM de texturas inferior a 60 MB.
- Sin cambios visibles en capturas comparativas a 1920, 1440, 1024, 390 y 320 px.

---

## 11. Herramientas de diagnóstico (fuera del bundle)

| Archivo                      | Uso                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `tools/perf/inspect-glb.mjs` | `node tools/perf/inspect-glb.mjs public/models/*.glb`: informe JSON de geometría, materiales, texturas, VRAM y duplicados. Solo lee  |
| `tools/perf/probe.js`        | Sonda para `addInitScript` (o para pegar en la consola de un móvil real): `window.__perf.reset()` y `.snapshot()`                    |
| `tools/perf/scenario.js`     | Recorrido completo, escritorio y emulación móvil, para `browser_run_code_unsafe` de Playwright MCP (requiere `vite preview` en 4173) |
| `tools/perf/lighthouse/`     | Informes originales de Lighthouse (6 pasadas, HTML y JSON) y `summary.json`                                                          |

Lighthouse se ejecutó con una instalación temporal fuera del proyecto: `package.json` no cambia.

Para repetir la referencia:

1. `npm run build`
2. `npx vite preview --port 4173`
3. Ejecutar los mismos scripts.

---

## 12. Fase 4.1: carga progresiva y carrusel móvil de tres productos

### Qué cambió en el código

- **Móvil: tres productos.** `carouselConfig.layouts[*].neighbours` fija los vecinos visibles por
  perfil: compacto 1 (teléfonos y tablet vertical), medio 2 (tablet horizontal) y ancho 3
  (escritorio, sin cambios). Los demás esperan fuera de pantalla y entran deslizándose desde su
  lado. No se dibujan (`drawnDistance`).
- **Carga progresiva** (`ProductCarousel.load`, `preloadOrder`):
  - solo se construyen los modelos que pueden entrar en pantalla: el activo, sus vecinos y uno
    más por lado, alrededor del destino y de la posición actual;
  - cada cambio de destino amplía ese conjunto; en móvil, los otros 3 GLB no se piden hasta que
    la navegación se acerca a ellos;
  - un modelo cada vez, en tiempo ocioso: shaders con `compileAsync` y texturas con `initTexture`,
    una por franja;
  - si un modelo llega cuando ya está a la vista, aparece con un fundido de 0,45 s.
- **Fotos:**
  - variantes generadas (`npm run optimize:images`): escritorio de 1920 × 1080 y móvil de
    1080 × 1620, recortada alrededor del pedestal;
  - se piden la activa y sus dos vecinas, no las ocho;
  - si una variante falla, se usa el original con la misma alineación.
- **Pasos del carrusel:**
  - si la foto o el modelo del destino no están listos, se mantiene la composición actual, como
    máximo 1,5 s;
  - después se reproduce la transición normal, sin fotos tardías ni pedestales vacíos.
- No se ha aplicado nada de lo excluido: KTX2, Draco, Meshopt, resolución WebGL, antialiasing
  global ni parallax.

### Lighthouse (mismo equipo, mismo Chromium 1255, mismos presets, mediana de 3) [Medido]

Informes en `tools/perf/lighthouse-4.1/` (HTML, JSON y `summary.json`).

| Métrica                    | Móvil inicial | **Móvil 4.1**      | Escritorio inicial | **Escritorio 4.1** |
| -------------------------- | ------------- | ------------------ | ------------------ | ------------------ |
| Performance                | 71            | **73** (72·73·74)  | 75                 | **82** (82×3)      |
| First Contentful Paint     | 0,75 s        | 0,75 s             | 0,20 s             | 0,20 s             |
| Largest Contentful Paint   | 0,75 s        | 0,75 s             | 0,20 s             | 0,20 s             |
| Speed Index                | 2,61 s        | 2,46 s             | 0,84 s             | 0,84 s             |
| **Total Blocking Time**    | 2,72 s        | **1,62 s** (−40 %) | 667 ms             | **414 ms** (−38 %) |
| Cumulative Layout Shift    | 0,008         | 0,008              | 0,005              | 0,005              |
| **Transferencia total**    | 8,9 MB        | **4,6 MB** (−49 %) | 9,1 MB             | 9,4 MB             |
| GLB descargados            | 8 (8,4 MB)    | **5 (3,9 MB)**     | 8 (8,4 MB)         | 8 (8,4 MB)         |
| Fotos del carrusel         | 2 (76 KB)     | 3 (90 KB)          | 2 (288 KB)         | 3 (324 KB)         |
| Ejecución de JavaScript    | 3,88 s        | 2,71 s             | 0,98 s             | 0,77 s             |
| Trabajo del hilo principal | 4,53 s        | 3,26 s             | 1,15 s             | 0,97 s             |
| Tres long tasks mayores    | 1444/804/625  | 789/602/375 ms     | 320/283/187        | 274/187/94 ms      |

### Qué afecta a la comparación

- **Más contenido que en la referencia.** Antes solo Ayurveda y Yozakura tenían foto; ahora las
  ocho colecciones la tienen. La carga inicial pide tres fotos en lugar de dos, aun así con poco
  peso: 90 KB en móvil y 324 KB en escritorio.
- **Escritorio descarga los mismos 8 GLB.** Con tres vecinos más uno de anticipación por lado, el
  anillo completo entra en el conjunto. La mejora de escritorio (TBT y nota) viene de repartir la
  preparación en franjas ociosas, no de descargar menos. El aumento de 0,3 MB se debe a la tercera
  foto.
- **La carga progresiva se adapta a la forma de medir de Lighthouse.** Lighthouse mide los long
  tasks hasta que la red queda en reposo. Al repartir el trabajo en franjas ociosas, una parte
  puede caer después de ese punto. Es el efecto buscado (no bloquear la interacción), pero conviene
  tenerlo presente: el trabajo total no desaparece, se reparte.
- **En móvil los 3 GLB restantes se piden al navegar**, uno por paso como mucho. Ese coste no
  aparece en Lighthouse, pero sí en una sesión real.
- **La experiencia ya no tiene zona de presentación.** Esto no afecta a la carga inicial, porque
  los recursos de Ayurveda se piden al entrar, igual que antes.
- **La GPU sigue siendo la de escritorio.** Las limitaciones de la sección 2 se mantienen: no se ha
  medido en un teléfono físico.

### Herramientas añadidas

| Archivo                             | Uso                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `tools/optimize-images.mjs`         | `npm run optimize:images [-- --force]`: variantes de las fotos del carrusel y su manifiesto           |
| `tools/perf/capture-collections.js` | Capturas de las 8 colecciones, escritorio y móvil, para Playwright MCP                                |
| `tools/perf/lighthouse-4.1/`        | Informes de Lighthouse de la fase 4.1                                                                 |
| `tools/perf/lighthouse-pre-4.2/`    | Informes de Lighthouse de la referencia previa a la fase 4.2 (sección 13)                             |
| `tools/perf/lighthouse-4.2/`        | Informes de Lighthouse de la fase 4.2 (`PERFORMANCE-PHASE-4.2.md`)                                    |
| `tools/perf/lighthouse-4.3/`        | Informes de Lighthouse de la fase 4.3 (`PERFORMANCE-PHASE-4.3.md`)                                    |
| `tools/perf/interactions.js`        | A/B de interacciones (traza, fotogramas, CPU, memoria) para Playwright MCP, fase 4.3                  |
| `tools/perf/collections.js`         | A/B de cambios de colección (estilo, JS, paint, fotogramas, CPU) para Playwright MCP, 4.3.1           |
| `tools/optimize-models.mjs`         | `npm run optimize:models -- <id>`: GLB con texturas KTX2 (presets en `tools/ktx2-textures.json`), 4.4 |
| `tools/perf/gpuTextures.js`         | Memoria de texturas por formato (residente y subida), script de inicio para Playwright, 4.4           |
| `tools/perf/textures.js`            | A/B de recorrido con texturas originales y KTX2 para Playwright MCP, 4.4                              |
| `tools/perf/texturesLoad.js`        | A/B de carga en frío y en caliente de varias estrategias de texturas, 4.4                             |

## 13. Referencia previa a la fase 4.2: fondo de ingredientes

Fecha: 9 de diciembre de 2026, commit `ffe9f95` («feat: ingredients»). Mismo equipo, Chromium 1255
y presets de Lighthouse que en la sección 12; `vite preview`.

### Método

Para separar el efecto del cambio de la variación del equipo, se midieron **dos builds en la misma
sesión**:

- **4.1:** el commit `44abc74`, el último antes del fondo de ingredientes. Se compiló desde una
  copia con `git archive`, sin tocar el repositorio, y se sirvió en el puerto 4174.
- **Actual:** `ffe9f95`, servido en el puerto 4173.

`tools/perf/scenario.js` se ha actualizado a la experiencia de tres zonas: ingredientes →
propiedades → cierre. Antes recorría cuatro zonas, y la zona de presentación ya no existe.

### Qué cambia el fondo de ingredientes

- **Carga inicial: nada medible.**
  - La foto no se pide en el carrusel: 0 peticiones en las 24 pasadas de Lighthouse.
  - El JavaScript crece 3,7 KB (1,2 KB gzip), y la transferencia total aumenta 1,3 KB.
- **Al entrar en Ayurveda:** una petición más, `generated/ingredients/mobile.webp` (5,5 KB) en
  móvil o `desktop.webp` (16 KB) en escritorio. Es un 1–2 % de lo que ya descarga la experiencia
  (≈1,1 MB de escenarios y decoración).
- **Coste en la entrada (móvil, CPU 4×, 3 pasadas por build):** script de 330 a 384 ms y estilo de
  456 a 514 ms, de mediana. Son unos +55 ms cada uno: la capa de la foto, su decodificación y el
  fundido. FPS, fotogramas lentos y long task (≈180 ms) iguales.
- **Ingredientes ↔ propiedades (móvil):** antes, la foto de propiedades se deslizaba sobre negro;
  ahora se deslizan dos fotos. El estilo es el mismo (≈1,2 s por transición), pero el ritmo de
  fotogramas empeora un poco y es más irregular:
  - 4.1: 145–150 FPS, 1–3 fotogramas > 16,7 ms, ninguno > 33 ms;
  - actual: 119–143 FPS, 2–16 fotogramas > 16,7 ms, como mucho 1 > 33 ms.
  - Es la transición más cara de la experiencia en móvil, ya lo era antes, y es el principal
    objetivo de la fase 4.2.
- **Escritorio:** sin diferencias apreciables.

### Lighthouse [Medido]

Informes en `tools/perf/lighthouse-pre-4.2/` (build actual, 3 pasadas por perfil, `summary.json`).
La misma medición del build 4.1, tomada en esta sesión, está en
`summary-4.1-build-same-session.json`.

| Métrica (mediana)          | Móvil 4.1, hoy | **Móvil actual** | Escritorio 4.1, hoy | **Escritorio actual** |
| -------------------------- | -------------- | ---------------- | ------------------- | --------------------- |
| Performance                | 73             | **71**           | 76                  | **76**                |
| First Contentful Paint     | 0,75 s         | 0,75 s           | 0,20 s              | 0,20 s                |
| Largest Contentful Paint   | 0,75 s         | 0,75 s           | 0,20 s              | 0,20 s                |
| Speed Index                | 2,67 s         | 2,88 s           | 0,96 s              | 0,96 s                |
| Total Blocking Time        | 1,76 s         | 2,37 s           | 608 ms              | 585 ms                |
| Cumulative Layout Shift    | 0,009          | 0,007            | 0,004               | 0,005                 |
| Transferencia total        | 4 576 KB       | 4 577 KB         | 9 369 KB            | 9 370 KB              |
| Ejecución de JavaScript    | 3,16 s         | 3,80 s           | 1,01 s              | 0,99 s                |
| Trabajo del hilo principal | 3,75 s         | 4,65 s           | 1,25 s              | 1,24 s                |

**La diferencia de TBT móvil de esta tabla es sobre todo ruido.** Los dos bloques de tres pasadas
se ejecutaron uno detrás de otro. Con 6 pares más **intercalados** (4.1, actual, actual, 4.1…):

- TBT: 2,12 s (4.1) frente a 2,24 s (actual), con rangos que se solapan (1,62–2,49 s y
  1,96–2,48 s);
- nota: 72 frente a 71;
- ninguna petición a la foto de ingredientes.

Las nueve pasadas de cada build dan 2,07 s (4.1) y 2,32 s (actual) de mediana. No hay ninguna
tarea nueva en la carga a la que atribuir la diferencia. En la carga inicial, el cambio queda
dentro de la variación de la medida, como mucho un ≈5–10 % de TBT.

**El equipo mide peor que el día de la sección 12.** El mismo build 4.1 da hoy:

- escritorio: 76 de nota y 608 ms de TBT, frente a 82 y 414 ms;
- móvil: 1,76–2,12 s de TBT, frente a 1,62 s.

Por eso **las cifras de esta sección, y no las de la sección 12, son la referencia para la
fase 4.2**. Para comparar, conviene medir siempre los dos builds en la misma sesión.

### Fluidez por escenario, build actual [Medido]

Mismo recorrido que la sección 8, ahora con tres zonas (`tools/perf/scenario.js`). Los FPS de
escritorio están limitados por la pantalla de 240 Hz. La emulación móvil no es un teléfono real.

| Escenario                        | Escritorio: FPS · p95 · > 33 ms | Móvil: FPS · p95 · > 16,7 / > 33 ms | Móvil: long tasks | Móvil: script / estilo (ms) |
| -------------------------------- | ------------------------------- | ----------------------------------- | ----------------- | --------------------------- |
| Carga (0–8 s)                    | 227 · 4,3 · 2                   | 203 · 8,2 · 11 / 7                  | 1 (451 ms)        | 569 / 105                   |
| Carrusel en reposo               | 230 · 4,3 · 0                   | 223 · 8,2 · 0 / 0                   | 0                 | 30 / 0                      |
| 3 cambios de colección           | 236 · 4,3 · 0                   | 187 · 8,4 · 9 / 3                   | 1 (51 ms)         | 572 / 1 041                 |
| Entrada en Ayurveda              | 229 · 4,3 · 1                   | 208 · 8,3 · 2 / 2                   | 1 (151 ms)        | 371 / 517                   |
| **Ingredientes → propiedades**   | 236 · 4,3 · 0                   | **138 · 16,6 · 4 / 0**              | 0                 | 272 / **1 140**             |
| Propiedades → cierre             | 206 · 8,4 · 0                   | 240 · 4,3 · 0 / 0                   | 0                 | 95 / 378                    |
| Cierre en reposo (ambiental)     | 240 · 4,2 · 0                   | 240 · 4,3 · 0 / 0                   | 0                 | 61 / 762                    |
| Parallax con cursor, cierre      | 228 · 4,3 · 2                   | —                                   | —                 | —                           |
| Parallax con cursor, propiedades | 240 · 4,3 · 0                   | —                                   | —                 | —                           |
| Regreso a Colecciones            | 213 · 8,3 · 4                   | 237 · 4,3 · 0 / 0                   | 0                 | 370 / 357                   |
| Carrusel en reposo tras volver   | 237 · 4,3 · 0                   | 230 · 4,3 · 0 / 0                   | 0                 | 15 / 0                      |

- Sin errores de consola. Al volver no queda nada: 0 fondos, 0 decoración, 0 animaciones activas y
  1 canvas.
- Heap estable entre 8 y 10 MB.
- **Prioridades para la fase 4.2 (móvil), según esta referencia:**
  1. La carga: long task de ≈450 ms y 7 fotogramas > 33 ms.
  2. Ingredientes ↔ propiedades: ≈1,1–1,2 s de recálculo de estilo por transición y p95 de
     12–21 ms.
  3. Los cambios de colección: ≈1 s de estilo y 2–3 fotogramas > 33 ms.
  4. El estilo en reposo de la animación ambiental (P5).
- El regreso a Colecciones en escritorio repite el patrón P8 en algunas pasadas (4 fotogramas
  > 33 ms en esta y 0 en la del build 4.1). Es irregular y no depende del fondo.
