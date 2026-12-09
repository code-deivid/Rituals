# Fase 4.3.1 — Transiciones entre colecciones del carrusel

Fecha: 9 de diciembre de 2026. Punto de partida: commit `40781ce` (fase 4.3 aprobada). Sin
commits ni despliegues.

**Alcance.** Solo la transición de los textos y controles al cambiar de colección en el carrusel.
No se ha tocado: los GLB, las texturas, los materiales, las fotografías, el Scene Editor, las
composiciones JSON, las tres zonas de Ayurveda, el motor de parallax de la 4.3, los recursos de
Sakura, la resolución del canvas, el antialiasing ni la carga progresiva. Tampoco la tipografía,
los tamaños, los colores finales, la distribución, las animaciones 3D, la sincronización
producto–fondo–textos, el carrusel circular ni los 3 productos visibles en móvil.

Etiquetas: **[Medido]** (herramienta y perfil indicados), **[Estimado]** (razonamiento, sin
medición directa). Las cifras «móvil» son **emulación en Chromium** (390 × 844, DPR 3, CPU 4×
más lenta, GPU del ordenador), no un teléfono físico.

## 1. Diagnóstico: de dónde salían los ≈ 770 ms [Medido]

Traza de Chromium con seguimiento de invalidaciones, 3 cambios de colección en móvil emulado.
Cada fuente se desactivó por separado con CSS inyectado (solo diagnóstico, 2 rondas):

| Variante de diagnóstico                                | Estilo (ms) | Elementos recalculados |
| ------------------------------------------------------ | ----------- | ---------------------- |
| Referencia                                             | 768 / 757   | 9 386 / 9 330          |
| Sin transición de `color` en la sección y el subtítulo | 184 / 171   | 1 867 / 1 926          |
| Sin transiciones de fondo y borde en las flechas       | 728 / 739   | —                      |
| Pie de foto sin desenfoque                             | 771 / 785   | —                      |
| Pie de foto sin transición                             | 774 / 769   | —                      |
| Sin sombras de contacto del pedestal                   | 807 / 821   | —                      |
| Sin ninguna transición de texto ni de controles        | 113 / 124   | 1 069 / 1 075          |

Conclusiones:

- **El coste era la transición de `color` de la sección** (`.collections`). `color` es una
  propiedad heredada: mientras se anima, Chromium recalcula en cada fotograma el estilo de todos
  los descendientes de la sección (≈ 25 elementos por fotograma durante 0,8 s). Eso supone
  ≈ 75 % del estilo de un cambio de colección.
- **El desenfoque del pie de foto no cuesta nada en el hilo principal.** La animación de `filter`,
  `opacity` y `transform` del pie de foto ya se ejecuta en el compositor (la traza no muestra
  ningún `compositeFailed`). Quitarlo no cambia el estilo (771 frente a 768 ms). En la fase 4.3
  atribuí parte del coste al desenfoque; la medición de esta fase lo descarta.
- Las flechas (≈ 30 ms) y las sombras del pedestal (sin efecto medible en estilo) son menores.

## 2. La alternativa: variante `fluida`

Solo hay visibles dos textos que heredan el color de la sección: el título «Descubre tu ritual» y
el subtítulo, que ya tenía su propia transición. Los demás (nombre y resumen de la colección,
flechas, «Ver colección») fijan su propio color. Por eso, en la variante `fluida`:

- la sección cambia de color sin transición: solo la heredan elementos que no se ven, como los
  textos para lectores de pantalla;
- el título recibe la misma transición que tenía la sección (`color 0.8s var(--ease-fade)`);
- todo lo demás no cambia: el pie de foto sigue con su fundido, desplazamiento y desenfoque en el
  compositor, las flechas con su transición de 0,4 s y el producto y la fotografía con su
  coreografía.

El resultado es el mismo fundido de color, con la misma curva, duración y colores inicial y final,
pero calculado en 1 elemento por fotograma en lugar de ≈ 25.

**¿Por qué no se ha sustituido el desenfoque por opacity y transform?** Se valoró, pero el
desenfoque ya es una animación del compositor y quitarlo no ahorra trabajo en el hilo principal.
Sustituirlo cambiaría el aspecto sin una mejora medible. En un teléfono físico, la GPU sí paga un
coste por el desenfoque [Estimado]; si las pruebas en dispositivo lo señalan, sería el siguiente
paso.

**Movimiento reducido.** Las dos variantes se comportan igual: el pie de foto pasa a un fundido de
opacidad de 0,18 s y el color se funde igual. Un cambio de color no es movimiento.

### Selector solo en desarrollo

- `src/experience/collectionTransition.ts` decide la variante y `tests/collectionTransition.test.ts`
  la cubre con 4 pruebas.
- En desarrollo, `?transicion=original` o `?transicion=fluida` eligen la variante. Ejemplo:
  `http://localhost:5173/?transicion=fluida`. Se combina con `?motion=reduce` y con `?editor=1`.
- En producción el parámetro no se lee y ni siquiera está en el bundle: la lectura de la URL solo
  existe bajo `import.meta.env.DEV`. Manda `DEFAULT_COLLECTION_TRANSITION`, que es
  **`fluida`** desde la aprobación (ver «Adopción»). Para medir, la compilación candidata se
  generó con `VITE_COLLECTION_TRANSITION=fluida`.
- El cambio en `CollectionsScene.vue` es una clase `is-fluid` y 8 líneas de CSS.

## 3. Rendimiento: A/B alternado [Medido]

Herramienta nueva: `tools/perf/collections.js` (Playwright MCP). Dos compilaciones de producción
del mismo código, sobre los mismos recursos y en la misma sesión: `original` en el puerto 4181 y
`fluida` en el 4182. Se hicieron 3 rondas alternadas (ref → new, new → ref, ref → new) y se
muestran medianas, referencia → `fluida`. Solo se mide el proceso de la página.

Escenarios:

- **1 cambio:** un clic en «Colección siguiente» y 2,5 s de espera.
- **3 cambios:** 3 clics separados 450 ms.
- **Rápidos:** 4 clics hacia delante y 4 hacia atrás, separados 150 ms.
- **Teclado:** 3 pulsaciones de `→` separadas 250 ms.

Nota: en modo headless los fotogramas llegan a 240 Hz, así que la media de `rAF` es ≈ 4,2 ms. Lo
relevante es el p95 y los fotogramas largos.

### Móvil emulado (CPU 4×)

| Escenario | Estilo         | Layout  | Paint     | Composición | JS        | Tareas (CPU)              | p95 (ms)  | > 16,7 | > 33,3 | Tareas largas |
| --------- | -------------- | ------- | --------- | ----------- | --------- | ------------------------- | --------- | ------ | ------ | ------------- |
| 1 cambio  | **344 → 86**   | 49 → 56 | 116 → 120 | 123 → 151   | 262 → 313 | 1 117 → 936 (29 → 25 %)   | 8,3 → 4,3 | 2 → 1  | 1 → 1  | 0 → 0         |
| 3 cambios | **882 → 186**  | 56 → 58 | 270 → 261 | 232 → 261   | 558 → 604 | 2 522 → 1 929 (45 → 33 %) | 8,3 → 4,3 | 5 → 3  | 3 → 2  | 0 → 0         |
| Rápidos   | **1009 → 233** | 59 → 69 | 284 → 299 | 244 → 290   | 622 → 691 | 2 597 → 2 007 (40 → 32 %) | 8,3 → 4,3 | 0 → 1  | 0 → 0  | 0 → 0         |
| Teclado   | **518 → 113**  | 27 → 33 | 151 → 157 | 156 → 179   | 287 → 321 | 1 377 → 1 044 (28 → 22 %) | 4,3 → 4,3 | 0 → 0  | 0 → 0  | 0 → 0         |
| Reposo    | 0 → 0          | 0 → 0   | 6 → 6     | 55 → 55     | 24 → 24   | 180 → 191 (6,4 → 6,7 %)   | 4,3 → 4,3 | 0 → 0  | 0 → 0  | 0 → 0         |

Los tiempos son ms acumulados por escenario. «Paint» suma PrePaint y Paint; «Composición» suma
Layerize y Commit. El hilo del compositor marca 0 en ambas variantes, porque su actividad no
aparece en las categorías de traza que se usaron.

Valores por ronda del estilo, para ver la dispersión:

- 1 cambio: 337, 344, 355 frente a 103, 86, 86;
- rápidos: 1049, 1009, 980 frente a 233, 234, 232.

**Lectura.**

- El estilo baja ≈ 75 % en todos los escenarios y el tiempo total de tareas, 16–24 %.
- El p95 de 1, 3 y rápidos pasa de 8,3 a 4,3 ms: un fotograma de cada veinte dejaba de ir a la
  cadencia máxima.
- Los fotogramas de más de 16,7 ms bajan (5 → 3 en 3 cambios). Los de más de 33,3 ms siguen
  apareciendo: coinciden con la carga del modelo y la foto siguientes al primer cambio, no con
  los textos.
- JS, paint y composición suben un 5–20 % porque, con el hilo principal más libre, la página
  produce más fotogramas en el mismo tiempo: los recálculos de estilo, uno por fotograma, pasan
  de 237 a 263 en 1 cambio. Por fotograma, el JS es el mismo (cada uno dibuja el carrusel 3D).

### Escritorio (CPU 1×)

| Escenario | Estilo       | JS        | Tareas (CPU)             | > 16,7 |
| --------- | ------------ | --------- | ------------------------ | ------ |
| 1 cambio  | **93 → 26**  | 87 → 108  | 295 → 265 (7,9 → 7,1 %)  | 0 → 0  |
| 3 cambios | **198 → 45** | 155 → 182 | 544 → 444 (10 → 8,1 %)   | 0 → 0  |
| Rápidos   | **232 → 51** | 194 → 188 | 681 → 488 (11,3 → 8,3 %) | 0 → 0  |
| Teclado   | **139 → 29** | 126 → 122 | 439 → 318 (9,1 → 6,6 %)  | 0 → 0  |

En escritorio ya no había fotogramas largos. La mejora es de CPU: un 10–28 % menos de tiempo de
tareas. En «1 cambio» el JS sale 20 ms más alto en las tres rondas; no encuentro una causa en el
código, porque la diferencia es una clase CSS, y el total de tareas baja igualmente.

### Movimiento reducido (móvil emulado, 1 pasada por variante)

| Escenario | Estilo      | Tareas        |
| --------- | ----------- | ------------- |
| 1 cambio  | 346 → 42    | 875 → 607     |
| Rápidos   | 1 095 → 199 | 2 226 → 1 455 |

## 4. Comparación visual [Medido]

**Capturas deterministas.** Se usó el reloj virtual de la fase 4.3: todas las animaciones CSS, Web
Animations y `rAF` avanzan en el mismo instante en las dos variantes.

- **Secuencia:** reposo, siguiente, siguiente, anterior y 3 toques rápidos, con 16 fotogramas por
  cambio, en escritorio y en móvil. Son 110 pares de capturas.
- **Escritorio:** los 55 pares son idénticos, salvo variaciones de 1–3 niveles en 3 fotogramas
  sueltos y una diferencia en 0,06–0,16 % de los píxeles en 3 fotogramas de mitad de transición.
  El control de referencia contra referencia produce diferencias de la misma magnitud (hasta
  0,69 %), así que vienen del método de captura.
- **Móvil:** idénticos salvo en el primer cambio, fotogramas 16–56 (hasta 29 % de los píxeles).
  La imagen muestra que es el producto 3D: el deslizamiento empezó unos fotogramas antes en una
  de las dos capturas, según cuándo terminó de cargar el modelo siguiente. Esa espera la decide
  la red, no la transición de texto.

**Estilos calculados.** Es la prueba directa. En cada fotograma muestreado (1–90) de tres cambios
seguidos en móvil, ambas variantes dan exactamente los mismos valores:

- color del título y del subtítulo;
- relleno y borde de las flechas;
- opacidad, desplazamiento y desenfoque del pie de foto que sale y del que entra.

Ejemplo: en el fotograma 9 del segundo cambio, el título vale `rgb(254, 251, 245)` en las dos.

**Grabaciones comparativas** (lado a lado: original a la izquierda, `fluida` a la derecha; tiempo
real, así que el arranque de cada clic puede desfasarse unos milisegundos):

- `.playwright-mcp/perf431/rec/comparacion-mobile.mp4`
- `.playwright-mcp/perf431/rec/comparacion-desktop.mp4`
- Vídeos sueltos de cada variante y capturas (`perf431/vis`, `perf431/vis-self`) en la misma
  carpeta, ignorada por git.

**Comparación en directo:**

- `http://localhost:5173/?transicion=original`
- `http://localhost:5173/?transicion=fluida`

## 5. Validación [Medido]

- `vue-tsc -b`: sin errores.
- `eslint .`: sin errores.
- `prettier --check src tests tools/perf/collections.js`: correcto.
- `vitest run`: 186 pruebas superadas (182 + 4 nuevas).
- `npm run build`: correcto. El bundle no contiene código del editor.
- Playwright MCP:
  - A/B de rendimiento;
  - capturas deterministas y control;
  - estilos calculados por fotograma;
  - grabaciones;
  - parámetro en desarrollo y en producción.
  - Sin errores ni avisos en consola en ninguna ejecución.

## 6. Recomendación

**Sí, la mejora justifica sustituir la transición original:**

- en móvil emulado quita ≈ 75 % del recálculo de estilos de cada cambio de colección y hasta un
  24 % del tiempo de CPU;
- elimina el fotograma lento de cada veinte (p95 8,3 → 4,3 ms);
- el resultado es visualmente idéntico, con los mismos valores calculados en cada fotograma.

No hay contrapartida de calidad que valorar, porque el desenfoque y el resto de la coreografía se
mantienen.

Para adoptarla basta con cambiar `DEFAULT_COLLECTION_TRANSITION` a `'fluida'` en
`src/experience/collectionTransition.ts`. Si después se quiere simplificar, se puede retirar la
variante `original` y el selector, dejando solo la regla CSS.

**Pendiente:** confirmarlo en un teléfono físico. Las cifras de arriba son emulación.

### Adopción (9 de diciembre de 2026) [Medido]

Aprobada. `DEFAULT_COLLECTION_TRANSITION` es `'fluida'` y el desenfoque del pie de foto se
conserva. Comprobado en una compilación de producción servida con `vite preview`:

- la sección lleva `is-fluid` con y sin `?transicion=original`, porque producción no lee el
  parámetro;
- el texto `transicion` no aparece en el bundle;
- en desarrollo, `?transicion=original` sigue mostrando la transición anterior para comparar.

## Archivos

- **Nuevos:**
  - `src/experience/collectionTransition.ts`
  - `tests/collectionTransition.test.ts`
  - `tools/perf/collections.js`
  - este informe
- **Modificados:**
  - `src/scenes/CollectionsScene.vue`: clase `is-fluid` y regla CSS.
  - `PERFORMANCE-AUDIT.md`: enlace a este informe y la herramienta nueva.
