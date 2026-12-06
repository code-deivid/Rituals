# Rituals — Immersive 3D Experience

Experiencia web conceptual, cinematográfica e interactiva que recorre ocho colecciones de
Rituals mediante productos tridimensionales. **Proyecto independiente, no afiliado a Rituals
Cosmetics.** No es una tienda: no hay backend, carrito ni pagos.

```bash
npm install
npm run dev         # http://localhost:5173
npm run typecheck   # vue-tsc
npm run lint        # ESLint (typescript-eslint strict-type-checked + vue)
npm run test        # Vitest
npm run build       # typecheck + build de producción
```

La web abre directamente en el carrusel de colecciones. Parámetros útiles en la URL:
`#ritual/ayurveda` abre la experiencia de Ayurveda; `?webgl=off` fuerza el fallback sin WebGL;
`?motion=reduce` fuerza el movimiento reducido.

## Estado por fases

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Arquitectura, geometría de envases, materiales, iluminación | Hecha |
| 2 | Carrusel de 8 colecciones, navegación, rotaciones, transiciones | Hecha |
| 2.5 | Fidelidad visual: envases parametrizables, bote Homme, texturas externas, configuración central | Hecha |
| 2.6 | Modelos GLB definitivos de Ayurveda y Mehr, resplandor solo en el producto activo, preparación para Vercel | Hecha |
| 2.7 | GLB definitivos para siete colecciones (todas salvo Homme), ajuste de la luz de acento | Hecha |
| 3 | Experiencias de ritual guiadas por datos; Ayurveda como prueba de concepto | Hecha (solo Ayurveda) |
| 4 | Experiencias de las demás colecciones, Homme, recursos definitivos de ingredientes | Pendiente |
| 5 | Validación visual Playwright + revisión Impeccable finales | Pendiente |

Las escenas provisionales anteriores (hero, ingredientes, historia) y su máquina de estados se
han retirado: el carrusel es la portada permanente.

## Arquitectura

```text
src/
  data/rituals.ts            Única fuente de datos de las 8 colecciones (tipada)
  types/ritual.ts            Tipos de dominio
  three/                     Todo Three.js; no importa Vue
    core/Stage.ts            Renderer WebGL único y persistente, render bajo demanda
    core/screenSpace.ts      Conversión píxel CSS → mundo (cámara FOV 18°)
    lighting/                PMREM + RoomEnvironment, luces de estudio, luz de acento
    geometry/profiles.ts     Perfiles de torno (tarro y frasco), funciones puras
    geometry/productGeometry LatheGeometry compartida por forma
    materials/               Etiquetas, vetas de tapa, materiales PBR, glow aditivo
    models/                  Interfaz ProductModel + procedural + adaptador GLB
    carousel/carouselLayout  Layout puro del carrusel (testeado)
    carousel/ProductCarousel Modelos, glow, luz de acento y animación (GSAP)
    ritual/RitualDirector    Coreografía 3D de una experiencia de ritual
    ritual/IngredientAtmosphere  Atmósfera de partículas (visual PROVISIONAL)
  types/experience.ts        Tipos de las experiencias (poses, capítulos, ingredientes)
  data/experiences/          Una experiencia por archivo + registro (`index.ts`)
  experience/choreography.ts Motor de coreografía puro (keyframes, scroll → capítulo)
  composables/               Puente Vue ↔ Three, navegación, scroll del ritual
  components/                experience/, carousel/, layout/, ui/
  scenes/                    CollectionsScene (portada) y RitualScene (experiencia)
  utils/                     Gestos de rueda, easing, matemáticas
tests/                       Vitest
```

### Capas en pantalla

1. `ExperienceStage` (z-index 1, fijo): fondo #080808 y el `<canvas>` WebGL único, sin eventos
   de puntero, más la interfaz HTML del carrusel.
2. `RitualScene` (z-index 2), teletransportada a `<body>`: una pista de desplazamiento en el
   flujo normal del documento y una capa fija con los textos de cada capítulo.
3. `SiteHeader` (z-index 20): la marca y, dentro de una experiencia, «Colecciones».

## Cómo funciona Three.js aquí

- **Un solo renderer** (`Stage`) para toda la experiencia: ACESFilmic, sRGB, `alpha: true`, DPR
  limitado a 2 y a un presupuesto de ~5,2 Mpx (pantallas 4K).
- **Render bajo demanda.** No hay bucle permanente: cualquier cambio llama a `requestRender()`.
  Las animaciones GSAP piden fotogramas en `onUpdate`; con la escena quieta no se dibuja nada.
- **Colocación en píxeles** (técnica de KALAPA). La cámara tiene un FOV de 18° a 10 unidades. Una
  pose `{x, y, height}` en px se convierte a mundo con `worldPerPixel(depth)`, así el HTML (nombre,
  controles) se coloca exactamente bajo el producto usando `activeBottom`.
- **Escala uniforme.** El layout solo produce una altura por producto, aplicada con
  `scale.setScalar()`. La perspectiva viene de la cámara real y de rotaciones Y/Z, nunca de
  `scaleX`/`scaleY`. Hay un test que lo comprueba.
- **Modelado procedural.** Los perfiles se resamplean por longitud de arco (UV sin distorsión) y
  se normalizan a 1 unidad de alto con la base en y = -0,5. Cuerpo y tapa son mallas separadas;
  la etiqueta es un cilindro abierto de unos 165° justo por encima del cuerpo, con una textura
  generada en canvas en proporción física (el texto no se estira al envolver el envase).
- **Iluminación.** RoomEnvironment difuminado para los reflejos, luz principal cálida, dos
  contraluces fríos que recortan las siluetas sobre el negro y una luz puntual de acento
  del color de la colección activa en la base. El resplandor inferior es un plano con shader
  aditivo que no escribe alfa, así ilumina el fondo HTML sin pintar un rectángulo.
- **Carga progresiva.** Los modelos se construyen uno por fotograma, empezando por el activo y
  los adyacentes, y se compilan (`renderer.compile`) al entrar, para evitar tirones al aparecer.
- **Liberación de recursos.** Cada modelo libera sus materiales y su textura de etiqueta. La
  geometría y las texturas de tapa compartidas se liberan al desmontar el stage.

### Movimiento del carrusel

Todo deriva de un único valor continuo, `position`, animado con GSAP. Para cada producto se
calcula su distancia en el anillo y de ella salen, por interpolación, el desplazamiento
horizontal, la escala **uniforme**, la inclinación, el giro hacia el centro, la presencia y el
glow. El giro durante el deslizamiento es una función pura de la posición (`glideRotation`):

- `full-turn` (por defecto, como en la referencia KALAPA): una vuelta completa por paso, de modo
  que se ve el lateral y la parte trasera antes de quedar de frente;
- `swing`: un balanceo de `sin(π · fracción)` con la amplitud configurada.

En ambos modos el giro vale exactamente 0 en cada posición entera. Al terminar, la posición se
fija en el entero de destino, así que el producto queda centrado y con la etiqueta de frente.
Una orden nueva siempre parte de los valores vivos: interrumpir una transición la redirige sin
saltos.

### Configuración central

`src/config/experience.ts` reúne todos los ajustes visuales, sin tocar ningún componente:

- `carouselConfig.transition`: duración por paso, tiempo extra por paso adicional, curva y
  adelanto máximo;
- `carouselConfig.rotation`: modo (`full-turn` o `swing`), número de vueltas y amplitud;
- `carouselConfig.layouts`: separación (`slotOffsets`), escala de los secundarios
  (`slotScales`) y altura del producto principal para móvil, tablet y escritorio;
- `carouselConfig.tilt`, `depthPerSlot` y `presence`: inclinación, profundidad y atenuación;
- `carouselConfig.glow`: intensidad, tamaño y brillo interior de la base;
- `lightingConfig`: exposición, entorno, luz principal, contraluces, relleno, acento y softboxes;
- `packagingDisplayHeight`: altura de cada familia de envase respecto al tarro (los envases se
  alinean sobre la misma base).

### Envases

`src/types/packaging.ts` describe dos familias, `cream-jar` (tarro de 220 ml) y `foam-can`
(bote de espuma de 200 ml). Cada colección puede sobrescribir cualquier medida en
`model.dimensions`, y la geometría se cachea por forma y dimensiones. Un sombreado bakeado en
los vértices oscurece la junta entre tapa y cuerpo, como en un packshot real.

## Navegación

- `composables/useExperienceNavigation.ts` guarda la vista (`collections` o `ritual`) y la fase
  (`idle`, `entering`, `leaving`). Abrir una experiencia añade una entrada al historial
  (`#ritual/<id>`), así que el botón Atrás del navegador vuelve al carrusel. Un enlace directo
  también deja una entrada del carrusel detrás.
- En el carrusel, la rueda (vertical u horizontal), ← → y deslizar cambian de colección, con
  navegación circular. `utils/wheelGesture.ts` convierte la rueda en gestos discretos: un golpe
  de trackpad con toda su inercia produce exactamente un paso (testeado).
- Dentro de una experiencia **no se intercepta nada**: el documento se desplaza de forma nativa
  (rueda, teclado, barra espaciadora, Inicio/Fin, táctil). Escape, «Colecciones», la marca y
  «Volver a las colecciones» regresan al carrusel con la misma colección seleccionada.
- No hay `preventDefault` en ninguna parte. El carrusel es `inert` mientras hay una experiencia
  abierta, el foco pasa al título de la experiencia al entrar y vuelve a «Descubrir ritual» al
  salir. Los cambios de vista se anuncian en una región `aria-live`.

## Experiencias de ritual

Cada colección puede tener una experiencia individual. **Solo Ayurveda la tiene por ahora**; las
demás conservan el enlace «Ver colección» a rituals.com en el carrusel.

### Cómo funciona

1. **Entrada (escena A).** «Descubrir ritual» monta `RitualScene`. `RitualDirector` toma
   prestado el modelo activo del carrusel (el mismo objeto: no se recrea nada ni se recarga el
   GLB) mediante `ProductCarousel.setActivePoseHook`. Un único valor `transition` (GSAP, 2 s)
   lleva el carrusel a modo foco: los secundarios se apartan, encogen y se apagan, los textos y
   controles del carrusel se desvanecen, y el producto pasa de su pose del carrusel a la primera
   pose de la experiencia. La luz se interpola hacia la iluminación propia del ritual.
2. **Scroll.** `useRitualScroll` mide las secciones de la pista y convierte `scrollY` en una
   «posición de capítulo» continua (2,5 = mitad del tercer capítulo). El navegador desplaza la
   página con normalidad; el producto suaviza su propio movimiento (seguimiento exponencial).
3. **Coreografía.** Cada experiencia define keyframes anclados a capítulos (`{ chapter, at }`)
   con solo los valores que cambian: posición en fracciones de la ventana, tamaño, giro,
   inclinación, elevación e inclinación de la tapa y resplandor. `samplePose` interpola con una
   curva quíntica, así que es determinista y **reversible**: subir reproduce el mismo camino al
   revés. Hay una coreografía `wide` (escritorio) y otra `narrow` (vertical/móvil).
4. **Textos.** Cada capítulo calcula su visibilidad con `chapterReveal` y la pasa a CSS como
   `--reveal` (opacidad, desplazamiento y desenfoque). Los textos que van bajo el producto se
   colocan a partir de la propia coreografía.
5. **Salida.** El texto se desvanece, el producto vuelve por el camino más corto a su pose del
   carrusel (`transition` 1 → 0) y los secundarios regresan. Después se desmonta la experiencia.

La cámara no se mueve: el «movimiento de cámara» se hace en espacio de pantalla (posición,
escala y profundidad del producto), porque la colocación en píxeles depende de un FOV fijo.

Con `prefers-reduced-motion` la entrada y la salida duran 0,35 s, el producto no gira ni se
inclina (la tapa sí se eleva para mostrar la apertura), la atmósfera se atenúa y los textos solo
cambian de opacidad. Sin WebGL se muestra la silueta del envase en la introducción y el cierre.

### Añadir la experiencia de otra colección

1. Crear `src/data/experiences/<id>.ts` con un `RitualExperience`: color de interfaz, iluminación,
   ingredientes (con su visual: `atmosphere`, `image` o `model`), capítulos, coreografías `wide`
   y `narrow`, cierre y fuentes oficiales.
2. Registrarla en `src/data/experiences/index.ts`.

No hace falta tocar componentes ni código 3D: el carrusel mostrará «Descubrir ritual» para esa
colección y `tests/experiences.test.ts` comprobará la integridad de los datos. Los visuales
`image` y `model` de ingredientes están tipados pero **todavía no tienen renderizador**; habrá que
implementarlo cuando existan los recursos (ver `ASSETS.md`, sección 6).

## Sustituir modelos y texturas

### Modelos GLB (Blender)

Estado actual de los modelos:

| Colección | Modelo | Archivo | Peso |
|---|---|---|---|
| Sakura | GLB definitivo (Blender) | `public/models/sakura-final.glb` | 470 KB |
| Yozakura | GLB definitivo (Blender) | `public/models/yozkura-final.glb` (así se llama el archivo) | 482 KB |
| Ayurveda | GLB definitivo (Blender) | `public/models/ayurveda-final.glb` | 1,24 MB |
| Mehr | GLB definitivo (Blender) | `public/models/mehr-final.glb` | 882 KB |
| Karma | GLB definitivo (Blender) | `public/models/karma-final.glb` | 873 KB |
| Jing | GLB definitivo (Blender) | `public/models/jing-final.glb` | 478 KB |
| Hammam | GLB definitivo (Blender) | `public/models/hammam-final.glb` | 1,60 MB |
| Homme | Procedural (bote de espuma) | — | — |

Los GLB traen incrustadas la etiqueta, las texturas y los materiales PBR (color, roughness,
metalness, normal maps, clearcoat y, en varios, un degradado del cuerpo en el segundo juego de
UV). Se usan tal cual: no se recolorean, no se sustituye la etiqueta y no se genera ninguna
etiqueta procedural encima. Si el GLB no carga, se usa el procedural como respaldo.

Al cargarlos, `GltfProduct` hace estos ajustes sin modificar el archivo:

- **Nombres:** acepta `lid`/`label` y sus duplicados de Blender (`lid.001`, `label.003`;
  GLTFLoader quita el punto de los nodos, así que también `lid001`). No presupone que todos
  los archivos tengan la misma estructura de materiales.
- **Pivote:** el eje de giro se sitúa en el centro del cuerpo (los archivos traen el tarro
  desplazado en X: ~1,04 en Ayurveda, ~−0,31 en el resto).
- **Orientación:** gira el modelo para que el centro de los vértices de `label` quede de frente
  (compensa los ~6,5° de rotación que traen los nodos).
- **Escala:** escala uniforme a 1 unidad de alto con la base en −0,5, igual que el procedural;
  ningún eje se deforma.
- **Materiales:** se clonan por producto, se aplica anisotropía a todas sus texturas y, como
  secundario, se atenúan color, reflejos y clearcoat. Al liberar el producto se liberan también
  sus texturas incrustadas.

Para añadir otro:


1. Modela el envase con la etiqueta mirando a **+Z** (frente a cámara) y el eje vertical en Y.
2. Agrupa todas las mallas de la tapa bajo un objeto llamado **`lid`**. El resto se trata como cuerpo.
3. Exporta en GLB (glTF Binary), con +Y arriba y texturas incrustadas, a `public/models/<id>.glb`
   (nombre en minúsculas: Vercel distingue mayúsculas y un test lo comprueba).
   La escala da igual: el modelo se normaliza a 1 unidad de alto al cargarse.
4. En `src/data/rituals.ts` pon `model.glbUrl: '/models/<id>.glb'`. Los tests comprueban que el
   archivo existe con ese nombre exacto y que dos colecciones no comparten GLB.

`GltfProduct` implementa la misma interfaz `ProductModel` que el modelo procedural. Si el GLB
falla al cargar, se usa el procedural automáticamente. Si comprimes con meshopt o Draco,
registra el decodificador en `GltfProduct.load`.

### Texturas

Cada colección tiene tres campos en `rituals.ts`: `textures.label`, `textures.lid` y
`textures.lidBump`. Los tamaños, formatos y carpetas están en `ASSETS.md`.

- Si un campo es `null`, **no se hace ninguna petición** y se usa directamente el fallback
  procedural (etiqueta en canvas y vetas generadas).
- Con una ruta, `TextureLibrary` carga el archivo:
  - una sola petición por archivo, compartida entre los usuarios y con contador de referencias;
  - sRGB para el color y espacio lineal para el relieve, con anisotropía máxima;
  - si el archivo falla, se muestra un aviso y se usa el fallback;
  - el archivo se libera cuando nadie lo usa.
- Los modelos se construyen uno por fotograma, empezando por el activo (carga progresiva).
- En un GLB, el material llamado `label` recibe `textures.label` y el material `lid` recibe
  `textures.lid` y `textures.lidBump`.

## Datos verificados

Cada colección se representa con un producto concreto (`product`), cuya ficha en
rituals.com/es-es se comprobó el 5 de diciembre de 2026 (todas las páginas respondieron 200):

- Los ingredientes y las notas proceden de la descripción oficial de cada ingrediente en esa
  ficha.
- `collectionIngredients` recoge lo que añade la colección. Por ejemplo, la página de Hammam
  menciona el romero, mientras que la crema corporal lista el aceite de argán y el eucalipto.
- Homme se representa con el **Homme Foaming Shower Gel, 200 ml** (SKU 1119072), un bote negro
  con cierre de giro. Su par de ingredientes es «Madera de cedro & Vitamin E Complex».
- Los enlaces «Ver colección» apuntan a `https://www.rituals.com/es-es/collection/<id>`.

## Despliegue provisional en Vercel

El proyecto se despliega como una aplicación Vite estática (sin backend ni rutas de servidor).
`vercel.json` fija la configuración:

- **Framework** `vite`, instalación con `npm ci`, build con `npm run build` (typecheck + Vite)
  y salida en `dist/`. Node ≥ 20.19 o ≥ 22.12 (`engines` en `package.json`, exigido por Vite 8).
- **No indexable:** `<meta name="robots" content="noindex, nofollow">` en `index.html` y la
  cabecera `X-Robots-Tag: noindex, nofollow` en todas las respuestas. No hay `robots.txt` con
  `Disallow`, a propósito: si los buscadores no pueden rastrear la página, tampoco ven el
  `noindex`. **Quita ambos antes del lanzamiento público.**
- **Caché:** `/assets/*` lleva hash en el nombre y se cachea un año (`immutable`). Los GLB de
  `/models/*` no llevan hash y se han sustituido varias veces con el mismo nombre, así que se
  revalidan en cada visita (`max-age=0, must-revalidate`): si no han cambiado, la respuesta es
  un 304 sin cuerpo.
- El build solo incluye `index.html`, `assets/`, `favicon.svg`, los siete GLB finales (6,2 MB) y las
  carpetas vacías de `public/textures/` (los `.gitkeep`, 0 bytes). La herramienta de
  exportación (`tools/export-glb.html` y `src/dev/`) no forma parte del build.
- Todas las rutas de recursos son absolutas desde la raíz (`/models/…`) y en minúsculas, así que
  se comportan igual en Windows y en Linux.
