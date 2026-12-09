# Fase 4.3 — Parallax, animaciones ambientales, transiciones y recálculos de estilo

Fecha: 9 de diciembre de 2026. Punto de partida: commit `a965ca7` (fase 4.2), con las fotos y
composiciones actuales del proyecto. Sin commits ni despliegues.

**Alcance.** Solo el motor de parallax, la deriva ambiental (pétalos y demás elementos flotantes),
las transiciones fotográficas entre zonas y los recálculos de estilo del DOM. No se ha tocado:

- las composiciones JSON, ni ningún valor del Scene Editor (profundidad, desplazamiento, escala,
  rotación, opacidad, desenfoque, orden, sombras, animaciones);
- la duración, la dirección, la coreografía y el aspecto de las transiciones;
- los GLB, las texturas, los materiales y shaders de la 4.2, el renderer, el pixel ratio ni el
  antialiasing;
- las fotos originales, los recursos de Sakura, el diseño, la tipografía y los textos;
- el número de elementos decorativos ni los 3 productos visibles en móvil.

Etiquetas: **[Medido]** (herramienta y perfil indicados), **[Estimado]** (razonamiento, sin
medición directa).

## 0. Referencia y preparación [Medido]

- **Fotos del carrusel al día.** Las fuentes de Ayurveda y Mehr habían cambiado desde la última
  generación. Se ejecutó `npm run optimize:images` antes de medir. Cambian
  `src/data/carouselImages.json` y 4 variantes en `public/images/carousel/generated/`. Con
  las fotos nuevas y los mismos ajustes de compresión, las variantes pesan más:

  | Variante            | Antes  | Ahora  |
  | ------------------- | ------ | ------ |
  | Ayurveda escritorio | 85 KB  | 187 KB |
  | Ayurveda móvil      | 22 KB  | 50 KB  |
  | Mehr escritorio     | 110 KB | 197 KB |
  | Mehr móvil          | 24 KB  | 69 KB  |

- **Dos compilaciones con los mismos datos.** La referencia es el código de `a965ca7` con las
  mismas fotos, variantes y composiciones que la optimizada (copias en el scratchpad). Se
  compilaron dos veces cada una: minificada, para medir, y sin minificar, para leer los nombres de
  las funciones en las trazas.
- **Ensayos alternados en la misma sesión**, como en la 4.2: referencia y optimizada se turnan
  ronda a ronda (ref → nueva, nueva → ref…), en contextos nuevos de Chromium.

## 1. Diagnóstico [Medido]

Trazas de Chromium (`devtools.timeline`, `invalidationTracking`, pilas de llamadas) en emulación
móvil (390 × 844, DPR 3, CPU 4×), compilación sin minificar de la referencia.

**El problema principal eran las propiedades personalizadas heredadas.** Cada fotograma escribía
`--scene`, `--slide` y `--contact` en las capas de cada zona, y el cursor escribía `--px`, `--py`,
`--pxs` y `--pys` en los contenedores de todas las capas. Una propiedad personalizada se hereda, así
que cambiarla obliga al navegador a recalcular el estilo de **todo el subárbol**:

- cada pétalo, flor y cuenco, su cuerpo y su imagen (≈ 89 elementos por recálculo);
- y además **re-resolver los fotogramas clave de la deriva**, que usaban `var()`. Al volver a
  Colecciones la traza registra 4310 invalidaciones de tipo «Animation» por ese motivo.

| Momento                                | Estilo (traza) | Causa principal                                                                                                         |
| -------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Ingredientes → propiedades             | 1073 ms        | `--scene`/`--slide` en las capas; **145 ms forzados** por la lectura de `scrollHeight` en `paint()` tras las escrituras |
| Entrada desde el carrusel              | 507 ms         | Lo mismo, más ≈ 60 ms de maquetación forzada                                                                            |
| Desplazamiento interior de propiedades | 63 ms          | 50 ms forzados por `handleLayerScroll` (lectura de `scrollTop` / `scrollHeight`)                                        |
| Regreso a Colecciones                  | 242 ms         | Re-resolución de la deriva (`var()` en los fotogramas clave)                                                            |
| Parallax del cursor (escritorio)       | ≈ 2,4 s en 3 s | `--px…` en los contenedores: todo el decorado se recalcula en cada fotograma                                            |
| Cambio de colección                    | ≈ 650 ms       | Transiciones de diseño: `color` de `.collections` (heredado, 0,8 s) y `filter: blur` del título y los detalles          |

Sobre el compositor (categoría `blink.animations`):

- **En reposo la referencia ya no hacía trabajo en el hilo principal.** La deriva CSS se componía:
  0 ms de estilo con la escena quieta.
- **El coste estaba en los fotogramas en que algo más cambiaba.** Durante transiciones, cursor y
  regreso, cada cambio de una propiedad heredada volvía a calcular la deriva de todos los
  elementos.

## 2. Cambios

### 2.1 Motor de movimiento por elemento (`experience/sceneMotion.ts`, nuevo)

Sustituye las propiedades heredadas. Es una clase, `SceneMotion`, compartida por todas las capas de
decorado de una experiencia (`composables/useSceneMotion.ts`, con `provide`/`inject`).

- **Cada elemento que se mueve recibe su propio `transform`.** El valor es
  `translate3d(x, y, 0)`, calculado con la misma función que ya usaba el proyecto para sus pruebas
  (`decorOffset`: profundidad × parte de parallax × cursor rápido y lento mezclados por su `lag`,
  más el deslizamiento entre zonas). Ninguna fórmula ni valor cambia.
- **El ancla pasa a la propiedad `translate` en CSS** (estática). `translate` y `transform` se
  componen igual que el antiguo `translate3d(calc(ancla + movimiento))`, así que la posición
  resultante es la misma.
- **Solo se escribe lo que cambia:**
  - los elementos sin movimiento posible (profundidad 0, o parallax 0 en ambos ejes) no se
    escriben nunca;
  - un valor idéntico al último escrito (redondeado a 0,001 px) no se vuelve a escribir;
  - en reposo no se escribe nada: el valor por defecto del CSS ya es el de reposo.
- **Una sola pasada de escritura por fotograma** (`flush()`), sin lecturas de maquetación
  intercaladas. La llaman el fotograma de la coreografía y el ticker del cursor, ambos en el ticker
  de GSAP: no hay un bucle de animación nuevo.
- **Una zona invisible no se actualiza.** Las zonas que no están en pantalla ni en una transición
  no se escriben ni se animan. Al volver a verse, se ponen al día en la misma pasada.
- **Sin reactividad de Vue por fotograma.** El motor trabaja sobre los elementos del DOM. Vue solo
  interviene cuando cambian los elementos (montaje o edición en el Scene Editor).

### 2.2 Deriva ambiental con Web Animations

- La animación CSS `decor-drift`, que dependía de `--dx`, `--dy`, `--dr`, `--ds` y `--dd`, pasa a
  ser **una Web Animation por elemento** sobre `.decor__body`.
- Sus fotogramas clave se calculan una sola vez y **solo animan `transform`**, que el compositor
  puede ejecutar. Los valores son los mismos que antes:
  - mismos 5 fotogramas clave (0, 25, 50, 75 y 100 %), mismas fracciones de x, y y giro;
  - curva `ease-in-out` en cada tramo, como `animation-timing-function`;
  - misma duración;
  - fase como retraso negativo, igual que el antiguo `animation-delay`.
    Hay prueba unitaria de la equivalencia.
- **Se pausa** cuando su zona no se ve, cuando la pestaña está oculta (`visibilitychange`) y
  mientras el Scene Editor tiene la escena «Congelada».
- **Con movimiento reducido no existe.**
- **Un cambio en el editor que no toca la deriva** de un elemento la conserva donde iba: no da un
  salto.
- Las tres transformaciones siguen siendo independientes, cada una en su elemento:
  - ancla y parallax en `.decor`;
  - deriva en `.decor__body`;
  - giro y volteo del editor en la imagen.
- `will-change` no se ha ampliado: sigue solo en `.decor`, como antes, y se quita con movimiento
  reducido.

### 2.3 Capas de cada zona y sombras de contacto (`RitualScene.vue`, `SceneBackdrop.vue`)

- El fundido y el asentamiento de cada capa fotográfica se escriben directamente en la capa: el
  mismo `opacity` y el mismo `transform: scale(1.03 − 0.03 × fundido)` que antes calculaba el CSS a
  partir de `--scene`. Al no ser heredados, no recalculan su decorado.
- La sombra de contacto (`--contact`) pasa a `opacity` en las dos sombras (`[data-contact]`), solo
  cuando su valor cambia.

### 2.4 Sin lecturas de maquetación en los fotogramas (`useZoneNavigation.ts`)

- El desbordamiento de cada zona (`scrollHeight − clientHeight`) y su posición se miden una vez. Se
  vuelven a medir solo cuando algo cambia de tamaño (`ResizeObserver` sobre la zona, sus bloques y
  sus elementos), cuando cambian las poses o con movimiento reducido.
- La posición interior la actualiza el evento `scroll`.
- Durante una transición, el evento `scroll` ya no pinta: lo hace el fotograma de la animación.

### 2.5 Cursor (`usePointerParallax.ts`) y carrusel (`CarouselBackdrop.vue`)

- El cursor ya no escribe propiedades. Entrega su posición amortiguada, ya redondeada y solo si
  cambió, al motor de la 2.1. El amortiguamiento y los límites son los mismos.
- En el carrusel, los elementos de sombra de cada fondo se guardan en caché en vez de buscarse en
  cada fotograma, y no se pintan con el fondo invisible. Su efecto medido es pequeño (sección 3).

### 2.6 Scene Editor (solo en desarrollo)

- El estado «Congelado» llega al motor (`devScene.frozen`): sin parallax de cursor ni deriva, y
  cada elemento en su sitio.
- Se elimina el CSS global que lo hacía con `!important` sobre las propiedades heredadas, que ya
  no existen.
- El editor sigue fuera del bundle de producción (sección 7).

### 2.7 Genérico para las 8 colecciones

- No hay nada específico de Ayurveda: el motor trabaja con las capas y los elementos que tenga la
  composición de la colección en curso.
- El coste depende de los elementos que se mueven en las zonas visibles, no del número total de
  recursos.
- Sakura no se ha implementado ni se han tocado sus recursos.

## 3. Resultados en ejecución [Medido]

Herramienta: `tools/perf/interactions.js` (Playwright MCP). Mide sobre el proceso de la página:

- traza del hilo principal;
- fotogramas (`requestAnimationFrame`, con `tools/perf/probe.js`);
- tiempo de tareas (CPU) y montón de JS (CDP `Performance`).

Compilaciones minificadas, 3 rondas alternadas, **medianas**.

> **No son mediciones de un teléfono.** «Móvil» es emulación en Chromium de escritorio: 390 × 844,
> DPR 3, CPU 4× más lenta. La GPU es la del ordenador. Los tiempos del hilo principal son
> orientativos; la composición y el rasterizado de un teléfono real no se han medido.
>
> Chromium sin interfaz entregaba los fotogramas a 240 Hz (≈ 4,2 ms). Por eso la media de
> fotograma está cerca de 4,2 ms. Lo significativo es el p95 y los fotogramas por encima de 16,7 y
> 33,3 ms.

### 3.1 Móvil (emulación, CPU 4×)

| Escenario                                | Estilo (ms) ref → nueva | Tareas (ms) ref → nueva | CPU       | p95 fotograma  | > 16,7 ms  | > 33,3 ms |
| ---------------------------------------- | ----------------------- | ----------------------- | --------- | -------------- | ---------- | --------- |
| Carrusel en reposo (3 s)                 | 0 → 0                   | 277 → 277               | 8 → 8 %   | 4,3 → 4,3      | 0 → 0      | 0 → 0     |
| 3 cambios rápidos de colección           | 786 → 769               | 2374 → 2368             | 51 → 51 % | 8,4 → 8,3      | 5 → 5      | 1 → 2 ¹   |
| Entrada en Ayurveda                      | 466 → **412**           | 1706 → 1654             | 34 → 33 % | 4,3 → 4,3      | 2 → 2      | 2 → 2     |
| Ingredientes en reposo                   | 0 → 0                   | 313 → 320               | 9 → 9 %   | 4,3 → 4,3      | 0 → 0      | 0 → 0     |
| **Ingredientes → propiedades**           | 1183 → **538**          | 2217 → **2001**         | 72 → 62 % | 12,5 → **8,3** | 2 → **0**  | 0 → 0     |
| Propiedades, tras la transición ²        | 393 → **186**           | 1008 → 772              | 29 → 22 % | 4,3 → 4,3      | 0 → 0      | 0 → 0     |
| Desplazamiento interior de propiedades ³ | 333 → **167**           | 977 → 791               | 32 → 26 % | 4,3 → 4,3      | 0 → 0      | 0 → 0     |
| **Propiedades → cierre** ⁴               | 1570 → **746**          | 2523 → 2379             | 79 → 71 % | 16,7 → **8,4** | 11 → **1** | 1 → 0     |
| **Cierre → propiedades** ⁴               | 1596 → **725**          | 2485 → 2342             | 78 → 70 % | 16,7 → **8,4** | 11 → **0** | 0 → 0     |
| **Propiedades → ingredientes**           | 1074 → **502**          | 1953 → 1790             | 64 → 55 % | 12,5 → **8,3** | 3 → **0**  | 0 → 0     |
| Regreso a Colecciones                    | 68 → 68                 | 865 → 849               | 21 → 20 % | 4,3 → 4,3      | 0 → 0      | 0 → 0     |

1. Valores por ronda: 1, 1, 1 frente a 2, 1, 2. El coste de los cambios de colección es el de las
   transiciones de diseño (sección 6) y es igual en las dos versiones: es variación entre rondas.
2. Los 3 s que siguen a la llegada a propiedades: incluyen el final de la aparición de los textos.
   Medido aparte, con la zona quieta, **el estilo es 0 ms**.
3. En móvil, la flecha abajo en «propiedades» desplaza primero su contenido, que es más alto que la
   pantalla. No cambia de zona.
4. Cambio de zona real (tecla Fin desde propiedades, zona comprobada antes y después), en una serie
   aparte de 3 rondas alternadas.

**Lectura:**

- **El estilo de las transiciones entre zonas baja a menos de la mitad** (−52 % a −55 %).
- En propiedades ↔ cierre, el p95 pasa de 16,7 a 8,4 ms y los fotogramas por encima de 16,7 ms de
  11 a 0–1. Era la transición con tirones visibles en la referencia.
- **Prepintado, pintado, Layerize y Commit suben en las transiciones.** Por ejemplo, en
  ingredientes → propiedades Layerize pasa de 167 a 275 ms. No es más trabajo por fotograma: **la
  versión optimizada produce más fotogramas** en la misma ventana (400 → 562 commits; 249 → 505 en
  propiedades → cierre), porque la referencia, con el hilo principal saturado, se saltaba
  fotogramas. Aun así, el total de tareas baja.

### 3.2 Escritorio (CPU 1×)

| Escenario                                     | Estilo (ms) ref → nueva | Tareas (ms) ref → nueva | CPU           | > 16,7 ms | > 33,3 ms |
| --------------------------------------------- | ----------------------- | ----------------------- | ------------- | --------- | --------- |
| Carrusel en reposo                            | 0 → 0                   | 62 → 70                 | 2 → 2 %       | 0 → 0     | 0 → 0     |
| 3 cambios rápidos de colección                | 215 → 204               | 587 → 565               | 13 → 13 %     | 0 → 0     | 0 → 0     |
| Entrada en Ayurveda                           | 152 → 136               | 614 → 609               | 13 → 13 %     | 1 → 1     | 1 → 1     |
| Ingredientes → propiedades                    | 806 → **227**           | 1435 → **850**          | 42 → 25 %     | 0 → 0     | 0 → 0     |
| Propiedades, tras la transición               | 194 → **91**            | 430 → 324               | 13 → 9 %      | 0 → 0     | 0 → 0     |
| **Parallax del cursor** (41 movimientos, 3 s) | 2427 → **296**          | 3724 → **1067**         | 87 → **25 %** | 3 → **0** | 1 → **0** |
| Propiedades → cierre                          | 1447 → **357**          | 2142 → **1143**         | 62 → 32 %     | 0 → 0 ⁵   | 0 → 0     |
| Cierre → propiedades                          | 1424 → **346**          | 2113 → **1093**         | 61 → 31 %     | 2 → **0** | 2 → **0** |
| Propiedades → ingredientes                    | 747 → **201**           | 1204 → **721**          | 36 → 22 %     | 0 → 0     | 0 → 0     |
| **Regreso a Colecciones**                     | 1285 → **17**           | 1711 → **258**          | 41 → **6 %**  | 0 → 0     | 0 → 0     |

5. Valores por ronda: 0, 0, 3 en la referencia; 0, 0, 0 en la optimizada.

**El parallax del cursor deja de saturar el hilo principal:** del 87 % al 25 % de CPU con el ratón
en movimiento.

**El regreso a Colecciones** costaba 1,3 s de estilo en escritorio en la referencia: el cursor,
todavía amortiguándose, reescribía las propiedades heredadas de todas las capas mientras la escena
salía. Ahora solo se escriben los elementos de las zonas que se ven, y solo si cambian.

### 3.3 Movimiento reducido, pestaña oculta, memoria y capas (emulación móvil)

**Movimiento reducido.** Serie alternada ref, nueva, nueva, ref; en esa serie el navegador entregaba
60 Hz.

| Escenario                        | Estilo ref → nueva |
| -------------------------------- | ------------------ |
| Entrada                          | 64 → 46 ms         |
| Ingredientes → propiedades       | 105 → 34 ms        |
| Reposo y desplazamiento interior | 0 → 0              |
| Regreso                          | 9–10 → 9–11 ms     |

En las dos versiones hay **0 animaciones** en marcha con movimiento reducido.

**Pestaña oculta.** Simulada con `document.hidden` y `visibilitychange`, en propiedades:

- las derivas en marcha pasan de 10 a 0 y vuelven a 10 al mostrarse, en ambas versiones;
- el estilo mientras está oculta es ≈ 0.

**Memoria.** Tres recorridos completos (entrar, dos zonas, regresar, cambiar de colección), con
recogida de basura entre uno y otro:

| Versión    | Montón de JS                 | Nodos            | Escuchadores   | Animaciones en el carrusel |
| ---------- | ---------------------------- | ---------------- | -------------- | -------------------------- |
| Referencia | 6,39 → 7,42 → 7,66 → 7,89 MB | 165 → 183 (fijo) | 33 → 36 (fijo) | 0                          |
| Optimizada | 6,13 → 7,29 → 7,52 → 7,81 MB | 165 → 183 (fijo) | 33 → 36 (fijo) | 0                          |

- Misma pendiente (≈ 0,24 MB por recorrido) en las dos versiones, así que **no la introduce esta
  fase**.
- Al regresar no quedan elementos de decorado ni animaciones de deriva: 0 y 0.

**Capas compuestas que dibujan contenido** (dominio `LayerTree`): carrusel 8; ingredientes,
propiedades y cierre 44. Son las mismas cifras en las cuatro ejecuciones, referencia y
optimizada: no se han añadido capas.

### 3.4 ¿Se componen realmente las derivas? [Medido]

Traza `blink.animations` de la compilación optimizada (sin minificar), emulación móvil:

- Al entrar se crean 19 animaciones de `.decor__body`; en ingredientes → propiedades se ponen en
  marcha 10.
- **Ninguna registra `compositeFailed`:** se ejecutan en el compositor.
- Las únicas animaciones no compuestas son transiciones de diseño que no se han tocado:
  - `filter: blur` del título y los detalles de la colección (motivo 4096: el filtro mueve
    píxeles);
  - `color` de `.collections` y su subtítulo (8224: propiedad no admitida).

## 4. Lighthouse [Medido]

Procedimiento de la 4.2: mismas dos compilaciones minificadas, alternadas, 5 pares por perfil.
Resultados en `tools/perf/lighthouse-4.3/`: `summary.json`, los 3 primeros informes de la optimizada
y `summary-devtools-throttling.json`. Medianas.

| Perfil                                 | Medida                     | Referencia | Optimizada |
| -------------------------------------- | -------------------------- | ---------- | ---------- |
| Móvil                                  | Puntuación                 | 71         | 72         |
|                                        | TBT                        | 1238 ms    | 1137 ms    |
|                                        | Ejecución de JS (bootup)   | 1794 ms    | 1647 ms    |
|                                        | Trabajo del hilo principal | 2487 ms    | 2499 ms    |
|                                        | Speed Index                | 2458 ms    | 2497 ms    |
| Escritorio                             | Puntuación                 | 94         | 92         |
|                                        | TBT                        | 204 ms     | 226 ms     |
|                                        | Speed Index                | 769 ms     | 771 ms     |
| Móvil, estrangulamiento real (3 pares) | Puntuación                 | 79         | 79         |
|                                        | FCP                        | 2941 ms    | 2941 ms    |
|                                        | TBT                        | 293 ms     | 292 ms     |

**Equivalentes.** Esta fase no toca la carga: Lighthouse mide hasta que la página queda en reposo
en el carrusel, y el motor solo actúa dentro de la experiencia.

- El FCP simulado es bimodal **en las dos versiones** (escritorio 203 o 504 ms; móvil 753 o
  2292 ms), como ya se explicó en la 4.2. La diferencia de puntuación de escritorio sale de cuántos
  pares cayeron en cada modo: 1 de 5 en la referencia, 3 de 5 en la optimizada.
- Con estrangulamiento real, que no simula, los resultados son iguales.

Lo que importa en esta fase es la fluidez de la interacción (sección 3), que Lighthouse no mide.

## 5. Calidad visual [Medido]

### 5.1 Secuencias deterministas

- Un reloj virtual sustituye a `requestAnimationFrame`, `performance.now` y `Date.now`, y cada
  animación CSS y Web Animation se fija en el mismo instante en las dos compilaciones.
- Se capturan fotogramas concretos de cada transición, a 60 fps virtuales:
  - carrusel en reposo y siguiente;
  - entrada;
  - ingredientes → propiedades;
  - cursor (escritorio);
  - pétalos;
  - desplazamiento a cierre y vuelta;
  - regreso.
- Escritorio 1440 × 900 y móvil 390 × 844 (DPR 3): **59 pares** de capturas, comparados píxel a
  píxel.

**Resultado:**

- **En escritorio, 27 de 31 capturas son idénticas** (diferencia máxima 0–2/255). Esto incluye el
  cursor, los pétalos, la entrada y el regreso completos.
- **En móvil, el carrusel, la entrada y el regreso son idénticos.** En las capturas con la zona de
  propiedades hay una diferencia débil (máximo 13/255, media 0,3, 0,004 % de píxeles > 8). No se
  ve.
- **Algunas capturas sueltas difieren por la fase**, por ejemplo el fotograma 12 de un
  desplazamiento interior, o los fotogramas 25 y 45 del carrusel en escritorio: la misma imagen
  medio fotograma antes o después.

**Ambos tipos de diferencia vienen del método de captura, no del código:**

- **Ejecución de control referencia contra referencia**, con el mismo guion: reproduce las mismas
  diferencias.
  - Carrusel 25 y 45: cifras idénticas a las de la comparación con la optimizada.
  - Desplazamiento interior en móvil: media 5,8 frente a 6,0.
  - Los desplazamientos interiores los entrega el navegador por su cuenta, así que su fase no está
    sincronizada con el reloj virtual.
- **Capturas estáticas de propiedades en móvil**, tras 3 s de reposo y con las animaciones fijadas
  en el mismo instante, cada versión en dos contextos: **referencia contra optimizada da 0/255 de
  diferencia máxima**. La diferencia de 13/255 de la primera pasada aparece también entre dos
  rasterizados de la misma compilación.

Valores comprobados en el DOM en las dos versiones:

- capa visible: `opacity: 1`, `matrix(1, 0, 0, 1, 0, 0)`;
- capas vecinas: `opacity: 0`, `scale(1.03)`, ±844 px.

**No hay saltos, parpadeos ni cambios de opacidad:** la coreografía, sus duraciones y sus
posiciones son las mismas fotograma a fotograma. Imágenes y guiones en el scratchpad de la sesión
(fuera del repositorio).

### 5.2 Comprobaciones funcionales sobre la compilación final

Sin errores de consola en ninguna:

- sin WebGL: carrusel fotográfico, ningún GLB pedido;
- GLB ausente (404 en Mehr): modelo procedural. El único error de consola es el registro de red del
  propio 404 provocado;
- 320 × 568:
  - sin desbordamiento horizontal ni en el carrusel ni en el cierre;
  - al llegar al cierre solo animan sus 12 derivas; las 10 de propiedades quedan en pausa;
  - al regresar no queda decorado ni animación;
- movimiento reducido: entrada, zonas y regreso (sección 3.3).

## 6. Scene Editor [Medido]

Servidor de desarrollo (`?editor=1`), Ayurveda, zona «Propiedades». **Ni «Guardar» ni ningún
archivo del proyecto se han tocado.** Las ediciones se deshicieron y el editor terminó en «Sin
cambios respecto al proyecto».

- **Congelado / En movimiento:**
  - congelado: los 36 elementos de la zona visible en reposo y 0 derivas;
  - en movimiento: parallax del cursor y 23 derivas en marcha;
  - de nuevo congelado y en movimiento: mismo estado.
- **Edición en vivo** (`petalo-2`):
  - profundidad 150 → 40: el desplazamiento se reduce en la misma proporción;
  - opacidad 100 → 50 %: se aplica;
  - activar la animación ambiental: crea su deriva, en marcha y con los fotogramas clave del
    proyecto (`translate3d(8px, 4.5px, 0px) rotate(10deg)` en el 25 %);
  - deshacer: todo vuelve, incluida la posición.
- **Configuraciones por dispositivo:** en «Móvil 390 × 844» el editor muestra la jerarquía de móvil
  (17 elementos en propiedades, 22 derivas de las que 10 están en marcha, como en producción).
  Volver a escritorio funciona.
- Producto 3D, orden de capas, sombras y desenfoque: el motor no los toca. Siguen con su propio
  código, sin cambios en esta fase.
- Consola sin errores ni avisos.

## 7. Limitaciones y pendiente

**Limitaciones de las pruebas:**

- **No se ha medido en un teléfono físico.** La emulación reproduce la CPU lenta del hilo
  principal, pero no la GPU, el rasterizado ni la composición de un móvil.
- **Frecuencia de fotogramas.** Chromium sin interfaz entregó 240 Hz en las series principales y
  60 Hz en la del movimiento reducido. Cada comparación se hizo dentro de una misma serie, con las
  dos versiones alternadas.
- **Pestaña oculta simulada.** Chromium sin interfaz no oculta la pestaña de verdad; se simuló con
  `document.hidden` y el evento.

**Pendiente (no resuelto en esta fase):**

- **Cambios de colección (≈ 770 ms de estilo en móvil, sin cambio).** Son transiciones de diseño:
  - `color` de `.collections`, que se hereda a toda la sección durante 0,8 s;
  - `filter: blur` del título y los detalles, que el compositor no puede ejecutar.

  Reducirlas exige cambiar cómo se ven (por ejemplo, un fundido de opacidad entre dos colores o
  quitar el desenfoque). **No se ha hecho, porque cambiaría el aspecto.** Queda como decisión de
  diseño.

- **Una lectura de `scrollTop` en el evento `scroll`** de la zona sigue pudiendo forzar un
  recálculo cuando el estilo está pendiente. En la traza sin minificar, el desplazamiento interior
  de propiedades pasó de 50 a 28 ms forzados. El resto ya no lee la maquetación en los fotogramas.
- **Entrada desde el carrusel:** la tarea larga de ≈ 130–160 ms al montar la experiencia (DOM de
  las tres zonas) sigue igual en las dos versiones.
- **Solo en desarrollo, en el Scene Editor:** `FrameAgent` lee `getBoundingClientRect` en cada
  fotograma para colocar el decorado. No afecta a producción.

**Recomendaciones:**

1. Medir en un teléfono real de gama media: Android con Chrome y depuración remota, o Safari en
   iOS con Web Inspector. Prioridad: propiedades ↔ cierre y el parallax.
2. Decidir si las transiciones de `color` y `filter` del cambio de colección pueden expresarse con
   `opacity` sin perder el efecto.
3. Si se añaden colecciones con más decorado, la herramienta `tools/perf/interactions.js` permite
   repetir este A/B.

## 8. Archivos y validación

Nuevos:

- `src/experience/sceneMotion.ts`;
- `src/composables/useSceneMotion.ts`;
- `tests/sceneMotion.test.ts`: 14 pruebas (equivalencia de los fotogramas clave con la animación
  CSS anterior, tiempos, escrituras omitidas, zonas inactivas, congelado, pestaña oculta,
  movimiento reducido, ediciones del editor, limpieza);
- `tools/perf/interactions.js`;
- `tools/perf/lighthouse-4.3/`.

Modificados:

- `src/scenes/RitualScene.vue`;
- `src/components/experience/ParallaxScene.vue`;
- `src/components/experience/SceneBackdrop.vue`;
- `src/composables/usePointerParallax.ts`;
- `src/composables/useZoneNavigation.ts`;
- `src/components/carousel/CarouselBackdrop.vue`;
- `src/experience/sceneComposition.ts` y `src/editor/FrameAgent.vue` (solo desarrollo);
- `PERFORMANCE-AUDIT.md`: enlaces a esta fase;
- regenerados con `npm run optimize:images`: `src/data/carouselImages.json` y 4 variantes del
  carrusel (sección 0).

Sin tocar: composiciones JSON, fotos originales, GLB, texturas, materiales y shaders, renderer,
recursos de Sakura.

**Validación:**

| Comprobación                 | Resultado                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| `vue-tsc -b`                 | Sin errores                                                                                        |
| `eslint .`                   | Sin errores                                                                                        |
| `prettier --check src tests` | Correcto, y también los documentos de esta fase                                                    |
| `vitest run`                 | 16 archivos, 182 pruebas, todas correctas                                                          |
| `npm run build`              | Correcto. Mismo aviso de tamaño de bloque que en la 4.2                                            |
| Editor en `dist`             | Ausente. Solo aparecen los comentarios `$comment` de los JSON de datos, igual que en la referencia |
