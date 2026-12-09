# Fase 4.4 — Texturas KTX2 / Basis Universal en los modelos GLB (piloto: Ayurveda y Amsterdam)

Fecha: 9 de diciembre de 2026. Punto de partida: commit `40781ce` más la fase 4.3.1 aprobada. Sin
commits ni despliegues. **Producción sigue cargando los GLB originales** hasta que apruebes los
resultados.

**Alcance.** Versiones optimizadas de dos GLB (Ayurveda, referencia visual; Amsterdam, el más
pesado), integración de `KTX2Loader` con la carga de la fase 4.2, un comparador solo para
desarrollo, mediciones y la herramienta para regenerar los archivos.

**No se ha tocado:**

- los 8 GLB originales (SHA-256 idénticos antes y después);
- la geometría, las proporciones y las propiedades de los materiales;
- las fotografías, el carrusel, el Scene Editor y las composiciones JSON;
- el parallax, las animaciones y las transiciones;
- la resolución del canvas y el antialiasing;
- los recursos de Sakura y Yozakura que estás preparando;
- los otros seis modelos, que no se han convertido.

Tampoco se usan Draco ni Meshopt.

**Etiquetas:**

- **[Medido]:** con la herramienta y el perfil indicados.
- **[Estimado]:** cálculo o razonamiento, sin medición directa.

**Perfiles.** Todas las cifras son de Chromium (Playwright) con compilaciones de producción
servidas con `vite preview`:

- **«Móvil»:** emulación a 390 × 844, DPR 3 y CPU 4× más lenta. En las pruebas de carga, además,
  red limitada a 9 Mbit/s y 60 ms de latencia. **No es un teléfono:** la GPU es la del ordenador
  (formato BC7), sin ASTC ni ETC2.
- **«Escritorio»:** 1440 × 900, sin limitación.

## 1. Resumen y recomendación

**Recomendación: estrategia híbrida.**

| Modelo                                                                    | Propuesta                                          |
| ------------------------------------------------------------------------- | -------------------------------------------------- |
| **Ayurveda**                                                              | **Mantener el original (PNG).**                    |
| **Amsterdam**                                                             | **KTX2** (con las texturas duplicadas fusionadas). |
| Mehr, Karma, Yozakura, Sakura (en móvil se cargan al inicio con Ayurveda) | Mantener PNG.                                      |
| Jing, Hammam (se cargan después)                                          | Candidatos a KTX2, solo tras tu aprobación.        |

Por qué [Medido]:

- **Ayurveda en KTX2 retrasa la primera aparición del producto** sin ganar descarga:
  - **Retraso:** +99 ms en escritorio y +251 ms en móvil con caché fría; +100–140 ms con caché
    caliente.
  - **Descarga:** el GLB baja solo 75 KB, mientras el transcodificador (281 KB transferidos)
    compite por la red justo en el momento más crítico.
  - **Lo que se pierde:** ≈ 15 MB de memoria de texturas.
- **Amsterdam en KTX2 compensa:**
  - **Descarga:** 2324 → 1114 KB. Incluso sumando el transcodificador son −929 KB.
  - **GPU:** −15,2 MB de memoria de texturas estimada.
  - **Primera aparición:** en móvil con caché fría Amsterdam está listo 0,9 s antes que con el
    original.
  - **Coste:** el primer uso de KTX2 añade ≈ 75–100 ms de trabajo en los workers, fuera del hilo
    principal.
- **Calidad:** no hay diferencias visibles en las etiquetas ni en las letras doradas. El error
  máximo en los primeros planos es de 17–28 niveles sobre 255, solo en los bordes de las letras.

**Sigue pendiente** probarlo en un iPhone y en un Android reales (ver §9 y §10).

**Si prefieres riesgo cero en Safari antes de esa prueba**, hay una alternativa sin KTX2:
Amsterdam solo con las texturas duplicadas fusionadas (PNG).

- Ahorra 605 KB de descarga.
- No necesita transcodificador.
- No reduce la memoria de GPU.

## 2. Análisis de las texturas

### Inventario [Medido]

| Modelo    | GLB     | Texturas                                                                                         | Memoria GPU estimada (RGBA8 + mipmaps) [Estimado] |
| --------- | ------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Ayurveda  | 1265 KB | 6: etiqueta 1500², madera (color, rugosidad, normal) 1024×512 y dos rampas 8×1024                | 19,5 MB                                           |
| Amsterdam | 2324 KB | 9: etiqueta 1500², ilustración 1500², rampa 8×1024 y oro cepillado (color, rugosidad, normal) ×2 | 30,9 MB                                           |

El color se trata como sRGB y los datos (rugosidad, normales) como lineales. Ninguna textura
tiene transparencia real.

En Amsterdam, las texturas del oro de Karma y las de Mehr son **bit a bit idénticas** (604 KB
duplicados dentro del mismo archivo). La caché de texturas de la fase 4.2 ya las compartía en la
GPU, así que fusionarlas reduce la descarga, no la memoria.

### ETC1S frente a UASTC, por textura [Medido]

Medición con `npm run optimize:models -- ayurveda amsterdam --evaluate`, sobre el nivel 0
decodificado frente al PNG original. PSNR más alto significa más fiel. «Máx.» es el mayor error
por canal, sobre 255.

| Textura                     | Tamaño    | ETC1S: KB / PSNR / máx. | UASTC: KB / PSNR / máx. | Elegido (KB)         |
| --------------------------- | --------- | ----------------------- | ----------------------- | -------------------- |
| Ayurveda: etiqueta          | 1500×1500 | 46 / 36,5 dB / 110      | 156 / 57,3 dB / 17      | UASTC (156)          |
| Ayurveda: madera, color     | 1024×512  | 72 / 40,3 dB / 15       | 474 / 54,1 dB / 3       | UASTC RDO 0,5 (323)  |
| Ayurveda: madera, rugosidad | 1024×512  | 90 / 40,5 dB / 19       | 424 / 58,6 dB / 4       | UASTC RDO 0,5 (234)  |
| Ayurveda: madera, normal    | 1024×512  | 45 / 40,4 dB / 18       | 414 / 52,3 dB / 6       | UASTC RDO 0,25 (305) |
| Ayurveda: rampas 8×1024     | 8×1024    | 1 / 45–46 dB / 3–5      | 3–5 / 62–64 dB / 2      | UASTC                |
| Amsterdam: etiqueta         | 1500×1500 | 36 / 40,0 dB / 127      | 107 / 59,2 dB / 14      | UASTC (107)          |
| Amsterdam: ilustración      | 1500×1500 | 142 / 36,3 dB / 134     | 495 / 48,2 dB / 24      | UASTC (495)          |
| Oro: normal                 | 1024×512  | 8 / 45,7 dB / 8         | 355 / 57,6 dB / 3       | UASTC RDO 0,25 (211) |
| Oro: color                  | 1024×512  | 43 / 46,0 dB / 7        | 396 / 55,6 dB / 3       | ETC1S (43)           |
| Oro: rugosidad              | 1024×512  | 54 / 46,8 dB / 9        | 417 / 61,0 dB / 3       | ETC1S (54)           |

**Regla aplicada:**

- **Etiquetas, ilustraciones y normales:** siempre UASTC.
  - En las etiquetas, ETC1S deja bandas y halos en las letras (error de hasta 134 niveles):
    descartado.
  - Las normales usan RDO 0,25. Un error en una normal se ve como un brillo falso en el relieve.
- **ETC1S solo donde no se distingue del original:** PSNR ≥ 45 dB y error máximo ≤ 10. Solo lo
  cumplen el color y la rugosidad del oro cepillado: un 85 % más ligeros, sin diferencia
  apreciable en los reflejos.
- **Datos con ruido** (la madera): UASTC con RDO 0,5, ≈ 48 dB.

Todas las texturas conservan su resolución, con mipmaps completos y supercompresión (zstd en
UASTC, BasisLZ en ETC1S). La
configuración está en `tools/ktx2-textures.json`.

**UASTC no reduce la descarga de las etiquetas.** Los PNG de las etiquetas son muy compresibles
(grandes zonas lisas) y UASTC pesa algo más: Ayurveda 119 → 156 KB, Amsterdam 93 → 107 KB. Su
beneficio es la GPU: 11,4 → 2,9 MB por etiqueta [Estimado], 4× menos.

## 3. Amsterdam: original, sin duplicados y KTX2 [Medido]

Medianas de 3 rondas en orden rotativo (`tools/perf/texturesLoad.js`). La variante «solo sin
duplicados» se generó con `--png` y no necesita transcodificador.

| Amsterdam                                       | Original | Sin duplicados (PNG) | KTX2, primer uso (híbrida) | KTX2, transcodificador ya activo |
| ----------------------------------------------- | -------- | -------------------- | -------------------------- | -------------------------------- |
| GLB                                             | 2324 KB  | 1719 KB (−26 %)      | 1114 KB (−52 %)            | 1114 KB                          |
| Más transcodificador (primera visita)           | —        | —                    | +281 KB → 1395 KB          | (ya descargado)                  |
| Memoria de texturas, escritorio con 8 productos | 130,8 MB | 130,8 MB             | 115,6 MB (−15,2)           | 101,0 MB (incluye Ayurveda)      |
| Móvil, caché fría: del 1.er clic a listo        | 2565 ms  | 2003 ms              | 1660 ms                    | 1314 ms                          |
| Móvil, caché caliente: ídem                     | 371 ms   | 350 ms               | 503 ms                     | 336 ms                           |
| Escritorio, decodificación (parse)              | 24 ms    | 21 ms                | 123 ms                     | 48 ms                            |
| Escritorio, preparación en GPU (prepare)        | 31 ms    | 33 ms                | 42 ms                      | 45 ms                            |

Cómo se reparte cada beneficio:

- **Fusionar duplicados:** −605 KB de descarga, sin coste y sin efecto en la GPU, porque la
  caché 4.2 ya compartía esas texturas en memoria.
- **KTX2:**
  - otros −605 KB de GLB, de los que hay que descontar los 281 KB del transcodificador la primera
    vez;
  - toda la reducción de memoria de GPU;
  - en red lenta, el producto llega antes porque pesa menos.
- **Coste de KTX2 en el primer modelo que lo usa:** ≈ 75–100 ms en escritorio, porque los
  workers se crean y compilan el transcodificador. Se ve en la decodificación de 123 ms frente a
  48 ms. Con caché caliente en móvil ese coste ya no lo compensa la descarga: 503 frente a
  371 ms.
- **En el recorrido medido no hay diferencia visible:** en todas las variantes Amsterdam estaba
  listo antes de llegar al centro (3 cambios de 1,6 s). La diferencia aparecería con una red más
  lenta o con una navegación más rápida.

Al convertir solo Amsterdam, sus texturas de oro en KTX2 ya no se comparten con las de Mehr y
Karma en PNG: 36 texturas en la GPU frente a 33, unos 2 MB más en BC7 [Estimado]. La cifra de
−15,2 MB ya lo incluye.

## 4. Ayurveda y la primera aparición del producto [Medido]

`rituals:ready:ayurveda`, desde la navegación hasta Ayurveda en escena. Medianas de 3 rondas.

| Ayurveda listo        | Original | Ayurveda KTX2 (todo KTX2) | Híbrida (Ayurveda PNG) |
| --------------------- | -------- | ------------------------- | ---------------------- |
| Móvil, caché fría     | 2534 ms  | 2785 ms (+251)            | 2529 ms                |
| Móvil, caché caliente | 840 ms   | 981 ms (+141)             | 809 ms                 |
| Escritorio, fría      | 273 ms   | 372 ms (+99)              | 277 ms                 |
| Escritorio, caliente  | 211 ms   | 313 ms (+102)             | 213 ms                 |

**Causas:**

- **La decodificación pasa a ser mucho más lenta:**
  - escritorio: 33 → 142 ms;
  - móvil: 59 → 150 ms en frío y 82 → 242 ms en caliente.
  - Incluye crear los workers, compilar el WebAssembly y transcodificar 2,25 Mpx de etiqueta.
- **El GLB llega más tarde en móvil frío:** termina en 2530 ms frente a 2339 ms, aunque pesa
  75 KB menos. El transcodificador se descarga a la vez y comparte la red.
  - Esta solapación es intencionada (`warmUp`): con red rápida adelanta el transcodificador (la
    decodificación en escritorio bajó de 153 ms, en la primera tanda sin `warmUp`, a 142 ms). Con
    red limitada le quita ancho de banda al primer GLB. En la híbrida no afecta a Ayurveda,
    porque el transcodificador se pide con Amsterdam.

**Conclusión:** conviene mantener Ayurveda en su formato original. Es el primer producto que se
ve y su versión KTX2 solo ahorra GPU (≈ 15 MB). Ese ahorro no compensa retrasar su aparición
100–250 ms.

## 5. Coste del transcodificador [Medido]

| Concepto                                         | Escritorio                    | Móvil                           |
| ------------------------------------------------ | ----------------------------- | ------------------------------- |
| Transferencia primera visita                     | 281 KB                        | 281 KB                          |
| Transcodificador listo (`rituals:ktx2-init`)     | 198 ms fría / 128 ms caliente | 1714 ms fría / 750 ms caliente  |
| Trabajo en workers (todo KTX2 frente a original) | 247 → 494 ms (+247)           | 341 → 601 ms (+260)             |
| Trabajo en workers (híbrida, solo Amsterdam)     | 247 → 431 ms (+184)           | —                               |
| Hilo principal: tareas > 50 ms                   | 0 → 0 (la más larga 48 ms)    | 3 → 3 (la más larga 132–138 ms) |
| Hilo principal: tiempo total                     | 451 → 419 ms (ruido)          | 1594 → 1681 ms                  |

- **Transferencia:** el chunk de `KTX2Loader` (24 KB), `basis_transcoder.js` (15 KB) y el
  `.wasm` (242 KB). Comprimidos por el servidor; sin comprimir son 59 + 58 + 527 KB.
- **«Listo»:** mide desde la navegación.
- **Workers:** incluye otros workers del navegador; la diferencia es la que aporta KTX2.
- **Móvil, solo Amsterdam:** no aparece porque Amsterdam se carga fuera de esa ventana.

**Cuándo se descarga el transcodificador:**

- **Una sola vez:** lo comparten todos los productos.
- **Solo si un producto lo necesita:** con los originales no se pide nada. Comprobado:
  producción no descarga ni el chunk ni el transcodificador.
- **Con caché caliente:** el servidor revalida con 304, unos 300 B por archivo.
- **Transcodificación:** ocurre en 2 workers, fuera del hilo principal, y no añade tareas
  largas. El trabajo extra de los workers está en la tabla.

**Fluidez** (A/B de recorrido completo, `tools/perf/textures.js`; medianas de 3 rondas):

- p95 de fotograma idéntico (4,3 ms) en carga, cambios de colección y zonas de Ayurveda.
- Fotogramas > 33 ms durante la carga en móvil: 7 → 5.
- Cambio hacia Amsterdam en móvil: CPU 33,4 → 29,2 % y 1 → 0 tareas largas.
- Ingredientes → propiedades → cierre: sin cambios (CPU ±1 punto).

## 6. Memoria de GPU [Medido: llamadas WebGL · Estimado: memoria del driver]

`tools/perf/gpuTextures.js` intercepta las llamadas WebGL y contabiliza dos cosas:

- **Residente:** el almacenamiento reservado por textura (todos sus niveles), según los bytes por
  píxel de su formato.
- **Subido:** los bytes enviados con `tex(Sub)Image` y `compressedTex(Sub)Image`.

Ninguna de las dos lee la memoria real del driver, que puede añadir alineación o copias. Por eso
son estimaciones basadas en llamadas medidas.

| Escritorio, 8 productos | Residente estimada | Subido acumulado | Formatos reales                                              |
| ----------------------- | ------------------ | ---------------- | ------------------------------------------------------------ |
| Original                | 130,8 MB           | 101,1 MB         | RGBA8 / sRGB8_A8                                             |
| Todo KTX2               | 101,0 MB (−23 %)   | 81,9 MB          | Ayurveda y Amsterdam en **BC7** (sRGB y lineal); resto igual |
| Híbrida                 | 115,6 MB (−12 %)   | —                | Amsterdam en BC7                                             |

- **Las cifras incluyen las fotografías del escenario y las texturas externas**, no solo los GLB.
- **«Subido» es menor que «residente»** porque los mipmaps de los PNG se generan en la GPU
  (`generateMipmap`) y no se suben.
- **Formato real:** en este equipo Chromium elige BC7 tanto para UASTC como para ETC1S. En
  móviles sería ASTC o ETC (ver §9).

## 7. Comparación visual [Medido]

**Método.** El mismo reloj virtual de las fases 4.3 y 4.3.1: todas las animaciones avanzan en el
mismo instante en las dos variantes. Amsterdam se precarga antes de congelar el reloj. Hay 44
pares original/KTX2:

- **Carrusel:**
  - Ayurveda en reposo y saliendo, con 3 ángulos;
  - Amsterdam llegando, con 3 ángulos más el reposo;
  - vuelta a Ayurveda.
- **Experiencia de Ayurveda:**
  - entrada;
  - ingredientes → propiedades;
  - propiedades → cierre.
- **Perfiles:** escritorio DPR 2 y móvil DPR 3.
- **Primeros planos:** escritorio DPR 4 (5760 × 3600) de los dos productos en reposo y de cada
  zona.

Iluminación: la escena del carrusel de cada colección y la luz de cada zona de la experiencia.

**Resultados:**

- **Pares original/KTX2:** en 42 de 44, diferencia media ≤ 0,36 niveles, y como máximo un 0,34 % de
  los píxeles cambia más de 8 niveles (≤ 0,14 % salvo un fotograma). Las diferencias se
  concentran en las letras y en la veta de la madera.
- **Pasada de control** (original contra original, mismo método): 0 en casi todos los pares. Lo
  medido es, por tanto, la compresión real, y es muy pequeña.
- **Los 2 pares restantes no se deben a las texturas:**
  - `desktop-ing-prop-f030`: la fotografía del suelo de la zona de propiedades aún no se había
    pintado. El control muestra el mismo efecto en `f060`.
  - `mobile-enter-f040`: el fundido del fondo DOM está desfasado un fotograma. El mapa de
    diferencias es negro sobre el tarro.

**Letras doradas y texto pequeño (DPR 4):**

| Recorte                                    | Error máximo / medio (sobre 255) |
| ------------------------------------------ | -------------------------------- |
| Ayurveda: «RITUALS...» y emblema dorado    | 28 / 0,30                        |
| Amsterdam: «RITUALS...» dorado             | 21 / 0,13                        |
| Amsterdam: «amsterdam collection» (≈ 8 px) | 17 / 0,09                        |

Ampliado al 200 %, el texto es igual de nítido. El mapa de diferencias (×8) solo muestra un
contorno tenue en los bordes de las letras. El oro cepillado de las tapas (ETC1S en color y
rugosidad) conserva las vetas y el reflejo.

**Capturas** (carpeta `.playwright-mcp/perf44/`, ignorada por git; original a la izquierda,
KTX2 a la derecha):

- `pares/*.png`: carrusel y zonas en escritorio y móvil.
- `closeup-ayurveda-rest-pair.png` y `closeup-amsterdam-rest-pair.png`: primeros planos.
- `crop-*-gold.png` y `crop-amsterdam-rest-logo.png`: letras doradas al 200 %, con original,
  KTX2 y diferencias.
- `vis/` (todos los fotogramas), `vis-self/` (control) y `fallback/` (§8).

## 8. Fallbacks y robustez [Medido]

Compilación KTX2 de producción, escritorio. En todos los casos la página funciona y la consola
solo muestra los avisos esperados de `[rituals] … trying the next source`.

| Caso                                                   | Resultado                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Normal                                                 | Ayurveda y Amsterdam en BC7, 36 texturas, sin errores                          |
| GLB optimizado no disponible (404 o red)               | Carga el GLB original de cada uno                                              |
| Transcodificador no disponible                         | Carga el GLB original de cada uno (corregido en esta fase, ver abajo)          |
| Chunk de `KTX2Loader` no disponible                    | Carga el original; el chunk se reintenta con el siguiente producto             |
| KTX2 corrupto (cabeceras borradas)                     | Ayurveda vuelve al original; Amsterdam sigue en KTX2                           |
| Dispositivo sin formatos comprimidos                   | Carga directamente los originales (no pide ni el chunk ni el transcodificador) |
| Ídem en la híbrida / en «solo sin duplicados»          | Originales / el GLB sin duplicados (no necesita KTX2)                          |
| Sin WebGL                                              | Fallback HTML de la fase 4.2, sin peticiones de modelos                        |
| Movimiento reducido                                    | Igual que normal                                                               |
| Navegación rápida (10 clics a 120 ms durante la carga) | Sin errores; termina en la colección correcta                                  |
| Segunda visita                                         | Todo desde la caché HTTP (304)                                                 |
| Producción con `?texturas=ktx2`                        | Ignorado: carga los originales                                                 |

**Error encontrado y corregido.** Si el transcodificador no se podía descargar, `GLTFLoader`
cargaba el GLB optimizado sin sus texturas (solo un error en consola) y el producto se veía sin
etiqueta. Ahora:

- **El transcodificador se espera antes de decodificar:** si falla, se carga el original.
- **Un archivo KTX2 con alguna textura sin decodificar se rechaza** y también se carga el
  original.

Comprobado con el transcodificador bloqueado y con un archivo corrupto.

## 9. Limitaciones de las mediciones

- **Safari, iOS y GPU móviles no se han podido medir.** Playwright no puede lanzar WebKit en este
  equipo, porque la versión de la biblioteca no coincide con la del navegador instalado, y no hay
  teléfono conectado. Lo que dice la documentación, sin comprobar aquí [Estimado]:
  - **iPhone con Safari:** ofrece ASTC (A8 o posterior), y `KTX2Loader` transcodifica UASTC a
    ASTC 4×4 con la misma calidad que BC7 y 1 B/px. ETC1S se transcodifica a ETC1/ETC2 RGB, que
    ocupa 0,5 B/px y tiene una calidad similar.
  - **Android sin ASTC (poco común hoy):** UASTC se transcodificaría a ETC2. Es de menor calidad
    que BC7/ASTC y podría verse en las letras. Hay que comprobarlo en un teléfono.
  - **Medidas de textura no múltiplo de 4:** los niveles de mipmap de 1500 px (375, 187…) no son
    múltiplos de 4. Chromium los acepta en BC7. Si algún navegador estricto los rechazara, la
    textura fallaría y, con la corrección de §8, se cargaría el original. El script permite
    reescalar a potencia de dos (`resize: "pot"`), aunque no se ha usado para no tocar la
    resolución.
- **La emulación móvil no es un teléfono.** La CPU se ralentiza 4× y la red se limita, pero la
  GPU, la memoria y el WebAssembly son los del ordenador. En un teléfono real la compilación del
  transcodificador y la transcodificación costarán más que lo medido.
- **La red de las pruebas es local.** Las ventajas de descarga solo se ven en el perfil con red
  limitada (9 Mbit/s).
- **Compresión HTTP:** `vite preview` comprime el `.wasm` (527 → 242 KB) pero no los `.glb`. Si
  el hosting de producción comprime los GLB, el PNG (ya comprimido) y el KTX2 (zstd) apenas
  cambiarían, pero los datos geométricos sí.
- **Memoria de GPU:** son estimaciones basadas en llamadas WebGL medidas, no lecturas del driver
  (§6).
- **Ruido:** son 3 rondas por variante y las diferencias de menos de ≈ 20 ms en escritorio están
  dentro del ruido.

## 10. Cómo probar ambas versiones en un teléfono físico

El teléfono y el ordenador deben estar en la misma red Wi-Fi.

**Con el servidor de desarrollo (lo más rápido).**

1. Arranca el servidor accesible desde la red local: `npm run dev -- --host`. Vite muestra la
   dirección, por ejemplo `Network: http://192.168.1.50:5173/`. La primera vez, Windows puede
   pedir permiso en el cortafuegos para Node.js: acéptalo solo para redes privadas.
2. En el teléfono, abre las tres variantes:
   - original: `http://192.168.1.50:5173/?texturas=original`
   - todo KTX2: `http://192.168.1.50:5173/?texturas=ktx2`
   - **híbrida recomendada:** `http://192.168.1.50:5173/?texturas=ktx2&ktx2=amsterdam`
3. Para la nitidez, compara Ayurveda y Amsterdam en reposo, acercando el teléfono. Para la
   fluidez, recorre el carrusel hasta Amsterdam y entra en Ayurveda.

**Con compilaciones de producción (tiempos realistas).**

```sh
npx vite build --outDir dist-original
VITE_TEXTURES=ktx2 npx vite build --outDir dist-ktx2
VITE_TEXTURES=ktx2 VITE_KTX2_MODELS=amsterdam npx vite build --outDir dist-hibrida
npx vite preview --host --outDir dist-original --port 4181
npx vite preview --host --outDir dist-ktx2 --port 4182
npx vite preview --host --outDir dist-hibrida --port 4183
```

Después abre `http://<IP>:4181/`, `:4182/` y `:4183/`. Para medir en frío, usa una pestaña
privada.

**Consola remota:**

- **iPhone:** activa _Ajustes → Safari → Avanzado → Inspector web_, conecta el iPhone por cable a
  un Mac y usa _Safari → Desarrollo_.
- **Android:** `chrome://inspect` en el ordenador, con el teléfono conectado por USB y la
  depuración USB activa.

En la consola puedes ejecutar:

- tiempos:
  `performance.getEntriesByType('measure').filter(m => m.name.startsWith('rituals:')).map(m => [m.name, Math.round(m.duration)])`;
- formatos comprimidos del dispositivo:
  `document.createElement('canvas').getContext('webgl2').getSupportedExtensions().filter(e => /compressed|compression/.test(e))`.

Si no aparece ninguno, el teléfono carga los originales.

Los parámetros `?texturas` y `?ktx2` solo existen en desarrollo. Las compilaciones usan
`VITE_TEXTURES` y `VITE_KTX2_MODELS`.

## 11. Integración en Three.js

- **Un solo `KTX2Loader`** para todo el mundo WebGL (`src/three/models/ktx2Textures.ts`):
  - **2 workers**, `detectSupport` con el renderer real y transcodificador servido por Vite junto
    al cargador (siempre de la misma versión que three).
  - **Carga diferida:** el chunk y el transcodificador solo se piden cuando un producto necesita
    KTX2, y empiezan a descargarse al pedir ese GLB (`warmUp`).
  - **Ciclo de vida:** se libera con el mundo.
- **Detección del formato:** sin ASTC, BPTC, ETC ni S3TC no se usa KTX2, porque transcodificar a
  RGBA no ahorraría GPU. Las fuentes se eligen así: optimizado primero y original después
  (`modelSources.ts`). Un GLB optimizado sin texturas KTX2 (solo sin duplicados) no necesita
  formatos comprimidos.
- **Fase 4.2:**
  - las descargas pasan por la misma cola priorizada (`ModelDownloads`), y la preparación
    progresiva no cambia;
  - la caché de texturas compartidas identifica las KTX2 por sus bytes.
- **Error encontrado durante la integración.** `KTX2Loader` transfiere al worker el buffer de
  cada imagen y lo deja vacío. Con dos productos, la caché confundía texturas del mismo tamaño:
  Amsterdam mostraba la etiqueta de Ayurveda. Ahora los bytes se leen del buffer del GLB, con su
  desplazamiento, y hay una prueba de regresión.
- **Marcas User Timing** (solo diagnóstico): `rituals:parse:<id>`, `prepare:<id>`, `ready:<id>` y
  `ktx2-init`.

## 12. Regenerar tras editar un modelo en Blender

Herramientas:

- [KTX-Software](https://github.com/KhronosGroup/KTX-Software) 4.3 o posterior (aquí la 4.4.2
  oficial, firmada por The Khronos Group), con el comando `ktx`;
- `@gltf-transform/core` y `@gltf-transform/extensions` (devDependencies);
- `sharp`.

Pasos:

1. Exporta el GLB desde Blender a `public/models/` con el mismo nombre. El original nunca se
   modifica.
2. Comprueba qué está desactualizado: `npm run optimize:models -- --check`. Las pruebas también
   fallan si el SHA-256 del original cambió.
3. Regenera: `KTX=<ruta a ktx.exe> npm run optimize:models -- amsterdam` (o `ktx` en el PATH).
   Escribe tres cosas:
   - `public/models/optimized/<archivo>.glb`;
   - la entrada en `src/data/optimizedModels.json`, con el SHA-256 del original;
   - el informe por textura `tools/perf/ktx2/<id>.json`.
4. Si cambian las texturas, evalúa los presets con
   `npm run optimize:models -- amsterdam --evaluate`. Muestra PSNR y error máximo por preset y no
   escribe nada. Ajusta `tools/ktx2-textures.json` (por nombre de textura: `uastc`,
   `uastc-rdo-0.25`, `uastc-rdo-0.5`, `etc1s` o `png` para dejarla sin comprimir).
5. Revisa el resultado en desarrollo con `?texturas=ktx2`.

**Para un modelo nuevo**, añade una entrada en `models` de `tools/ktx2-textures.json` con su
`source`. Las texturas no listadas usan el preset por defecto de su función: color → UASTC,
normal → UASTC RDO 0,25, datos → UASTC RDO 0,5.

Opciones del script:

- `--png`: solo fusiona duplicados, sin KTX2;
- `--out=<carpeta>`: experimentos, sin tocar el manifiesto.

## 13. Próximos pasos (requieren tu aprobación)

1. **Prueba en teléfonos reales** (iPhone con Safari y un Android), con la variante híbrida y los
   originales (§10).
2. **Si la apruebas, adoptar la híbrida en producción:**
   - quitar Ayurveda del manifiesto (borrar su entrada y su archivo optimizado);
   - cambiar `DEFAULT_TEXTURE_VARIANT` a `'ktx2'`.
3. **Valorar Jing y Hammam** con el mismo criterio, ya que se cargan cuando el transcodificador
   suele estar activo.
   - Mehr, Karma, Yozakura y Sakura se cargan al inicio en móvil, junto a Ayurveda. Convertirlos
     adelantaría el transcodificador al arranque.
   - Si algún día se convierten Karma y Mehr con los mismos presets, el oro volvería a
     compartirse con Amsterdam. Habría que verificar que los bytes salen idénticos.
4. **Mejora posible, no implementada:** precalentar los workers (compilar el WebAssembly) en un
   momento ocioso. Quitaría ≈ 75 ms del primer modelo KTX2 en escritorio.

## Validación [Medido]

- **Comprobaciones de código y compilación:**
  - `vue-tsc -b`: sin errores.
  - `eslint .`: sin errores.
  - `prettier --check src tests` y las herramientas nuevas: correcto.
  - `vitest run`: 203 pruebas superadas (186 de la 4.3.1 + 17 nuevas en `modelSources.test.ts` y
    `gltfProduct.test.ts`).
  - `npm run build`: correcto.
- **Bundle de producción:**
  - sin el texto `texturas` y sin lectura de `?ktx2`;
  - sin código del editor;
  - `KTX2Loader` y el transcodificador van en archivos aparte que no se piden con los originales;
  - `public/models/optimized/` se publica (2,3 MB en el hosting), pero no se descarga mientras
    producción use los originales.
- **Archivos protegidos:** los 8 GLB originales mantienen el mismo SHA-256.
- **Playwright MCP:**
  - A/B de recorrido completo y A/B de carga con 4 variantes en frío y en caliente;
  - capturas deterministas con control;
  - fallbacks;
  - comparador en desarrollo.

## Archivos

**Nuevos:**

| Archivo                                                           | Contenido                                        |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| `public/models/optimized/ayurveda-final.glb`                      | GLB optimizado de Ayurveda                       |
| `public/models/optimized/amsterdam-final.glb`                     | GLB optimizado de Amsterdam                      |
| `src/data/optimizedModels.json`                                   | Manifiesto de los GLB optimizados                |
| `src/three/models/ktx2Textures.ts`                                | El `KTX2Loader` único                            |
| `src/three/models/modelSources.ts`                                | Elección de fuentes y comparador                 |
| `src/utils/perfMarks.ts`                                          | Marcas User Timing                               |
| `tests/modelSources.test.ts`                                      | Pruebas de fuentes y del manifiesto              |
| `tools/optimize-models.mjs`                                       | Script de generación (`npm run optimize:models`) |
| `tools/ktx2-textures.json`                                        | Presets por textura                              |
| `tools/perf/ktx2/ayurveda.json`, `tools/perf/ktx2/amsterdam.json` | Informes por textura                             |
| `tools/perf/gpuTextures.js`                                       | Memoria de texturas por formato                  |
| `tools/perf/textures.js`                                          | A/B de recorrido                                 |
| `tools/perf/texturesLoad.js`                                      | A/B de carga en frío y en caliente               |
| este informe                                                      |                                                  |

**Modificados:**

| Archivo                                  | Cambio                                                         |
| ---------------------------------------- | -------------------------------------------------------------- |
| `src/three/models/GltfProduct.ts`        | KTX2, comprobación de texturas y bytes de imagen para la caché |
| `src/three/models/createProductModel.ts` | Fuentes en orden, con fallback                                 |
| `src/three/models/modelContext.ts`       | Acceso al cargador KTX2                                        |
| `src/three/carousel/ProductCarousel.ts`  | Descarga de la fuente elegida, `warmUp` y marcas               |
| `src/composables/useThreeScene.ts`       | Crea y libera el cargador KTX2                                 |
| `tests/gltfProduct.test.ts`              | Prueba de regresión                                            |
| `package.json` y `package-lock.json`     | `optimize:models` y gltf-transform                             |
| `PERFORMANCE-AUDIT.md`                   | Enlace y herramientas                                          |
| `PERFORMANCE-PHASE-4.3.1.md`             | Adopción de `fluida`                                           |
