# Fase 4.5 — Optimización de imágenes y carga de recursos

Fecha: 2026-12-18. Sin commits ni despliegues.

**Resumen.**

- Antes, al pulsar «Descubrir ritual» en un móvil se descargaban y decodificaban de golpe las imágenes de
  las tres zonas. Entre ellas estaban los dos `mobile.webp` de 2160 × 3840 (1,2–1,6 MB cada uno). Ahora:
  - el navegador recibe copias del tamaño que dibuja la pantalla;
  - las zonas se preparan en orden: ingredientes, propiedades y cierre;
  - una transición espera, como máximo 1,5 s, a que sus imágenes estén decodificadas.
- Medido con emulación móvil al entrar en Jing:
  - imágenes descargadas: **3 115 KB → 1 094 KB** (−65 %);
  - memoria de imágenes decodificadas (estimada): **138 MB → 38 MB**;
  - en red lenta, los ingredientes están listos en **2,2 s en lugar de 4,9 s**.
- En escritorio (1440 × 900), al entrar en Jing:
  - imágenes: **5 006 KB → 1 191 KB**;
  - memoria decodificada: **272 MB → 49 MB**.
- Tus archivos no se han modificado: originales, `generated/`, composiciones JSON, GLB, calibraciones y
  registro de fondos protegidos. Las copias viven en otra carpeta, `public/images/sizes/`, y el original
  sigue siendo el candidato más grande. Por eso un móvil de 430 × 932 a 3× o un portátil a 2× siguen
  recibiendo el original: no hay pérdida.
- Lighthouse no cambia (portada: móvil 72 → 72, escritorio 92 → 92). Lo esperaba: Lighthouse solo carga la
  portada, cuyas imágenes ya estaban bien gestionadas. La mejora está dentro de los rituales.
- **Ninguna medición se ha hecho en un teléfono físico.** Todo lo marcado «emulación» se midió en este PC
  con Chromium, CPU ralentizada 4× y red limitada. La GPU y la memoria son las del escritorio.

Etiquetas: **[Medido]** con herramienta, **[Emulación]** perfil móvil emulado, **[Estimado]** cálculo a
partir de medidas.

---

## 1. Auditoría actualizada

### 1.1 Fondos de cada colección [Medido]

Los `scene-wide` que has rehecho para Sakura, Mehr, Karma, Jing, Hammam y Amsterdam miden ahora
3840 × 2160 en escritorio y 2160 × 3840 en móvil, con 1,0–1,7 MB cada uno. Al decodificarse, cada uno
ocupa **33 MB** (ancho × alto × 4).

| Colección | Zona         | desktop.webp        | mobile.webp         | Copias móviles nuevas (1080 / 1440) |
| --------- | ------------ | ------------------- | ------------------- | ----------------------------------- |
| sakura    | ingredients  | 1920×1080 · 128 KB  | 1080×1620 · 47 KB   | — (ya ≤ 1080)                       |
| sakura    | scene-wide-2 | 3840×2160 · 1099 KB | 2160×3840 · 1337 KB | 346 KB / 451 KB                     |
| sakura    | scene-wide   | 3840×2160 · 1194 KB | 2160×3840 · 1315 KB | 334 KB / 439 KB                     |
| yozakura  | ingredients  | 1920×1080 · 51 KB   | 1080×1620 · 20 KB   | —                                   |
| yozakura  | scene-wide-2 | 1920×1080 · 133 KB  | 941×1672 · 144 KB   | —                                   |
| yozakura  | scene-wide   | 1920×1080 · 228 KB  | 941×1672 · 199 KB   | —                                   |
| ayurveda  | ingredients  | 1920×1080 · 95 KB   | 1080×1620 · 21 KB   | —                                   |
| ayurveda  | scene-wide-2 | 1586×992 · 315 KB   | 941×1672 · 75 KB    | —                                   |
| ayurveda  | scene-wide   | 1672×941 · 186 KB   | 941×1672 · 196 KB   | —                                   |
| mehr      | ingredients  | 1920×1080 · 117 KB  | 1080×1620 · 35 KB   | —                                   |
| mehr      | scene-wide-2 | 3840×2160 · 1255 KB | 2160×3840 · 1354 KB | 353 KB / 467 KB                     |
| mehr      | scene-wide   | 3840×2160 · 1728 KB | 2160×3840 · 1586 KB | 417 KB / 567 KB                     |
| karma     | ingredients  | 1920×1080 · 135 KB  | 1080×1620 · 31 KB   | —                                   |
| karma     | scene-wide-2 | 3840×2160 · 1140 KB | 2160×3840 · 1169 KB | 303 KB / 398 KB                     |
| karma     | scene-wide   | 3840×2160 · 1369 KB | 2160×3840 · 1437 KB | 366 KB / 486 KB                     |
| jing      | ingredients  | 1920×1080 · 96 KB   | 1080×1620 · 27 KB   | —                                   |
| jing      | scene-wide-2 | 3840×2160 · 981 KB  | 2160×3840 · 1360 KB | 339 KB / 452 KB                     |
| jing      | scene-wide   | 3840×2160 · 1209 KB | 2160×3840 · 1201 KB | 310 KB / 409 KB                     |
| hammam    | ingredients  | 1920×1080 · 119 KB  | 1080×1620 · 51 KB   | —                                   |
| hammam    | scene-wide-2 | 3840×2160 · 1360 KB | 2160×3840 · 1348 KB | 343 KB / 454 KB                     |
| hammam    | scene-wide   | 3840×2160 · 1391 KB | 2160×3840 · 1463 KB | 411 KB / 533 KB                     |
| amsterdam | ingredients  | 1920×1080 · 140 KB  | 1080×1620 · 43 KB   | —                                   |
| amsterdam | scene-wide-2 | 3840×2160 · 1295 KB | 2160×3840 · 1238 KB | 315 KB / 415 KB                     |
| amsterdam | scene-wide   | 3840×2160 · 1599 KB | 2160×3840 · 1627 KB | 450 KB / 601 KB                     |

- Los 12 `desktop.webp` de 3840 × 2160 tienen también copias de 1920 y 2560 px.
- El carrusel usa:
  - en móvil, tus `mobile.webp` de 941 × 1672 (90–181 KB);
  - en escritorio, los `desktop.webp` de 1920 × 1080 (102–192 KB), con el original de 4K como candidato
    2×.

  Ya estaba bien dimensionado: no ha hecho falta tocarlo.

### 1.2 Fotografías de ingredientes [Medido]

- 16 archivos, 1 626 KB en total.
- Ayurveda: 2000 × 2000 (≈ 190 KB); el resto: 1024 × 1024 (39–168 KB).
- Se dibujan en un círculo de como máximo 150 px CSS (84–140 px en móvil). Un teléfono a 3× necesita unos
  300–450 px.
- Decodificadas ocupan 87 MB en total: 16 MB cada foto de Ayurveda y 4 MB las demás.
- Copias nuevas de 320 y 480 px: 191 KB las 16 de 320 px.

### 1.3 Elementos decorativos [Medido en navegador, compilación de referencia]

Para cada colección se midió, en el propio ritual, el ancho real en pantalla de cada recorte frente a su
resolución. Perfiles: móvil 390 × 844 a 3× y escritorio 1440 × 900 a 1×. «Sobredimensionado» quiere decir
que el recorte tiene más de 1,33 veces los píxeles que se dibujan.

| Colección | Archivos | Peso    | Montados móvil (sobredim.) | Montados escritorio (sobredim.) | Decodificado móvil → necesario | Decodificado escritorio → necesario |
| --------- | -------- | ------- | -------------------------- | ------------------------------- | ------------------------------ | ----------------------------------- |
| sakura    | 23       | 696 KB  | 27 (17)                    | 54 (54)                         | 4,7 → 2,7 MB                   | 9,0 → 2,1 MB                        |
| yozakura  | 24       | 779 KB  | 43 (31)                    | 115 (113)                       | 8,5 → 4,3 MB                   | 28,8 → 4,7 MB                       |
| ayurveda  | 15       | 721 KB  | 27 (25)                    | 83 (83)                         | 18,3 → 4,0 MB                  | 27,1 → 1,8 MB                       |
| mehr      | 46       | 705 KB  | 17 (11)                    | 35 (31)                         | 2,1 → 1,5 MB                   | 5,6 → 1,5 MB                        |
| karma     | 42       | 3015 KB | 6 (4)                      | 15 (15)                         | 6,8 → 3,4 MB                   | 14,3 → 0,2 MB                       |
| jing      | 60       | 5062 KB | 19 (17)                    | 95 (93)                         | 35,8 → 7,2 MB                  | 170,6 → 8,3 MB                      |
| hammam    | 47       | 816 KB  | 19 (2)                     | 40 (28)                         | 4,0 → 3,4 MB                   | 10,0 → 3,7 MB                       |
| amsterdam | 33       | 4552 KB | 51 (44)                    | 59 (58)                         | 27,5 → 8,3 MB                  | 32,7 → 3,5 MB                       |

- «Montados» cuenta elementos, no archivos: un mismo pétalo puede aparecer varias veces.
- Jing y Amsterdam concentran el exceso. Jing usa recortes de 1024 px que se ven a 100–300 px; Amsterdam
  usa objetos de ~500 px con 150–300 KB cada uno.
- Hay copias para 181 de 290 recortes: los que ahorraban al menos un 25 %.

### 1.4 Peticiones [Medido, emulación móvil 390 × 844 3×, 9 Mbit/s]

Recorrido: portada (Ayurveda) → «Colección siguiente» ×3 (Mehr, Karma, Jing) → «Descubrir ritual» →
propiedades → cierre.

| Momento                      | Antes                                       | Después                                  |
| ---------------------------- | ------------------------------------------- | ---------------------------------------- |
| Carga inicial                | 42 peticiones, 4 919 KB; 3 imágenes, 495 KB | igual (42, 4 924 KB; 3 imágenes, 495 KB) |
| Cada cambio de colección     | 1 imagen nueva (90–156 KB)                  | igual                                    |
| Entrar en el ritual          | 9 imágenes, **3 115 KB**, todas a la vez    | 9 imágenes, **1 094 KB**, por zonas      |
| Pasar a propiedades / cierre | 0 (ya descargado)                           | 0 (ya preparado)                         |
| Descargas duplicadas         | ninguna                                     | ninguna                                  |

- El carrusel ya se comportaba como pides:
  - la colección activa va primero, con prioridad alta;
  - las vecinas llegan cuando la activa ya está;
  - una imagen solo se pide cuando su colección está a un paso;
  - no hay peticiones repetidas.
- En móvil no se descarga ningún recorte exclusivo de escritorio: solo se montan los elementos de la clase
  de pantalla activa.

### 1.5 Memoria y fotogramas lentos (antes)

- Memoria [Estimado: ancho × alto × 4 de cada `<img>` decodificada]:
  - en el ritual de Jing en móvil, 138 MB, de los que 66 MB son solo los dos fondos de 2160 × 3840;
  - en escritorio, 272 MB.
- Fotogramas lentos (más de 50 ms) [Emulación]:
  - entrar en el ritual: uno de ~130 ms en ambas compilaciones (montaje de la escena, no imágenes);
  - cambios de colección y transiciones entre zonas: ninguno.

### 1.6 Otros hallazgos (no corregidos: son tus datos)

- **Calibraciones móviles desactualizadas.** `src/data/mobilePictures.json` calibra los fondos móviles de
  propiedades de Amsterdam, Karma y Mehr medidos a 941 × 1672. Los archivos actuales miden 2160 × 3840, así
  que esas calibraciones se ignoran y se usa el encuadre del manifiesto. El test «every entry names a custom
  picture of the size it was measured on» falla por eso. Hay que medirlas de nuevo o actualizar el tamaño
  si la composición no ha cambiado.
- Archivos que nunca se piden: `scenes/yozakura/generated/scene-wide/mobile.png` (2,3 MB) y los
  `*-old.webp` de Jing. No los he borrado.

---

## 2. Fondos móviles: 1080 × 1920 frente a 1440 × 2560 [Medido]

Se compararon los 12 `mobile.webp` de 2160 × 3840:

- a 1080 y 1440 px de ancho;
- a calidades WebP 70, 75, 80, 85 y 90 (lanczos3, effort 6).

Métrica: SSIM de luminancia frente al original, ambos llevados al tamaño en que se dibujan. Datos en
`tools/perf/images-quality-4.5.json`.

| Variante     | Peso medio | SSIM a tamaño nativo | SSIM en pantalla 2× (~950 px) |
| ------------ | ---------- | -------------------- | ----------------------------- |
| original     | 1 370 KB   | 1                    | 1                             |
| 1080 q80     | 291 KB     | 0,976                | 0,980                         |
| 1080 q85     | 357 KB     | 0,983                | 0,985                         |
| 1440 q80     | 382 KB     | 0,979                | 0,986                         |
| **1440 q85** | **473 KB** | **0,984**            | **0,989**                     |
| 1440 q90     | 623 KB     | 0,989                | 0,992                         |

**Configuración elegida: las dos, a q85, en `srcset` junto al original.** El navegador elige según lo que
mide la pantalla.

| Teléfono (CSS × densidad) | Píxeles del fondo dibujado | Archivo que recibe          |
| ------------------------- | -------------------------- | --------------------------- |
| 360 × 780 a 2×            | ~880 px                    | 1080                        |
| 390 × 844 a 3×            | ~1425 px                   | 1440                        |
| 430 × 932 a 3×            | ~1575 px                   | original 2160 (sin pérdida) |

- Ningún teléfono recibe una imagen con menos píxeles de los que dibuja. Se comprobó en navegador para las
  8 colecciones y 5 perfiles: ninguna imagen por debajo de su resolución (§6.5).
- Capturas a escala de píxel de un teléfono 3×, con original, 1440 q85, 1440 q80 y 1080 q85:
  - `docs/screenshots/phase-4.5/fondo-movil-hammam-propiedades.png`;
  - `docs/screenshots/phase-4.5/fondo-movil-mehr-cierre.png`.

  No aprecio diferencias entre original y 1440 q85; 1080 se ve algo más suave a 3×, por eso solo se usa
  donde la pantalla no necesita más.

**Alternativa que no he aplicado, porque implica pérdida.** Limitar los teléfonos a 1440 px y no ofrecer
nunca el original. Los móviles grandes a 3× ahorrarían unos 900 KB por fondo. A cambio, la imagen se
ampliaría un ~9 % y perdería algo de detalle fino (SSIM 0,94 frente al original en esa pantalla). Si te
interesa, es un cambio de una línea: quitar el original del `srcset` en los fondos móviles.

Se cumplen tus condiciones:

- Si existe un fondo móvil personalizado válido, solo se usan sus copias verticales, nunca las
  horizontales (test «a custom mobile picture keeps its own file…»).
- Sin deformación ni recorte: misma proporción, comprobado en un test.
- Los originales no se tocan.
- Scene Editor:
  - el editor, las composiciones y las calibraciones siguen nombrando el archivo original y sus medidas;
  - la copia es solo un candidato de `srcset`;
  - las copias están fuera de `parallax/`, así que no aparecen en la biblioteca de recursos del editor;
  - `optimize-images --dry-run` sigue informando «39 fondos personalizados protegidos. Ninguno se ha
    modificado».

---

## 3. Carga inteligente

### 3.1 Carrusel

Sin cambios de lógica (ver §1.4). La única novedad: si falla una copia, no se vuelve a pedir y se pasa al
siguiente archivo.

### 3.2 Interior del ritual (`src/experience/zoneLoading.ts`)

1. **Al pulsar «Descubrir ritual»** solo se piden los recursos de ingredientes: fondo, recortes y
   fotografías de los ingredientes. Antes compartían el ancho de banda con los dos fondos pesados.
2. Cuando todo lo de ingredientes está **decodificado**, en un momento ocioso (`requestIdleCallback`) se
   prepara propiedades. Cuando propiedades está lista, cierre. La precarga nunca compite con un fotograma
   de la animación de llegada.
3. **Antes de cada transición**, si las imágenes del destino (o de una zona por la que pasa, por ejemplo
   «Fin» desde ingredientes) no están decodificadas, se piden ya. La transición empieza cuando están listas
   o, como máximo, a los 1,5 s, el mismo límite que el carrusel. La animación no cambia; solo puede empezar
   un poco más tarde, y solo cuando la imagen no ha llegado.
4. Solo se descargan los recursos del ritual seleccionado.
5. **Decodificación previa:**
   - el fondo ya se decodificaba (`decode()`) antes de aparecer;
   - ahora también se decodifican los recortes de cada zona antes de darla por lista, así que no se
     decodifican en el primer fotograma de la transición.
6. En el Scene Editor (`?scene-frame=1`) se sigue cargando todo a la vez y no hay esperas, porque el editor
   salta entre zonas en cualquier momento.

### 3.3 Tamaño servido (`src/experience/imageSizes.ts`)

Los fondos, los recortes y las fotos de ingredientes ofrecen sus copias en `srcset`, con `sizes` igual al
ancho real en que se dibujan:

- fondos: el rectángulo de la escena;
- recortes: `placement.width ×` ese rectángulo;
- ingredientes: el círculo.

---

## 4. Elementos decorativos y parallax

- Copias de 256, 384, 512 y 768 px:
  - **conservan la transparencia** (alfa sin pérdida, color WebP q85);
  - solo se crean si ahorran al menos un 25 %.
- Comparativa sobre fondo de color, en el tamaño en que se ven:
  `docs/screenshots/phase-4.5/recortes-original-vs-copia.png`. Bordes y halos son idénticos.
- No se elimina ningún elemento ni pétalo. El barrido de §6.5 cuenta los mismos elementos decorativos
  antes y después, en las 72 combinaciones de perfil × colección × zona (0 diferencias).
- Sombras, derivas, profundidades y parallax no cambian: mismos nodos, mismo motor de movimiento. Mientras
  una zona espera su turno, los elementos siguen en su sitio y solo falta su `<img>`. La zona no es visible
  mientras tanto.
- Elementos exclusivos de escritorio: ya no se montaban ni descargaban en móvil. Verificado por red.

---

## 5. Restricciones

- GLB:
  - no se ha modificado ningún GLB;
  - KTX2 sigue desactivado (`DEFAULT_TEXTURE_VARIANT = 'original'`).
- No se ha modificado ninguna composición JSON ni `mobilePictures.json`, `sceneImages.json`,
  `carouselImages.json` o `protected-backgrounds.json`.
- Dirección artística, animaciones y transiciones: sin cambios. Lo único nuevo es la espera acotada antes
  de una transición cuyo destino no está listo.
- Scene Editor:
  - sin cambios visuales;
  - carga todo de inmediato, como antes;
  - el código del editor sigue fuera de `dist` (grep vacío).

---

## 6. Validación

Compilaciones comparadas en la misma sesión y alternadas:

- **antes**: `git archive HEAD` (2397baa), servido en 4181;
- **después**: el árbol de trabajo, servido en 4182.

Los datos e imágenes son los mismos en ambas; solo difieren el código y las copias.

### 6.1 Recorrido A/B [Medido; 2 rondas por fila, medianas]

Herramienta `tools/perf/images.js`; datos brutos en `tools/perf/images-ab-4.5.json`.

| Perfil                                                     | Medida                                       | Antes                                   | Después                                      |
| ---------------------------------------------------------- | -------------------------------------------- | --------------------------------------- | -------------------------------------------- |
| Móvil, 9 Mbit/s, caché fría [Emulación]                    | Producto + fondo de portada visibles         | 2,70 s                                  | 2,71 s                                       |
|                                                            | Imágenes al entrar en Jing                   | 3 115 KB                                | **1 094 KB**                                 |
|                                                            | Ingredientes listos tras el clic             | ~0,9 s                                  | **≤ 0,47 s** (listos en la 1.ª comprobación) |
|                                                            | Propiedades lista antes de moverse           | sí                                      | sí                                           |
|                                                            | Memoria de imágenes decodificadas [Estimado] | 138 MB                                  | **38 MB**                                    |
|                                                            | Transferencia del recorrido completo         | 12 875 KB                               | **10 858 KB**                                |
| Móvil, caché caliente [Emulación]                          | Portada                                      | 0,76 s                                  | 0,76 s                                       |
|                                                            | Bytes por red                                | 5 KB                                    | 5 KB                                         |
|                                                            | Memoria decodificada                         | 138 MB                                  | **38 MB**                                    |
| Móvil, red lenta 1,6 Mbit/s 150 ms, caché fría [Emulación] | Portada                                      | 12,2 s                                  | 12,2 s                                       |
|                                                            | Ingredientes listos tras el clic             | **~4,9 s**                              | **~2,2 s**                                   |
|                                                            | Fondo de propiedades 2,5 s después de llegar | **sin cargar** (se veía aparecer tarde) | cargado                                      |
|                                                            | Fondo de cierre al final del recorrido       | **sin cargar**                          | cargado                                      |
| Escritorio 1440 × 900, caché fría                          | Portada                                      | 0,24 s                                  | 0,26 s                                       |
|                                                            | Imágenes al entrar en Jing                   | 5 006 KB                                | **1 191 KB**                                 |
|                                                            | Memoria decodificada [Estimado]              | 272 MB                                  | **49 MB**                                    |
| Escritorio, caché caliente                                 | Memoria decodificada                         | 272 MB                                  | **49 MB**                                    |

**Límite honesto de la red lenta.** A 1,6 Mbit/s, un fondo de 450 KB tarda unos 2,3 s. El script pasa a
propiedades 3 s después de que lleguen los ingredientes, así que la transición agotó la espera de 1,5 s
(empezó a los ~2,5 s del gesto) y la foto terminó de llegar durante la transición. Antes, en el mismo caso,
la foto ni siquiera había llegado 2,5 s después. Una persona que lee los ingredientes unos segundos más ya
la tiene preparada.

### 6.2 Fluidez [Medido, intervalos de `requestAnimationFrame` de más de 50 ms]

| Momento                    | Antes                                                        | Después                                                  |
| -------------------------- | ------------------------------------------------------------ | -------------------------------------------------------- |
| 3 cambios de colección     | 0                                                            | 0                                                        |
| Entrar en el ritual        | 1 de ~130 ms en móvil; 96 + 67 ms en una ronda de escritorio | 1 de ~130 ms en móvil; 158 ms en una ronda de escritorio |
| Ingredientes → propiedades | 0                                                            | 0                                                        |
| Propiedades → cierre       | 0                                                            | 0                                                        |

- El fotograma largo al entrar existe en ambas compilaciones: es el montaje del ritual, no las imágenes.
- En escritorio, la cifra varía entre rondas en las dos compilaciones (con dos rondas, solo una lo
  registra); no veo una diferencia atribuible.
- La ganancia en fluidez de esta fase es indirecta y no la puede medir la emulación: unos 100 MB menos de
  imágenes decodificadas y subidas a GPU en móvil. En un teléfono real eso reduce la presión de memoria y
  las texturas que el compositor tiene que subir. **Hay que confirmarlo en un dispositivo físico.**

### 6.3 Lighthouse 13.6 [Medido; 3 pares alternados; medianas]

Informes en `tools/perf/lighthouse-4.5/` y resumen en `summary.json`.

| Perfil     | Medida        | Antes           | Después         |
| ---------- | ------------- | --------------- | --------------- |
| Móvil      | Puntuación    | 72 (69, 72, 72) | 72 (71, 73, 72) |
|            | LCP           | 2 443 ms        | 2 444 ms        |
|            | TBT           | 1 088 ms        | 1 047 ms        |
|            | Transferencia | 4 919 KB        | 4 924 KB        |
| Escritorio | Puntuación    | 92 (91, 95, 92) | 92 (92, 93, 92) |
|            | LCP           | 203 ms          | 203 ms          |
|            | TBT           | 237 ms          | 224 ms          |

- Diferencias dentro del ruido.
- El bundle principal crece **4,4 KB gzip**: el manifiesto compacto de copias más el código nuevo. En una
  primera versión crecía 14,5 KB y lo reduje.

### 6.4 Caché fría y caliente

Están en §6.1. Con caché caliente, en ambas compilaciones no se descarga nada. La memoria decodificada baja
igual, porque depende del tamaño elegido y no de la red.

### 6.5 Barrido funcional con Playwright [Medido]

Herramienta `tools/perf/imagesSweep.js`; datos en `tools/perf/images-sweep-4.5.json`. Se recorrieron las 8
colecciones, entrando desde el carrusel, por sus 3 zonas, en tres perfiles:

- teléfono 390 × 844 a 3×;
- teléfono 360 × 780 a 2×;
- escritorio 1440 × 900.

Resultados:

- Ningún error HTTP (≥ 400) ni de consola, ni antes ni después.
- Las 72 zonas tienen su fondo decodificado y todos sus recortes con imagen.
- Mismo número de elementos decorativos antes y después en las 72 combinaciones.
- Resolución elegida, comprobada en 8 colecciones × 5 perfiles (añadiendo 430 × 932 a 3× y 1440 × 900 a
  2×): **0 imágenes** dibujadas con menos píxeles de los necesarios.
- Capturas de cada zona en `docs/screenshots/phase-4.5/{before,after}/<perfil>/<colección>-<zona>.jpg`.
- Comparativas lado a lado: `comparativa-phone-amsterdam-closing.jpg`, `comparativa-phone-jing-properties.jpg`
  y `comparativa-desktop-hammam-properties.jpg`. Son idénticas salvo la posición de los pétalos en deriva.

### 6.6 Comprobaciones de código

| Comprobación                           | Resultado                                                                                                                                                             |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript (`vue-tsc -b`)              | sin errores                                                                                                                                                           |
| ESLint (`src tests tools`)             | sin errores ni avisos                                                                                                                                                 |
| Prettier (`src tests`)                 | limpio, salvo `src/data/experiences/sakura.ts`, que ya estaba así en HEAD (no lo he tocado)                                                                           |
| Vitest                                 | 458 tests, **447 pasan**. Los 11 tests nuevos de `tests/imageLoading.test.ts` pasan. Los 11 que fallan son los mismos que fallan en HEAD sin mis cambios (ver abajo). |
| Build                                  | correcto; `dist` sin código del editor                                                                                                                                |
| `npm run optimize:images -- --dry-run` | nada que regenerar; 39 fondos protegidos intactos                                                                                                                     |

Los 11 fallos de Vitest vienen de tus datos actuales (también fallan en `git archive HEAD`):

- 6 tests de experiencias esperan el archivo fuente `scene-wide-2.webp`, que ya no existe (se usa su
  `generated/…/desktop.webp`);
- 2 tests de calibración: los de §1.6, y el producto de Sakura en propiedades queda fuera de la pantalla en
  el teléfono de prueba;
- un test espera composiciones sin `look`;
- un test espera Ayurveda móvil sin blur;
- un test espera sombras sin `offsetY`.

---

## 7. Archivos

Nuevos:

- `tools/image-sizes.mjs`:
  - genera las copias (`npm run optimize:sizes`);
  - `--check` lista las desactualizadas;
  - `--force` las rehace todas.
- `tools/image-sizes-registry.json`: hash y tipo de cada original.
- `src/data/imageSizes.json`: manifiesto compacto que lee el sitio.
- `public/images/sizes/**`: 530 copias, 33 MB. El total sirve a todos los perfiles; cada visitante solo
  descarga las que necesita.
- `src/experience/imageSizes.ts` y `src/experience/zoneLoading.ts`.
- `tests/imageLoading.test.ts`.
- `tools/perf/images.js` e `imagesSweep.js`, más los datos de §6.
- Lighthouse en `tools/perf/lighthouse-4.5/`.

Modificados:

- `photoVariants.ts`;
- `SceneBackdrop.vue`, `ParallaxScene.vue`, `IngredientPortrait.vue` y `CarouselBackdrop.vue`;
- `useZoneNavigation.ts` (opción `prepare`);
- `RitualScene.vue`;
- `package.json` (script `optimize:sizes`).

**Si cambias una imagen:**

1. Ejecuta `npm run optimize:sizes`. Solo rehace las copias de lo que ha cambiado.
2. Si no lo haces:
   - el test de `--check` falla;
   - si la imagen cambió de tamaño, el sitio ignora sus copias y usa el original;
   - si mide lo mismo, se seguirían sirviendo las copias antiguas hasta regenerarlas.

## 8. Pendiente (necesita un teléfono físico)

- Medir en un dispositivo real:
  - la memoria del proceso de GPU;
  - la fluidez al entrar en un ritual y en las transiciones.
- Si quieres más ahorro en móviles grandes a 3×, decidir la alternativa de §2, que tiene pérdida leve.
