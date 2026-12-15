# Integración de las ocho colecciones

Fase de integración funcional de **Ayurveda, Sakura, Yozakura, Amsterdam, Mehr, Hammam, Jing y Karma**: 24 zonas interiores (ingredientes, propiedades, cierre) más el carrusel, navegables y editables desde el Scene Editor. Las fases 4.5 y 4.6 **no** se han iniciado. No se han hecho commits ni despliegues.

---

## 1. Estado inicial

- Experiencias registradas: **3** (Ayurveda, Sakura, Yozakura). Las otras cinco colecciones existían solo en el carrusel; al pulsar «Descubrir ritual» no había experiencia interior.
- Los ocho GLB originales y sus variantes optimizadas (`public/models/*-final.glb`, `public/models/optimized/`) ya existían, igual que los fondos de las cinco colecciones nuevas (`public/images/scenes/<id>/`) y sus carpetas `parallax/`.
- El Scene Editor ya permitía elegir colección y zona, pero solo había composiciones para las tres experiencias existentes.
- El inspector del producto no ofrecía encuadre ni iluminación en las zonas con pedestal, y deshacer/rehacer no restauraba el bloque `background` de una composición.
- En `git status` ya figuraban, antes de esta fase, dos borrados que no son de esta fase: `public/images/scenes/sakura/Sakura-final-decorado-4K.webp` y `Sakura-propiedades-decorado-4K.webp`.

## 2. Estado final

- **8 experiencias registradas** en `src/data/experiences/index.ts`, cada una con sus 3 zonas, más el carrusel: **25 escenas editables**.
- Zona 1: `ingredients.webp` (Karma: `ingredients.png`, servido como WebP derivado) con el layout de ingredientes existente.
- Zona 2: `scene-wide-2` con el pedestal a la izquierda, calibrado individualmente.
- Zona 3: `scene-wide` con el pedestal central, la misma transición vertical, movimiento continuo del producto y retorno directo a Colecciones.
- Las nuevas composiciones nacen **vacías y válidas** (sin decorado). Las composiciones de Ayurveda, Sakura y Yozakura no se han tocado: sus 9 zonas son **idénticas píxel a píxel** antes y después (ver § 11).
- Comprobaciones: TypeScript, ESLint, Prettier, Vitest (**315/315**) y `vite build` en verde.

## 3. Archivos creados

| Archivo                                                                                    | Contenido                                                                                                                      |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/data/experiences/amsterdam.ts`                                                        | Experiencia Amsterdam: textos, ingredientes, escenas, luces, paleta                                                            |
| `src/data/experiences/mehr.ts`                                                             | Experiencia Mehr                                                                                                               |
| `src/data/experiences/hammam.ts`                                                           | Experiencia Hammam                                                                                                             |
| `src/data/experiences/jing.ts`                                                             | Experiencia Jing                                                                                                               |
| `src/data/experiences/karma.ts`                                                            | Experiencia Karma                                                                                                              |
| `src/data/experiences/pedestalScene.ts`                                                    | Constructor declarativo `pedestalScene(spec)` de una escena con pedestal a partir de las medidas de la foto, y `sharedPoses()` |
| `src/data/scenes/{amsterdam,mehr,hammam,jing,karma}/{ingredients,properties,closing}.json` | 15 composiciones vacías (esquema v2). Las de ingredientes llevan su bloque `background` con la paleta elegida por luminancia   |
| `tests/collections.test.ts`                                                                | Pruebas de integración de las ocho colecciones                                                                                 |
| `docs/screenshots/colecciones/`                                                            | Capturas de validación (§ 12)                                                                                                  |
| `COLLECTIONS-INTEGRATION.md`                                                               | Este informe                                                                                                                   |

Generados por `npm run optimize:images` (no son imágenes nuevas, sino derivados de los fondos originales, que no se tocan): `public/images/scenes/<id>/generated/{ingredients,scene-wide,scene-wide-2}/{desktop,mobile}.webp` para las cinco colecciones nuevas, y `generated/<base>/full.webp` para los tres PNG de Karma.

## 4. Archivos modificados

| Archivo                                                     | Cambio                                                                                                                                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/data/experiences/index.ts`                             | Registra las ocho experiencias                                                                                                                                                 |
| `src/data/sceneImages.json`                                 | Manifiesto: 22 entradas nuevas; las existentes no cambian                                                                                                                      |
| `tools/optimize-images.mjs`                                 | Si la fuente de una escena no es formato web (PNG), escribe también `full.webp` a tamaño nativo (calidad 82) y lo anota como `entry.full`                                      |
| `src/experience/zoneBackground.ts`                          | `scenePhoto()` usa `entry.full ?? entry.source` (la página nunca dibuja un PNG maestro); `photoFields()`; aplicación del `lighting` de la composición a las zonas con pedestal |
| `src/experience/compositionSchema.ts`                       | `PEDESTAL_ZONES`, `isPedestalZone()`, campo opcional `lighting` (validado solo en zonas con pedestal) y `readLighting()` compartido                                            |
| `src/experience/compositionAdvice.ts`                       | Zonas a mantener despejadas (`KEEP_CLEAR`) de las 10 escenas con pedestal nuevas                                                                                               |
| `src/editor/store.ts`                                       | Corrección de `restore()` (deshacer/rehacer restaura `background` y `lighting`); API `currentSceneLighting / hasSceneLighting / updateSceneLighting / resetSceneLighting`      |
| `src/editor/ProductProperties.vue`                          | Sección «Fondo y apoyo» también en zonas con pedestal; nueva sección «Iluminación del producto»                                                                                |
| `src/scenes/RitualScene.vue`                                | `--scene-pending` (texto «Fotografía pendiente») sigue la paleta solo cuando la tinta es oscura; las colecciones existentes conservan su aspecto                               |
| `tests/experiences.test.ts`, `tests/zoneBackground.test.ts` | Actualizados a ocho experiencias y al campo `full`                                                                                                                             |
| `README.md`, `ASSETS.md`                                    | Documentación de las ocho experiencias y de los recursos                                                                                                                       |

## 5. Arquitectura reutilizada

No hay condicionales por colección. Todo lo específico es **dato tipado**:

- **Motor único**: el mismo `RitualScene.vue`, la misma navegación (un gesto = una zona; Inicio/Fin; en móvil la rueda desplaza primero la lista de propiedades), la misma coreografía vertical, el mismo loader y la misma gestión de modelos.
- **Un único canvas Three.js**: el producto de cada colección es su GLB (`modelSources(url, DEFAULT_TEXTURE_VARIANT)`), con la variante KTX2 de producción por defecto sin cambios (`original`).
- **`RitualExperience`** (`src/types/experience.ts`): textos, ingredientes, fuentes oficiales, acento, luces y una `ExperienceScene` por zona.
- **`pedestalScene(spec)`**: traduce las medidas de la foto (centro del apoyo, anchura del pedestal, relación de la elipse, inclinación) y el «look» (luces, sombra, paleta, velo) en la escena que consume el motor. `horizon = contactY − 0.01`.
- **Composiciones JSON** por colección, zona y dispositivo (`src/data/scenes/<id>/<zona>.json`), cargadas por `sceneComposition.ts`.

## 6. Configuración por colección

### 6.1 Calibración de pedestales (fracciones de la foto)

| Colección | Zona        | contactX | contactY | anchura pedestal | elipse | inclinación |
| --------- | ----------- | -------- | -------- | ---------------- | ------ | ----------- |
| Amsterdam | Propiedades | 0.279    | 0.751    | 0.376            | 0.127  | 0.115       |
| Amsterdam | Cierre      | 0.496    | 0.7015   | 0.398            | 0.117  | 0.105       |
| Mehr      | Propiedades | 0.247    | 0.777    | 0.376            | 0.153  | 0.135       |
| Mehr      | Cierre      | 0.4995   | 0.7355   | 0.433            | 0.128  | 0.115       |
| Hammam    | Propiedades | 0.2305   | 0.6435   | 0.393            | 0.127  | 0.115       |
| Hammam    | Cierre      | 0.4985   | 0.6925   | 0.381            | 0.126  | 0.113       |
| Jing      | Propiedades | 0.25     | 0.756    | 0.394            | 0.10   | 0.09        |
| Jing      | Cierre      | 0.504    | 0.721    | 0.356            | 0.082  | 0.075       |
| Karma     | Propiedades | 0.241    | 0.688    | 0.378            | 0.158  | 0.14        |
| Karma     | Cierre      | 0.4985   | 0.6965   | 0.453            | 0.11   | 0.10        |

Medidas tomadas sobre recortes ampliados con retícula de cada foto original. Las poses (rotación, entrada, giro continuo) son las de Sakura (`sharedPoses()`), de modo que el comportamiento es idéntico al aprobado.

### 6.2 Iluminación y sombra

| Colección | Criterio                                                    | Luz principal / contraluz                                       | Sombra                                              |
| --------- | ----------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------- |
| Amsterdam | Luz de ventanal frío‑cálido a la izquierda; azul delftés    | Principal cálida, contraluz azulado `#c4d3f2`                   | Hacia la derecha                                    |
| Mehr      | Sol bajo y dorado; en el cierre, contraluz desde la derecha | Principal `#ffe2bf`; cierre con más contraluz y exposición 0.82 | Propiedades a la derecha; cierre adelante‑izquierda |
| Hammam    | Vapor y luz difusa cenital; reflejos turquesa               | Contraluz `#bfe4e0`                                             | Suave, corta                                        |
| Jing      | Luz filtrada por celosía y bambú; verdes suaves             | Principal `#fff0dc`, contraluz `#e6f2dc`                        | Hacia la derecha                                    |
| Karma     | Sol alto mediterráneo; turquesa del mar                     | Contraluz `#c6efec`                                             | Hacia la derecha                                    |

### 6.3 Paleta de texto (según la luminancia de cada fondo)

| Colección | Ingredientes                            | Propiedades                   | Cierre                          |
| --------- | --------------------------------------- | ----------------------------- | ------------------------------- |
| Amsterdam | Tinta oscura `#1c2a4d`, velo claro 0.45 | Tinta oscura                  | Tinta oscura, velo {0.55, 0.6}  |
| Mehr      | Tinta oscura `#2e170a`, velo claro 0.45 | Tinta oscura, velo {0.2, 0.6} | Tinta oscura, velo {0.55, 0.6}  |
| Hammam    | Marfil, velo 0.35                       | Marfil `#f8f5ee`              | Marfil                          |
| Jing      | Marfil, velo 0.38                       | Marfil                        | Tinta oscura `#1e3223`          |
| Karma     | Tinta oscura `#103a3d`, velo claro 0.45 | Tinta oscura                  | Tinta oscura, velo {0.42, 0.55} |

Los antetítulos usan un acento más oscuro (o más claro sobre fondo oscuro) que el color de marca para mantener la legibilidad: Amsterdam `#1f3669`, Mehr `#4a2008`, Karma `#155f62`, Jing (cierre) `#2f5234`, Hammam `#f4e3bd`.

## 7. Recursos utilizados

| Colección                    | Zona 1                          | Zona 2                           | Zona 3                         | Modelo                |
| ---------------------------- | ------------------------------- | -------------------------------- | ------------------------------ | --------------------- |
| Ayurveda / Sakura / Yozakura | sin cambios                     | sin cambios                      | sin cambios                    | sin cambios           |
| Amsterdam                    | `ingredients.webp`              | `scene-wide-2.webp`              | `scene-wide.webp`              | `amsterdam-final.glb` |
| Mehr                         | `ingredients.webp`              | `scene-wide-2.webp`              | `scene-wide.webp`              | `mehr-final.glb`      |
| Hammam                       | `ingredients.webp`              | `scene-wide-2.webp`              | `scene-wide.webp`              | `hammam-final.glb`    |
| Jing                         | `ingredients.webp`              | `scene-wide-2.webp`              | `scene-wide.webp`              | `jing-final.glb`      |
| Karma                        | `ingredients.png` → `full.webp` | `scene-wide-2.png` → `full.webp` | `scene-wide.png` → `full.webp` | `karma-final.glb`     |

Todas las rutas son relativas a `public/images/scenes/<id>/` y `public/models/`. Los archivos originales no se han modificado, sustituido ni sobrescrito.

## 8. Recursos ausentes o no usados

- **Fotografías de ingredientes**: ninguna de las siete colecciones distintas de Ayurveda tiene recortes de ingredientes; se muestran el monograma y «Fotografía pendiente», como ya ocurría en Sakura y Yozakura.
- **Karma** solo tiene PNG. Se sirve `full.webp` derivado (331 KB, 453 KB y 669 KB) y las variantes `desktop`/`mobile`; el PNG maestro nunca se descarga.
- **`decorado*.png` / `decorado-*.webp`** (Amsterdam, Mehr, Hammam, Jing, Karma): referencias visuales de decoración. No se usan, porque la decoración de las escenas nuevas te corresponde a ti.
- Hammam y Jing tienen PNG y WebP de los mismos fondos; se usa el WebP.

## 9. Scene Editor

- Abre con `?editor=1` solo en desarrollo. El build de producción no contiene código del editor (búsqueda en `dist/assets/*.js`: 0 coincidencias).
- El selector lista las **8 colecciones × 4 escenas** (carrusel + 3 zonas).
- **Catálogo por colección**: `/__scene-editor/assets?collection=<id>` carga solo la carpeta `parallax/` de la colección activa, con detección automática de archivos nuevos. Ejemplos medidos: Karma 42 recursos, Jing 60, ninguno de otra colección. Un recurso de otra colección se rechaza al validar.
- **Inspector del producto en zonas con pedestal**:
  - _Posición, Rotación, Escala_, igual que antes;
  - **Fondo y apoyo** (nuevo en estas zonas): encuadre X/Y, zoom, apoyo X/Y en la foto y sombra; «Encuadre original» lo restablece;
  - **Iluminación del producto** (nuevo): exposición, luz principal, contraluces, acento y colores principal/contraluz. El primer cambio guarda un bloque `lighting` en la composición; «Restablecer» lo elimina y vuelve a la luz de los datos.
- **Persistencia independiente** por colección, zona y dispositivo: borradores `rituals.sceneEditor.v1.draft.<id>/<zona>` en `localStorage`. Verificado sin pulsar «Guardar»: un cambio en Hammam/cierre solo crea su borrador, Karma queda intacto, y el borrador se recupera tras recargar.
- **Deshacer/rehacer** (Ctrl+Z / Ctrl+Mayús+Z) ahora restaura también `background` y `lighting`.

## 10. Estrategia de carga

- Portada: **0** peticiones a `/images/scenes/`. Los GLB se cargan de forma progresiva, como antes.
- Al entrar en una colección se piden solo sus recursos (las 3 zonas, variante de escritorio o móvil según la pantalla). Recorrer las zonas no genera peticiones nuevas.
- Navegación rápida entre 6 colecciones, 2 vueltas: ninguna petición cruzada, 0 errores y memoria estable (26 MB tras cada vuelta).
- El bundle principal crece **+4,1 KB gzip** (280,80 → 284,96 KB) por los datos de cinco experiencias. Sin dependencias nuevas.

## 11. Pruebas y comprobaciones

| Comprobación                                                                          | Resultado                                                        |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run typecheck`                                                                   | Sin errores                                                      |
| `npx eslint .`                                                                        | Sin errores                                                      |
| `npx prettier --check src tests`                                                      | Correcto                                                         |
| `npx vitest run`                                                                      | **20 archivos, 315 pruebas, todas en verde**                     |
| `npm run build`                                                                       | Correcto; editor ausente del bundle                              |
| Comparación antes/después (build de `HEAD` vs. actual, 1440×900, movimiento reducido) | Ayurveda, Sakura y Yozakura: **diferencia 0,000** en las 9 zonas |
| Movimiento reducido                                                                   | Sin animaciones en curso; el contenido llega completo            |
| Sin WebGL (`?webgl=off`)                                                              | Respaldo CSS igual que en Ayurveda; 0 errores                    |
| Navegación reversible (Fin → Flecha arriba)                                           | Correcta en las 8 a 320 px                                       |
| Desbordamiento horizontal                                                             | Ninguno en las 6 resoluciones                                    |
| Errores y peticiones fallidas en la captura completa                                  | 0 en 144 capturas                                                |

`tests/collections.test.ts` cubre:

- registro;
- las 24 composiciones más el carrusel;
- escenas nuevas sin decorado, y las decoradas conservan el suyo;
- GLB propio con KTX2 `original` por defecto;
- fotos propias y posiciones de pedestal;
- producto dentro de pantalla en 6 viewports;
- ingredientes y fuentes;
- independencia entre colecciones y rechazo de recursos ajenos;
- validación y aplicación de `lighting`;
- ningún PNG dibujado.

### Auditoría Impeccable (accesibilidad, responsive, coherencia)

Contraste medido sobre la fotografía real (la herramienta automática compara con el fondo `#080808` de la página y da falsos positivos):

- **Cuerpos de texto**: mediana ≥ 4,5:1 en casi todas las zonas nuevas, al nivel de las aprobadas.
- **Antetítulos**: corregidos los débiles. En propiedades: Amsterdam 2,3 → 3,4, Mehr 1,8 → 3,7, Karma 2,2 → 3,3. En ingredientes: Karma 3,3 → 5,0. En cierres: Hammam 3,6 → 4,7, Jing 3,9 → 7,0.
- **Pendiente (P2)**: los antetítulos de propiedades de Amsterdam, Mehr y Karma siguen por debajo de 4,5:1, como Sakura (3,8, ya aprobada). La pared de fondo tiene un tono medio; subir a 4,5 requiere un velo claro más fuerte, que cambia la fotografía. Queda a tu criterio.
- **Objetivos táctiles**: ≥ 44 px en botones de navegación y CTA. Los enlaces de la lista de colecciones miden 21 px de alto, pero cumplen el mínimo AA de 24 px por separación, y el patrón ya existía.
- **Foco**: contorno visible de 2 px.
- **Detector de código**: 0 hallazgos.

## 12. Capturas

En `docs/screenshots/colecciones/`:

| Carpeta                                | Contenido                                   |
| -------------------------------------- | ------------------------------------------- |
| `escritorio-1440/`, `escritorio-1920/` | 24 zonas (`<id>-<zona>.jpg`)                |
| `tablet-1024/`, `tablet-768/`          | 24 zonas                                    |
| `movil-390/`, `movil-320/`             | 24 zonas                                    |
| `comparacion/`                         | Ayurveda, Sakura y Yozakura antes/después   |
| `estados/`                             | Sin WebGL y movimiento reducido             |
| `editor/`                              | Scene Editor en Karma y en Jing/Propiedades |

## 13. Limitaciones

- Validación en Chromium emulado (Playwright); no se ha probado en un teléfono físico ni en Safari/Firefox.
- En móvil, la lista de propiedades se superpone parcialmente al producto, igual que en las colecciones existentes.
- La edición en caliente de `RitualScene.vue` puede dejar en la consola del servidor de desarrollo errores de HMR (`useExperienceNavigation() needs provideExperienceNavigation()`). Desaparecen al recargar y no ocurren en el build.
- Las escenas nuevas no tienen decorado, por indicación expresa.

## 14. Mejoras futuras

- Recortes de ingredientes para las siete colecciones.
- WebP de origen para Karma (ahorraría la conversión).
- Decidir el velo de propiedades de Amsterdam, Mehr y Karma (§ 11).
- Un control de «velo» (scrim) en el inspector de fondo para las zonas con pedestal.

## 15. Discrepancias con los textos oficiales

Textos verificados en rituals.com/es-es (página de colección y de la body cream 220 ml de cada una; URLs en `sources` de cada archivo de datos):

| Colección | Tu tabla         | Página oficial                                                               | Decisión                                                |
| --------- | ---------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| Amsterdam | «Yuzu japonés»   | «Yuzu», descrito como «yuzu chino (youzi)… procedente del este de Asia»      | Se usa «Yuzu»                                           |
| Amsterdam | Tulipán holandés | La ficha del producto no describe el «Dutch Tulip»                           | Descripción tomada de la página de colección            |
| Jing      | «Jinjolero»      | La ficha dice «jinjolero» en el texto y «Jínjol» en la lista de ingredientes | Nombre «Jinjolero»; la descripción menciona el «jínjol» |
| Karma     | (crema)          | La body cream es «intensa» con el complejo **Hydra‑Boost**, no Moisture‑Lock | Propiedades con Hydra‑Boost                             |

No se ha inventado ningún ingrediente ni ninguna propiedad.

## 16. Guía para decorar desde el Scene Editor

1. Arranca `npm run dev` y abre `http://localhost:5173/?editor=1`.
2. Elige **colección** y **zona** en la barra superior, y el **tamaño de vista** (escritorio, tablet o móvil, de 1920 a 320 px). Cada colección, zona y dispositivo se guarda por separado.
3. La **Biblioteca** de la izquierda muestra solo la carpeta `public/images/scenes/<id>/parallax/` de esa colección. Para añadir piezas, copia los PNG/WebP a esa carpeta: aparecen sin reiniciar.
4. Arrastra una pieza al lienzo. En la jerarquía, colócala **delante** o **detrás del producto**. Ajusta en el inspector posición, escala, rotación, _Parallax X/Y_, _Profundidad Z_, opacidad, desenfoque y oscilación.
5. Las zonas sombreadas por los avisos marcan lo que debe quedar despejado (texto y producto). El editor avisa si una pieza los tapa.
6. Si hace falta, selecciona **Producto 3D** para afinar:
   - posición, rotación y escala;
   - en **Fondo y apoyo**, el encuadre y el punto de apoyo;
   - en **Iluminación del producto**, la luz;
   - «Restablecer» o «Encuadre original» vuelven a los valores de datos.
7. Usa **Vista previa** para ver la escena con la página real, y **Ctrl+Z / Ctrl+Mayús+Z** para deshacer y rehacer.
8. El trabajo se conserva como borrador en el navegador. **Guardar** escribe el JSON en `src/data/scenes/<id>/<zona>.json`. **Exportar/Importar** permite mover composiciones entre equipos.
9. Antes de guardar, revisa el resultado en escritorio, tablet y móvil.
