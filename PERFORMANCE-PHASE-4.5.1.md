# Fase 4.5.1 — Cierre de imágenes: límite móvil, calibraciones, carga en transiciones, tamaño y tests

Fecha: 2026-12-18. Sin commits ni despliegues. Fase 4.6 no iniciada.

Todas las medidas son **emulación con Playwright/Chromium en el escritorio**: viewport, DPR, red limitada y CPU 4× ralentizada. **No se ha medido en un teléfono físico.** La GPU, el decodificador y la memoria de un iPhone real pueden comportarse de forma distinta.

Comparación A/B: build de la 4.5 (antes) frente a build de la 4.5.1 (después), servidas con `vite preview` y con las ejecuciones intercaladas.

## Resumen

| Punto | Resultado |
| --- | --- |
| 1. Límite de 1440 px en móvil | A 430×932 @3 los fondos con pedestal pasan de 2160 px (1,2–1,6 MB) a 1440 px (400–600 KB). Por ritual se descarga un 37 % menos de imagen (27,9 → 17,7 MB en las 8 colecciones). Sin diferencia visible: diferencia media de 1,2–1,6 sobre 255 y 0 píxeles con diferencia > 40. Escritorio sin cambios. |
| 2. Calibraciones | Amsterdam/propiedades corregido: el producto vuelve a su pedestal. Karma, Mehr y el resto de zonas quedan idénticos píxel a píxel a la 4.5. No se ha tocado ninguna composición. |
| 3. Carga en transiciones | Con red lenta, la zona destino ya no aparece nunca en negro ni con el producto sin pedestal. En la 4.5 eran 1,1–7,5 s en negro; ahora 0 ms. La navegación arranca antes: 3,7 s frente a 4,6 s al saltar dos zonas. |
| 4. Tamaño | Originales 60,9 MB, copias 31,3 MB, vistas previas 1,1 MB y `dist` 106,7 MB. Hay unos 5,9 MB de copias evitables, que presento como alternativa (no aplicada). |
| 5. Tests | 11 fallos. 7 eran errores técnicos (datos o tests desfasados) y están corregidos. 4 dependían de tus decisiones artísticas: los he reescrito para comprobar el comportamiento técnico sin tocar tus composiciones. Resultado: 466/466 pasan. |
| 6. Validación | TypeScript, ESLint, Vitest, build, `optimize:sizes --check` y `optimize:images --dry-run` en verde. Prettier solo avisa de tu `sakura.ts`, que ya estaba así y no he tocado. |

## 1. Límite de resolución de los fondos móviles

### Qué se ha hecho

- `src/experience/photoVariants.ts`: nueva constante `PHONE_BACKGROUND_MAX_WIDTH = 1440`. En móvil (`narrow`) y con un fondo vertical, el `srcset` solo ofrece candidatos de hasta 1440 px: 1080 y 1440.
- `src/experience/imageSizes.ts`: `srcsetOf(files, failed, maxWidth)` descarta los candidatos más anchos que el límite siempre que quede alguno por debajo. En ese caso mantiene el `srcset` aunque solo quede un candidato, para que el navegador nunca recurra al `src` (el original).
- El `src` sigue siendo el original. Solo se usa como último recurso si las copias fallan (fallback de error ya existente).
- Escritorio y tableta (archivos horizontales) no tienen límite. El test «desktop keeps its large candidates» lo comprueba.
- No se ha generado ninguna imagen nueva para esto: se usan las copias 1080/1440 a WebP q85 de la 4.5. **Calidad: se mantiene q85.** Las medidas no justifican otro valor, porque la diferencia frente al original ya es imperceptible.
- No se ha modificado ni sobrescrito ningún original (`git status` de `public/images`: solo carpeta `sizes/` nueva).

### Qué archivo descarga cada perfil (las 8 colecciones, caché fría)

| Perfil | Ancho dibujado por el fondo | Archivo elegido | KB de imagen por ritual (suma de las 8) |
| --- | --- | --- | --- |
| 390×844 @2 | ~950 px | copia 1080 | 14 890 |
| 430×932 @2 | ~1048 px | copia 1080 | 15 119 |
| 390×844 @3 | ~1425 px | copia 1440 | 17 032 |
| 430×932 @3 (iPhone 15 Pro Max) | ~1573 px | **4.5: original 2160 → 4.5.1: copia 1440** | **27 892 → 17 650 (−37 %)** |

Yozakura y Ayurveda tienen imágenes móviles de 941 px, más pequeñas que el límite: no cambian.

Fondos de propiedades/cierre a 430×932 @3, en KB:

| Colección | 4.5 (2160) | 4.5.1 (1440) |
| --- | --- | --- |
| Sakura | 1337 / 1316 | 451 / 439 |
| Mehr | 1355 / 1587 | 467 / 568 |
| Karma | 1169 / 1437 | 399 / 486 |
| Jing | 1360 / 1201 | 452 / 409 |
| Hammam | 1349 / 1463 | 454 / 533 |
| Amsterdam | 1239 / 1627 | 415 / 602 |

A @3 la copia de 1440 se estira a ~1573 píxeles de dispositivo, un 9 % de ampliación. Es el compromiso que pediste.

**Memoria decodificada estimada** (ancho × alto × 4) por fondo: 2160×3840 ≈ 33 MB, 1440×2560 ≈ 14 MB.

### Equivalencia visual

- `docs/screenshots/phase-4.5.1/{before,after}/430x932@3/` y `.../390x844@3/`: captura de las 24 zonas en cada build.
- Comparación numérica de las 24 zonas a 430×932 @3, de 4.5 a 4.5.1:

| Zonas | Diferencia media (0–255) | Píxeles con diferencia > 40 |
| --- | --- | --- |
| Zonas con copia 1440 | 1,21–1,59 | 0,00 % |
| Zonas sin cambio | 0,00–0,03 | 0,00 % |
| Amsterdam/propiedades (corrección del punto 2, intencionada) | 11,6 | 10,4 % |

- `docs/screenshots/phase-4.5.1/original-2160-vs-1440-recortes.jpg`: recortes de 500×500 a tamaño real de píxel (Jing, Hammam y Sakura; original a la izquierda y 1440 a la derecha en cada par). No se aprecia pérdida de detalle en texturas, mármol ni madera.

## 2. Calibraciones de los fondos móviles

### Diagnóstico

`mobilePictures.json` calibraba tres imágenes a 941×1672 (Amsterdam, Karma y Mehr, `scene-wide-2`). Las imágenes actuales son de 2160×3840, así que el sitio ignoraba las tres calibraciones y usaba el recorte centrado del manifiesto.

He comparado las imágenes antiguas (recuperadas de git) con las nuevas:
- Es la misma base, con objetos pintados añadidos alrededor.
- **El pedestal no se ha movido.** SSIM de la región del pedestal: Amsterdam 0,886, Karma 0,747 y Mehr 0,792. La diferencia viene de las texturas y de los objetos nuevos, no de la geometría. Lo he comprobado también a ojo, con recortes lado a lado.
- Es decir, solo ha cambiado la resolución. Como pediste, **he conservado las coordenadas normalizadas del pedestal** y solo he actualizado `width`/`height` a 2160×3840.

### El problema que apareció al corregirlas

Con las calibraciones ya válidas:
- **Amsterdam/propiedades se arregló.** En la 4.5 el producto salía enorme, fuera del pedestal y cortado a la izquierda.
- **Karma y Mehr empeoraron:** producto pequeño y flotando por encima del pedestal.

El motivo: el staging móvil de cada composición se mide respecto al punto de contacto que tenía el pedestal **cuando la guardaste**, y ese recorte queda registrado en su `mobileFrame.crop`.
- Amsterdam se compuso con la calibración activa (frame de 941 con el recorte calibrado).
- Karma y Mehr se compusieron con el recorte centrado (frame de 2160).

Cambiar el recorte por debajo de una composición ya hecha mueve su producto.

### La solución (técnica, sin tocar composiciones)

Nueva función `pictureForFrame(picture, frame)` en `src/experience/devicePicture.ts`:
- Si la composición tiene un `mobileFrame` de la misma forma que la imagen (tolerancia del 1 %, es decir, la misma imagen a cualquier resolución), se usa **el recorte con el que se compuso**.
- Si no, se usa el de la imagen: calibrado o centrado.

Se aplica igual en el ritual (`RitualScene`), en el carrusel (`CollectionsScene`) y en el Scene Editor (`editor/store.ts`), así que el editor sigue mostrando y guardando exactamente lo mismo que el sitio.

Resultado (`docs/screenshots/phase-4.5.1/calibraciones-antes-despues.jpg`, pares 4.5 | 4.5.1 de Amsterdam, Karma, Mehr y Sakura):
- Amsterdam: corregido.
- Karma, Mehr y Sakura: idénticos a la 4.5.
- Resto de zonas: diferencia numérica cero, salvo el reescalado del punto 1.

### Revisión de las 8 colecciones

| Colección | Calibración | Estado |
| --- | --- | --- |
| Amsterdam, Karma, Mehr | Sí (ahora 2160×3840, coinciden con la imagen) | Válidas |
| Sakura, Jing, Hammam | No tienen (recorte centrado) | Sakura compensa con tu staging; el producto queda sobre el pedestal (verificado en captura) |
| Yozakura, Ayurveda | No tienen (imágenes de 941) | Recorte centrado; correctas en captura |

- No queda ninguna calibración inválida. El nuevo test «the three updated calibrations match their pictures again» lo vigila.
- Cuando el Scene Editor vuelva a guardar una composición con frame de 941 (Yozakura, Ayurveda y el cierre de Amsterdam), actualizará el tamaño del frame a 2160 conservando el mismo recorte. No supone ningún cambio visual: es el mecanismo de «imagen reemplazada» que ya existía.
- Composiciones JSON: **sin cambios** (`git diff src/data/scenes` vacío).

## 3. Carga de escenarios durante las transiciones

### Qué se ha hecho

1. **Vista previa ligera por fondo de escena.**
   - `npm run optimize:sizes` genera ahora `<nombre>-preview.webp`: 360 px si es vertical y 640 px si es horizontal, a WebP q60.
   - Se genera para cada fondo de escena ≥ 150 KB: 33 archivos de 11–52 KB, 1,1 MB en total.
   - No es candidata de `srcset`.
   - `SceneBackdrop` la dibuja **debajo** de la foto real con el mismo encuadre. Aparece con un fundido de 0,25 s y se retira 0,7 s después de que la foto real termine su fundido de 0,5 s, que es el fundido que ya existía.
2. **Precarga priorizada.**
   - Las vistas previas van **una zona por delante** de las fotos reales (`zonePreviews` en `RitualScene`) y se piden con `fetchpriority="high"`.
   - El orden de las fotos reales sigue siendo el de la 4.5: zona 0 primero y la siguiente en un momento libre.
3. **Decodificación anticipada.** Tanto la vista previa como la foto real se decodifican (`decode()`) antes de marcarse como listas, como en la 4.5.
4. **Espera acotada y en dos tiempos** (`createZoneLoading`):
   - una navegación a una zona no lista espera a la foto real;
   - si a los 600 ms (`grace`) todas las zonas del camino ya tienen su vista previa, arranca;
   - en cualquier caso arranca a los 2 s como máximo (`timeout`; en la 4.5 era 1,5 s, pero sin respaldo visual).
5. **Recortes de decoración.** Si llegan tarde aparecen con un fundido de 0,4 s en lugar de saltar de golpe. Si ya estaban en caché, su `load` ocurre antes de que la zona se vea y no hay fundido perceptible.
6. **Transiciones sin cambios.** El movimiento, su duración y su curva son los mismos; solo cambia cuándo arranca y qué hay debajo mientras llega la foto.

### Medidas: red lenta (1,6 Mbit/s, 150 ms, CPU 4×), caché fría

Escenario: entrar directamente al ritual y, en cuanto la primera zona está lista, pulsar Fin (saltar dos zonas) o AvPág. Dos rondas intercaladas. Capturas en `docs/screenshots/phase-4.5.1/moves/` y comparación en `transicion-red-lenta-antes-despues.jpg`.

| Caso | Tecla → zona activa | Qué se ve al activarse | Tiempo en negro | Foto real |
| --- | --- | --- | --- | --- |
| Mehr, Fin, 390×844 @3: 4.5 | 4,6 s | nada (degradado gris) | 1,1 s | 6,1 s |
| Mehr, Fin, 390×844 @3: **4.5.1** | **3,7 s** | **vista previa** | **0** | 6,1 s |
| Hammam, Fin, 430×932 @3: 4.5 | 4,6 s | nada (producto flotando sobre negro) | 7,5 s | no llega en 14 s |
| Hammam, Fin, 430×932 @3: **4.5.1** | **3,7 s** | **vista previa** | **0** | **5,9 s** |
| Jing y Amsterdam, AvPág | ~1,0 s en ambas | foto real en ambas | 0 en ambas | — |

En una primera ejecución, entrando por el carrusel (con menos tiempo de precarga):
- AvPág pasó de 2,5 s y 1,8–5,2 s en negro (4.5) a 1,6 s y 0 en negro (4.5.1).
- Fin pasó de 2,6–3,5 s en negro a 0 en negro.

«Tecla → zona activa» incluye la propia transición: la zona se activa a mitad del movimiento.

**Coste en red rápida:** la vista previa de la zona siguiente se descarga aunque luego no haga falta. Son 30–50 KB por zona, unos 60–100 KB por ritual (se ve en Yozakura: +30 KB). Frente al ahorro del punto 1 (−1,7 MB por ritual a @3) me parece razonable. Si prefieres no pagarlo, la alternativa es pedir la vista previa solo cuando una navegación tenga que esperar: menos bytes, pero con un breve hueco en el peor caso.

## 4. Tamaño del proyecto

| Concepto | Tamaño |
| --- | --- |
| Imágenes originales (todo `public/images` salvo `sizes/`) | **60,9 MB** |
| Copias de la 4.5 (530 archivos) | **31,3 MB**: fondos 21,9 (65), ingredientes 0,5 (32), decoración 8,9 (433) |
| Vistas previas de la 4.5.1 (33 archivos) | 1,1 MB |
| `public/` completo (imágenes, modelos 10,5 MB, etc.) | 103,8 MB |
| Build total (`dist/`) | **106,7 MB** (JS y CSS 1,5 MB; bundle principal 307 985 B gzip, +0,7 KB frente a la 4.5) |

### Copias redundantes (estimación analítica; no se ha eliminado nada)

He calculado qué candidato elegiría el navegador para cada recorte colocado en cada composición, en 13 pantallas representativas:
- móvil: 360×780 @2, 390×844 @2/@3 y 430×932 @2/@3;
- tableta: 768×1024 @2, 820×1180 @2 y 1024×768 @2;
- escritorio: 1280×800, 1440×900 @1/@2, 1920×1080 y 2560×1440.

| Grupo | Copias | MB | Comentario |
| --- | --- | --- | --- |
| Copias de recortes que no están en ninguna composición (solo en la biblioteca del editor) | 168 | 3,5 | Evitables hoy. Harían falta en cuanto coloques el recorte. |
| Copias de recortes colocados que ninguna pantalla elegiría | 97 | 2,4 | Sobre todo los escalones 384/512. |
| Uso por escalón (elegidas / generadas) | 256: 102/181 · 384: 47/140 · 512: 15/102 · 768: 4/10 | — | — |

Los fondos sí usan todos sus escalones:
- 1080 a @2 y 1440 a @3 en móvil;
- 1920 a 1440×900 @1 y 2560 a 1920×1080 en escritorio.

**Alternativa (no aplicada):** que `optimize:sizes` genere copias de decoración solo para los recortes que aparecen en alguna composición. Ahorraría 3,5 MB y 168 archivos, a cambio de volver a ejecutar el comando cuando coloques un recorte nuevo. Quitar los escalones poco usados ahorraría 2,4 MB más, pero algunas pantallas descargarían el escalón siguiente, más pesado. No lo recomiendo.

### Impacto en Vercel

Según la [documentación de límites de Vercel](https://vercel.com/docs/limits):

- **Despliegue desde Git** (`vercel.json` usa `npm ci` + `npm run build`): el build se hace en Vercel y los 106,7 MB de `dist` no tienen un límite práctico. El coste es más tiempo de subida de la salida estática y unos 107 MB por despliegue dentro del almacenamiento de despliegues ([10 GB en Hobby](https://vercel.com/docs/deployment-storage)). No conviene generar las copias en el build de Vercel: la primera generación tardó 9,5 min.
- **Despliegue con la CLI:** el límite de subida de fuentes es [100 MB en Hobby y 1 GB en Pro](https://vercel.com/docs/limits). `public/` ya ocupa 103,8 MB, así que **un `vercel deploy` desde la CLI en Hobby fallaría**: antes de las copias ocupaba unos 71 MB. Con despliegues desde Git, o con el plan Pro, no afecta. Si usas la CLI en Hobby, la alternativa de arriba (−3,5 MB) no basta y habría que excluir algo con `.vercelignore` o desplegar con `--prebuilt`.
- Las 563 copias suman muy pocos archivos frente al límite de 15 000 archivos por despliegue con la CLI.
- **Observación para la 4.6 (no cambiada):** `vercel.json` no da `Cache-Control` a `/images/`, así que cada visita revalida cada imagen. Las copias llevan el ancho en el nombre pero no un hash, de modo que no pueden ser `immutable` tal cual.

## 5. Tests pendientes (11 fallos de la 4.5 → 0)

| # | Test | Tipo | Qué se ha hecho |
| --- | --- | --- | --- |
| 1 | `sceneEditorImprovements` › calibración con el tamaño de la imagen (941 frente a 2160) | **Técnico** (dato desfasado) | Corregido en `mobilePictures.json` (punto 2) |
| 2–7 | `experiences` › 6 colecciones «describes its scenes…» | **Técnico** (test desfasado) | El original maestro se borró, el manifiesto lo marca como `missing` y el sitio usa la variante de escritorio. El test ahora acepta eso. |
| 8 | `sceneEditorImprovements` › «keeps the product on screen on every phone scene» (Sakura x = −104) | **Técnico** (el test medía mal) | Ignoraba tu staging y el recorte del frame. Ahora mide la posición real que dibuja el sitio. Tu producto siempre estuvo en pantalla. |
| 9 | `decorShadow` › composiciones sin `offsetY` | Artístico | Añadiste `offsetY` a tus sombras. El test genera ahora su propio archivo «antiguo» quitando el campo y comprueba que se lee, se dibuja con desplazamiento 0 y se reescribe byte a byte. |
| 10 | `parallax` › sin desenfoque en móvil | Artístico | La rama de almendro de Ayurveda (blur 1,4 px) es decisión tuya. El test comprueba ahora un presupuesto técnico: como máximo 2 elementos desenfocados por composición móvil, y como máximo 2 px cada uno. |
| 11 | `sceneEditorImprovements` › «starts neutral» | Artístico | Has dado un `look` a algunos fondos. El test comprueba ahora que una composición *sin* `look` sigue neutra y no escribe nada. |

**Ninguna composición se ha modificado para satisfacer un test.**

Tests nuevos (imageLoading, 19 en total):
- límite de 1440 en móvil y ausencia de límite en escritorio;
- `srcset` conservado con una sola copia;
- vistas previas;
- espera en dos tiempos;
- `pictureForFrame`;
- calibraciones válidas.

## 6. Validación

| Comprobación | Resultado |
| --- | --- |
| `vue-tsc -b` | OK |
| `eslint .` | OK |
| `prettier --check src tests` | OK salvo `src/data/experiences/sakura.ts` (tuyo, ya existente, no tocado) |
| `vitest run` | **466/466** (27 archivos) |
| `npm run build` | OK |
| Editor en `dist` | 0 referencias |
| `optimize:sizes --check` | al día |
| `optimize:images --dry-run` | «39 fondos personalizados protegidos. Ninguno se ha modificado.» |
| Playwright, 4 perfiles móviles × 8 colecciones × 3 zonas | 0 errores HTTP, 0 errores de consola; todos los fondos y recortes dibujados |
| Red lenta, caché fría (390×844 @3 y 430×932 @3) | Ver punto 3 |

No he repetido Lighthouse: la 4.5.1 no cambia la carga inicial (la zona 0 y el carrusel son idénticos y el bundle crece 0,7 KB gzip).

## Archivos

**Modificados en la 4.5.1:**
- `src/experience/imageSizes.ts`: `maxWidth` y `previewOf`.
- `src/experience/photoVariants.ts`: límite de 1440.
- `src/experience/devicePicture.ts`: `pictureForFrame`.
- `src/experience/zoneLoading.ts`: `grace` y la espera de vistas previas.
- `src/components/experience/SceneBackdrop.vue`: capa de vista previa.
- `src/components/experience/ParallaxScene.vue`: fundido de los recortes.
- `src/scenes/RitualScene.vue`, `src/scenes/CollectionsScene.vue` y `src/editor/store.ts`.
- `src/data/mobilePictures.json`: solo `width`/`height` de 3 entradas.
- `src/data/imageSizes.json`, `tools/image-sizes-registry.json` y `tools/image-sizes.mjs`: vistas previas y formato Prettier.
- Tests: `imageLoading`, `experiences`, `decorShadow`, `parallax` y `sceneEditorImprovements`.

**Nuevos:**
- `public/images/sizes/**/*-preview.webp` (33);
- `tools/perf/images451.js`;
- `tools/perf/images-4.5.1.json`;
- `docs/screenshots/phase-4.5.1/`;
- este informe.

**No modificados:** GLB, composiciones JSON, imágenes originales, transiciones y animaciones, `vercel.json`. Tampoco hay KTX2 en producción.

## Pendiente de tu decisión

1. ¿Generar copias de decoración solo para los recortes colocados (−3,5 MB)?
2. ¿Despliegas con la CLI en Hobby? Si es así, hay que resolver el límite de 100 MB antes de desplegar.
3. ¿Te parece bien el coste de 30–50 KB por zona de las vistas previas, o prefieres pedirlas solo bajo demanda?
4. Validar en tu iPhone 15 Pro Max real: nitidez de la copia 1440 y transiciones con mala cobertura.
