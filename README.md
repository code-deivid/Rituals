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
`#ritual/<id>` abre la experiencia de cualquiera de las ocho colecciones (`ayurveda`, `sakura`,
`yozakura`, `amsterdam`, `mehr`, `hammam`, `jing`, `karma`); `?webgl=off` fuerza el fallback sin WebGL;
`?motion=reduce` fuerza el movimiento reducido.

## Estado por fases

| Fase | Contenido                                                                                                                                                                               | Estado                |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1    | Arquitectura, geometría de envases, materiales, iluminación                                                                                                                             | Hecha                 |
| 2    | Carrusel de 8 colecciones, navegación, rotaciones, transiciones                                                                                                                         | Hecha                 |
| 2.5  | Fidelidad visual: envases parametrizables, bote Homme, texturas externas, configuración central                                                                                         | Hecha                 |
| 2.6  | Modelos GLB definitivos de Ayurveda y Mehr, resplandor solo en el producto activo, preparación para Vercel                                                                              | Hecha                 |
| 2.7  | GLB definitivos para siete colecciones (todas salvo Homme), ajuste de la luz de acento                                                                                                  | Hecha                 |
| 3    | Experiencias de ritual guiadas por datos; Ayurveda como prueba de concepto                                                                                                              | Hecha (solo Ayurveda) |
| 3.1  | Experiencia replanteada en cuatro zonas a pantalla completa (scroll por secciones, referencia HIVEN)                                                                                    | Sustituida por 3.2    |
| 3.2  | Recorrido continuo ligado al scroll nativo (GSAP ScrollTrigger con `scrub`), sin scroll snap                                                                                            | Sustituida por 3.3    |
| 3.3  | Zonas a pantalla completa (un gesto = una transición completa), sin indicadores, regreso directo al carrusel, escenas fotográficas con pedestal y capas con parallax en las zonas 3 y 4 | Hecha (solo Ayurveda) |
| 3.4  | Homme sustituida por Amsterdam Collection (GLB definitivo, luz blanca neutra); retirado el bote de espuma procedural                                                                    | Hecha                 |
| 3.5  | Decoración en JSON por colección y zona, 23 pétalos por zona en cuatro planos de profundidad, Scene Editor integrado (solo desarrollo)                                                  | Hecha (solo Ayurveda) |
| 3.6  | Carrusel con escenas fotográficas por colección (Ayurveda y Yozakura), Scene Editor v2 (viewport escalado, paneles, producto 3D editable por zona)                                      | Hecha (2 de 8 fondos) |
| 4    | Auditoría de rendimiento (`PERFORMANCE-AUDIT.md`), sin optimizaciones                                                                                                                   | Hecha                 |
| 4.1  | Fotos en las 8 colecciones con calibración propia y variantes optimizadas, 3 productos en móvil, carga progresiva, experiencia sin zona de presentación (3 zonas)                       | Hecha                 |
| 4.4b | Experiencias de Sakura y Yozakura: datos, escenas calibradas, composiciones por dispositivo, variantes de 1920 px de las fotos con pedestal                                             | Hecha                 |
| 4.4c | Integración de las ocho colecciones: Amsterdam, Mehr, Hammam, Jing y Karma con sus tres zonas, calibración de pedestales, iluminación por zona editable (`COLLECTIONS-INTEGRATION.md`)  | Hecha                 |
| 5    | Validación visual Playwright + revisión Impeccable finales                                                                                                                              | Pendiente             |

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
    ritual/RitualDirector    Lleva el producto del carrusel a la experiencia y aplica la pose del scroll
  types/experience.ts        Tipos de las experiencias (composiciones, poses, ingredientes, propiedades)
  data/experiences/          Una experiencia por archivo + registro (`index.ts`)
  experience/choreography.ts Coreografía pura: pista de scroll, pose continua, capas, arco
  composables/               Puente Vue ↔ Three, navegación, línea de tiempo del ritual
  components/                experience/, carousel/, layout/, ui/
  scenes/                    CollectionsScene (portada) y RitualScene (experiencia)
  utils/                     Gestos de rueda, easing, matemáticas
tests/                       Vitest
```

### Capas en pantalla

1. `ExperienceStage` (z-index 1, fijo): fondo #080808 y el `<canvas>` WebGL único, sin eventos
   de puntero, más la interfaz HTML del carrusel.
2. `RitualScene` (z-index 2), teletransportada a `<body>`: cuatro secciones reales a pantalla
   completa en el flujo normal del documento, con sus textos e imágenes.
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

El nombre de la colección seleccionada usa **EB Garamond Regular** (400, sin cursiva), la
alternativa libre (SIL Open Font License) a Garamond, alojada en
`public/fonts/eb-garamond-latin-400.woff2` con su licencia (`EB-Garamond-OFL.txt`) y declarada con
`@font-face` y `font-display: swap` en `styles/main.scss` (`--font-collection`). Sin peticiones a
Google Fonts. Solo afecta a `.carousel-caption__name`; el resto de la identidad no cambia.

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
- `packagingDisplayHeight`: altura de cada familia de envase respecto al tarro (hoy solo el tarro;
  los envases se alinean sobre la misma base).

### Envases

`src/types/packaging.ts` describe la familia `cream-jar` (tarro de 220 ml), la única que usan
las ocho colecciones desde que Amsterdam Collection sustituyó a Homme (el bote de espuma
`foam-can`, su etiqueta alta y el acabado `matte` se retiraron). Cada colección puede
sobrescribir cualquier medida en `model.dimensions`, y la geometría se cachea por forma y
dimensiones. Un sombreado bakeado en
los vértices oscurece la junta entre tapa y cuerpo, como en un packshot real.

## Navegación

- `composables/useExperienceNavigation.ts` guarda la vista (`collections` o `ritual`) y la fase
  (`idle`, `entering`, `leaving`). Abrir una experiencia añade una entrada al historial
  (`#ritual/<id>`), así que el botón Atrás del navegador vuelve al carrusel. Un enlace directo
  también deja una entrada del carrusel detrás.
- En el carrusel, la rueda (vertical u horizontal), ← → y deslizar cambian de colección, con
  navegación circular. `utils/wheelGesture.ts` convierte la rueda en gestos discretos: un golpe
  de trackpad con toda su inercia produce exactamente un paso (testeado).
- Dentro de una experiencia, cada gesto (rueda, trackpad con toda su inercia, deslizar, teclado)
  lleva a la zona siguiente o anterior (ver «Experiencias de ritual»). El documento no se
  desplaza; los escuchadores son pasivos, sin `preventDefault` sobre la rueda ni el táctil.
- **Regreso directo.** Escape, «Colecciones», la marca, «Volver a las colecciones» y el botón
  Atrás del navegador vuelven al carrusel **desde cualquier zona o a mitad de una transición**,
  sin reproducir el recorrido inverso: primero se congela la navegación por zonas
  (`useZoneNavigation.freeze()`: se detiene el tween y no se pinta ningún fotograma más), de modo
  que la última pose aplicada es la pose real del producto; después `RitualDirector.exit()`
  mezcla esa pose con la del carrusel en un solo movimiento de 1,8 s
  (`cubic-bezier(.6, 0, .3, 1)`), mientras los textos (0,45 s) y la escena (1,1 s) se desvanecen,
  la luz vuelve a la del estudio y los productos secundarios regresan. Como no hay scroll de
  documento, no hay nada que restablecer y no puede haber fotogramas intermedios erróneos. Se
  conserva la colección seleccionada.
- No hay indicadores visibles de posición (ni «01 / 04», ni «Desliza», ni «03 / 08» en el
  carrusel). La posición se sigue anunciando en regiones `aria-live` y en texto solo para lectores
  de pantalla («Colección 3 de 8», «Sección 2 de 4»).
- El carrusel es `inert` mientras hay una experiencia abierta; el foco pasa al título de la
  experiencia al entrar y vuelve a «Descubrir ritual» al salir.

## Experiencias de ritual

Cada colección tiene una experiencia individual: **las ocho** (Ayurveda, Sakura, Yozakura,
Amsterdam, Mehr, Hammam, Jing y Karma; integración detallada en `COLLECTIONS-INTEGRATION.md`).
Todas usan el
mismo componente (`RitualScene`), la misma coreografía, el mismo motor de parallax y animación
(`SceneMotion`, deriva WAAPI) y el mismo lienzo Three.js: solo cambian sus datos
(`src/data/experiences/<id>.ts`), sus composiciones (`src/data/scenes/<id>/*.json`) y sus
recursos (`public/images/scenes/<id>/`).

**Carga bajo demanda.** Nada de una experiencia se pide durante la carga del carrusel: la escena
se monta al pulsar «Descubrir ritual» y solo pide los archivos de esa colección (comprobado con
Playwright: 0 peticiones de `/images/scenes/` en la portada; al abrir Sakura, 0 de Ayurveda o
Yozakura). La foto y la decoración de la zona 1 van primero; las de las zonas 2 y 3 se piden a la
vez con prioridad baja (`fetchpriority="low"`). Al volver a Colecciones la escena se desmonta:
imágenes, animaciones de deriva y estado se liberan (0 elementos y 0 animaciones activas tras el
regreso).

### Tres zonas, una coreografía continua

La experiencia son **tres zonas a pantalla completa**, que son los puntos de reposo de una sola
coreografía continua (`experience/choreography.ts`). Un valor, `progress` (0 → 2), describe todo:
la pose del producto, la visibilidad de cada capa de texto y la presencia de cada escena. El
carrusel ya presenta el producto, así que no hay zona de presentación (se retiró en la fase 4.1).

1. **Ingredientes.** Al pulsar «Descubrir ritual», los productos laterales se apartan, la foto del
   carrusel se desvanece, desaparecen sus textos y controles, y el producto avanza directamente a
   su pose de ingredientes, grande y recortado por el borde inferior (`RitualDirector.enter`,
   sin pose intermedia). Después aparecen el título, las fotos y los textos de los ingredientes,
   en arco (`ingredientArc`). El nombre de la colección queda en un `h1` solo para lectores de
   pantalla, y el foco pasa al título de los ingredientes.
2. **Propiedades.** Los ingredientes se desvanecen; el producto viaja a la izquierda, se reduce y
   se posa en el pedestal de una escena fotográfica que sale del negro. El resplandor inferior se
   apaga, aparece la sombra de contacto y las propiedades entran escalonadas a la derecha.
3. **Escena final.** Como si se bajara por la página: las dos escenas son secciones consecutivas
   a pantalla completa. La foto de las propiedades sube y sale por arriba, con sus textos, mientras
   la final entra desde abajo, pegada a ella, las dos siempre opacas. El producto, siempre
   visible, deja el pedestal izquierdo en un arco suave (su sombra se va al despegar), va al centro
   reduciéndose y se posa en el pedestal central cuando este ya está quieto; entonces aparece la
   nueva sombra, y la cita, «Ver la colección» y «Volver a las colecciones» se asientan arriba. La
   tapa no se abre en ningún momento.

### Navegación por zonas

- **Un gesto, una zona.** `useZoneNavigation` anima `progress` con un único tween de GSAP hasta la
  zona siguiente (1,9 s y 2,2 s según el tramo, `TRANSITIONS`). La transición se reproduce
  siempre completa; el visitante puede quedarse en una zona indefinidamente.
- **Inercia.** `WheelGestureDetector` agrupa un golpe de trackpad con toda su inercia en un solo
  paso. Mientras una transición avanza, más gestos en la misma dirección no la alargan
  (`nextZone`); un gesto en sentido contrario la invierte desde donde está, con una curva suave.
- **Sin teletransportes.** El tween parte siempre del `progress` real, y la pose se calcula a
  partir de él en cada fotograma: no hay una «pose de origen» que pueda calcularse mal (el error
  de la fase 3.1 era actualizar la zona antes de calcular la pose de partida).
- **Hacia arriba** se recorre el mismo camino al revés.
- **Teclado:** ↓, AvPág y Espacio avanzan; ↑, RePág y Mayús+Espacio retroceden; Inicio y Fin van
  a la primera y la última zona. Espacio sobre un botón o enlace lo activa, como siempre.
- **Zonas más altas que la pantalla** (las propiedades en un móvil pequeño): la capa se desplaza de
  forma nativa por dentro (`overflow-y: auto`, `overscroll-behavior: contain`); la rueda, el
  táctil y el teclado la leen hasta el final antes de pasar de zona, y el producto acompaña ese
  desplazamiento, salvo en una zona con escena (`productAnchor: 'fixed'`): ahí sigue sobre su
  pedestal. En vertical, las propiedades con escena se leen en una banda sobre el producto que se
  desplaza por sí sola y se funde en su borde inferior; la rueda o el dedo fuera de la banda
  también la desplazan.

### Cómo se anima

- **Producto.** `RitualDirector` toma prestado el modelo activo del carrusel (el mismo objeto, sin
  recargas) con `ProductCarousel.setActivePoseHook`, y aplica la pose que recibe (`setPose`). No
  anima nada por su cuenta.
- **Canales por tramo.** X, Y, profundidad, escala, giro, inclinaciones y resplandor se mueven
  cada uno en su parte del tramo (`TRANSITIONS[i].channels`), con
  `cubic-bezier(.45, 0, .2, 1)`. Al llegar a un pedestal (`LANDING`) el desplazamiento lateral
  termina antes y la bajada usa una curva propia (`dropEase`), de modo que el producto llega sobre
  el pedestal y después se posa. Entre dos pedestales (`PEDESTAL_TO_PEDESTAL`) todo se mueve a la
  vez y el producto describe un arco (`lift`, 7,5 % de la altura) para despegarse de la superficie. En vertical, la subida y la escala terminan antes (62 %) para no
  cruzarse con el texto siguiente.
- **Textos.** Cada fotograma fija `--in` y `--out` (0–1) en cada capa; los elementos entran
  escalonados (`--d`) y salen juntos (`LAYER_WINDOWS`).
- **Escenas.** `sceneAmountAt(progress, zona, hasScene)` da, para cada escena, valores
  separados: la opacidad de su foto (`set`, solo cambia junto al escenario negro, del 15 % al 85 %
  del tramo), su **posición vertical** (`shift`, en alturas de pantalla: 0 en su sitio, −1 justo
  encima, 1 justo debajo), su peso en la luz (`weight`) y su sombra de contacto (`contact`: se va
  en el primer 12 % del despegue y llega en el último 30 % del aterrizaje). Entre dos escenas
  (`slidesBetweenScenes`) ambas fotos quedan al 100 % y se desplazan juntas con `translate`, la
  segunda exactamente debajo de la primera (`shift` de una = `shift` de la otra + 1: sin huecos
  ni solapes), del 4 % al 82 % del tramo (`SLIDE_WINDOW`), así que el pedestal final ya está quieto
  cuando el producto se posa. La foto, su sombra de contacto (dibujada en la misma capa) y los
  textos de la zona se desplazan juntos; el pedestal 3D provisional, si lo hay, también. Los textos
  de la escena que se va no se desvanecen: salen con ella; los de la que llega se asientan del 68 %
  al 100 % (`SLIDE_LAYER_ENTER`, `zoneLayerAt`), para no cruzarse con el producto. La luz del
  producto es la mezcla ponderada de la de cada escena (`RitualDirector.setScenes`).
- **La cámara no se mueve**: la colocación en píxeles depende de un FOV fijo.

Con `prefers-reduced-motion` cada tramo dura 0,35 s, no hay deslizamiento vertical entre escenas
(la siguiente aparece en su sitio con un fundido breve, para no mover toda la pantalla), el
producto solo cambia de posición y escala
y los textos solo cambian de opacidad. Sin WebGL, la silueta del envase sigue el mismo recorrido.

### Carrusel con escenas fotográficas

Las **ocho colecciones** tienen fotografía: el carrusel de inicio se compone sobre una sala
fotografiada. El producto activo se apoya en el pedestal central de la foto y los laterales siguen
flotando, con sus inclinaciones y escalas. El estudio negro queda solo como respaldo, si no se
puede cargar ninguna versión de la foto.

- **Datos:**
  - `src/data/carouselCalibration.json` guarda las medidas de cada foto, tomadas sobre esa foto
    (no se copian valores de una colección a otra):
    - pedestal: centro, ancho y perspectiva de la superficie;
    - inclinación y escala del producto;
    - encuadre horizontal y vertical;
    - luz: exposición, luz principal, contraluces, acento y resplandor;
    - sombra;
    - paleta de textos y controles.
  - `src/data/carouselImages.json` es el manifiesto de las variantes que genera
    `npm run optimize:images`.
  - `src/data/carouselScenes.ts` combina los dos (tipos en `src/types/carousel.ts`).
  - El Scene Editor ajusta cada colección por pantalla (zona «Inicio · Carrusel») y lo guarda en
    `src/data/scenes/<id>/carousel.json`.
- **Productos visibles** (`carouselConfig.layouts[*].neighbours`):
  - escritorio: 3 a cada lado, como antes;
  - tablet horizontal: 2;
  - teléfono y tablet vertical: 1 (tres productos en total).
  - Los demás esperan fuera de pantalla y entran deslizándose desde su lado. No se dibujan y no se
    preparan en la GPU hasta que la navegación se acerca: se cargan el activo, sus vecinos y uno
    más por lado, en tiempo ocioso (ver `PERFORMANCE-AUDIT.md`, sección 12).
- **Cálculo:** `src/three/carousel/carouselStage.ts` es puro y compartido.
  - El carrusel 3D lleva al pedestal el producto que ocupa el centro, con un peso que se desvanece
    con la distancia en el anillo.
  - La foto (`CarouselBackdrop.vue`, HTML detrás del canvas, nunca una textura WebGL) dibuja la
    sombra de contacto con los mismos números.
- **Transiciones** (flechas, rueda, teclado, gestos):
  - La foto entrante aparece sobre la saliente, que sigue opaca debajo: nunca hay un fotograma
    negro.
  - El fundido ocurre en mitad del deslizamiento, mientras los productos se cruzan, así que no se
    ven dos pedestales a la vez.
  - Hacia una colección sin foto, la foto se desvanece sobre el estudio negro.
  - La luz pasa de una escena a otra con el mismo peso y las duraciones del carrusel no cambian.
- **Experiencias:**
  - Al entrar en un ritual la foto se desvanece con el carrusel.
  - Al volver con «Colecciones», reaparece en cuanto empieza el regreso, por debajo de la escena
    que se va, y el producto aterriza en un pedestal que ya está ahí.
  - La transición vertical entre zonas no se ha tocado.
- **Carga:**
  - Solo la colección activa y sus vecinas tienen `<img>`.
  - La foto inicial se pide sola y con prioridad alta; las vecinas, cuando ha llegado.
  - Una foto entra a un paso de distancia y sale a dos, así que ir y volver no la pide otra vez.
  - En pantallas verticales se usa la variante móvil (1080 × 1620, recortada alrededor del
    pedestal) si su recorte cubre lo visible. Si no, la de escritorio (1920 × 1080), con el
    original en `srcset` para pantallas grandes.
  - Si una variante falla, se usa el original, con la misma alineación: las posiciones se miden
    sobre el original y cada variante declara su recorte.
  - Si la foto o el modelo del destino aún no han llegado, el paso espera, como máximo 1,5 s,
    manteniendo la composición actual. Luego se reproduce la transición normal.
- **Accesibilidad:**
  - Con `prefers-reduced-motion`, o sin WebGL (la silueta también se apoya en el pedestal), la foto
    cambia con un fundido CSS corto.
  - Los textos llevan una sombra suave y un velo degradado estático (sin filtros) y las flechas un
    relleno translúcido, para leerse sobre la foto.

### Escenas fotográficas con pedestal

Cualquier zona puede tener su escena opcional en `scenes` (`types/experience.ts`,
`ExperienceScene`, por zona: `scenes.properties`, `scenes.closing`…). Las zonas sin escena
conservan el escenario negro. Cada escena tiene:

- `image.wide` / `image.narrow`: fotografía horizontal y, opcionalmente, vertical (o `null`).
- `framing.wide` / `framing.narrow`, en fracciones de la imagen: tamaño original, punto de enfoque
  del recorte (`focusX`, `focusY`), `centerPedestal` (centrar el pedestal al recortar en
  vertical, sin salirse de la foto), **centro de la superficie superior del pedestal**
  (`contactX`, `contactY`), ancho del pedestal (`pedestalWidth`), tamaño del producto respecto al
  pedestal (`productScale`), perspectiva de la superficie (`surfaceRatio`: alto ÷ ancho de su
  elipse), inclinación del producto (`tilt`, para verlo desde la altura de la cámara de la foto) y
  horizonte del decorado provisional.
- `lighting`, `shadow` (opacidad, tamaño, desplazamiento lejos de la luz), `palette` (colores de
  los textos sobre la foto) y `provisional` (decorado sin foto).

En una zona con escena, la pose de esa zona solo aporta el giro: posición, tamaño e inclinación
salen del pedestal, sin resplandor.

**Colocación.** `coverRect` reproduce `object-fit: cover` (y `centerPedestal`); `sceneAnchor`
lleva el pedestal a píxeles de pantalla y sitúa la huella del producto centrada en la superficie:
la parte delantera de la base queda `anchor.y = surfaceY + (anchoProducto / 2) × surfaceRatio`;
`scenePose` pone el punto más bajo de la base exactamente ahí, compensando `tilt`. Cada escena se
dibuja en su propia capa (`SceneBackdrop`, las posteriores encima) con el mismo rectángulo, así
que producto y pedestal quedan alineados en cualquier resolución (testeado en las seis de
referencia). La sombra de contacto es CSS sobre la foto y bajo el producto: oclusión bajo la base
y una sombra suave desplazada lejos de la luz, aplanadas con `surfaceRatio`. Con foto no se dibuja
ningún pedestal ni decorado por código.

**Ayurveda** usa dos fondos limpios (pared, luz, mesa y pedestal), medidos de nuevo:

- Zona 2 (propiedades): `scene-wide-2.webp` (1672 × 941), pedestal a la izquierda (centro 0,2554 / 0,780,
  ancho 37,4 %, elipse 0,109, inclinación 0,1). En vertical se recorta centrando el pedestal.
- Zona 3 (cierre): `scene-wide.webp` (1672 × 941), pedestal centrado (0,4994 / 0,791, ancho 38,9 %,
  elipse 0,107).

**Sakura** (pabellón de madera al atardecer, rosa empolvado, marfil y madera) y **Yozakura**
(pabellón nocturno con luna y faroles; ciruela, violeta, burdeos y oro; pedestal de piedra) usan
fotos de 3840 × 2160 medidas sobre el original:

| Escena                 | Centro del pedestal | Ancho  | Elipse | Inclinación | Producto (ancho / alto) |
| ---------------------- | ------------------- | ------ | ------ | ----------- | ----------------------- |
| Sakura · propiedades   | 0,230 / 0,705       | 34,4 % | 0,129  | 0,12        | 0,48 / 0,29             |
| Sakura · cierre        | 0,500 / 0,697       | 42,1 % | 0,133  | 0,12        | 0,34 / 0,26             |
| Yozakura · propiedades | 0,262 / 0,692       | 43,3 % | 0,147  | 0,135       | 0,40 / 0,25             |
| Yozakura · cierre      | 0,4985 / 0,646      | 44,3 % | 0,171  | 0,155       | 0,33 / 0,26             |

- **Luz.** Sakura: exposición 0,84 y clave marfil rosado, para que la tapa blanca y la etiqueta no
  se quemen con el sol de la foto. Yozakura: exposición 1,0, clave cálida de farol y contraluz
  violeta de luna, para que la noche no esconda la etiqueta ni el relieve de la tapa.
- **Tinta de la escena** (`experience/sceneInk.ts`). Sakura escribe en ciruela oscuro sobre la foto
  luminosa: el halo de las letras pasa a marfil y la cabecera fija toma esa misma tinta mientras la
  escena está en pantalla (`--header-ink`). Ayurveda y Yozakura siguen en marfil con el halo
  oscuro de siempre.
- **Velo** (`scrim`, ahora también en escenas con pedestal y opcionalmente por orientación,
  `{ wide, narrow }`): oscuro bajo letras claras, marfil bajo letras oscuras. Sakura: solo en
  vertical en propiedades (0,62) y suave en el cierre; Yozakura: en el cierre (las letras van
  sobre los cerezos del jardín) y en vertical en propiedades. Ayurveda no tiene velo: no cambia.
- **Fotos optimizadas.** `npm run optimize:images` genera también variantes de 1920 px (y un
  recorte vertical) de `scene-wide.webp` y `scene-wide-2.webp` en todas las colecciones,
  incluida Ayurveda, sin ampliar las imágenes pequeñas. La experiencia las usa con
  `scenePhoto()`. Si el original ya no existe, registra también la pareja existente
  `generated/<nombre>/{desktop,mobile}.webp` sin modificar los archivos. Para actualizar
  exclusivamente Ayurveda, ejecuta `npm run optimize:images -- --collection=ayurveda`.
  En el editor revisa el encuadre y el apoyo del producto si el fondo móvil es una
  composición nueva. Cuando hay PNG y WebP de la misma foto, la fuente es siempre el WebP.

### Fondo fotográfico de la zona de ingredientes

La zona de ingredientes puede tener una fotografía de fondo propia en cada colección. No tiene
pedestal: el producto conserva la pose de la zona (grande, recortado por el borde inferior), y la
foto solo sustituye al escenario negro.

- **Archivo:** `public/images/scenes/<colección>/ingredients.webp` se usa automáticamente.
  `ingredients-<nombre>.webp` son alternativas que se eligen en el Scene Editor. Si no existe
  ninguna, la zona mantiene el fondo negro.
- **Variantes:** `npm run optimize:images` (o «Buscar fotografías» en el editor) genera
  `generated/<archivo>/desktop.webp` y `mobile.webp`, y el manifiesto `src/data/sceneImages.json`.
  - Un `mobile.webp` personalizado está protegido (`tools/protected-backgrounds.json`): nunca se
    regenera y se usa entero en móviles (véase `SCENE-EDITOR-IMPROVEMENTS.md`).
  - Un archivo que no está en el manifiesto nunca se pide.
  - Si una variante falla, se usa el original.
  - La foto se pide al abrir la experiencia, nunca en la carga del carrusel.
- **Datos** (`src/data/scenes/<colección>/ingredients.json`):
  - `background`, opcional: fotografía (o `null`, negro), iluminación del producto, colores de
    los textos, velo tras los textos y resplandor bajo el producto. Sin `background`, se usa la
    foto propia con el aspecto por defecto (`experience/zoneBackground.ts`), y los archivos sin
    ese campo quedan exactamente igual.
  - El encuadre (posición X/Y y escala) va en `staging[…].backdrop`, por tamaño de pantalla.
- **Coreografía:** el fondo es una escena más (`ExperienceScene` con `pedestal: false`):
  - Al entrar desde el carrusel sustituye a la foto del carrusel mientras esta se desvanece
    (0,9 s), y los textos aparecen después.
  - De ingredientes a propiedades, las dos fotos se desplazan en vertical como secciones de una
    página, igual que de propiedades al cierre. El movimiento del producto no cambia.
  - Con movimiento reducido, fundido breve en el sitio.
  - Admite decoración con parallax, como las demás escenas.

### Capas decorativas y parallax

La decoración de cada escena es **un JSON por colección y zona**:
`src/data/scenes/<colección>/<zona>.json` (hoy `ayurveda/properties.json` y
`ayurveda/closing.json`). Se cargan en el build con `import.meta.glob` (`sceneComposition.ts`),
se validan en los tests con el esquema de `src/experience/compositionSchema.ts` y los dibuja
`ParallaxScene.vue` con recortes WebP transparentes. No hay geometría 3D por elemento: la única
capa WebGL es la del producto. Lo normal es editarlos con el **Scene Editor** (sección
siguiente), no a mano.

Cada elemento (`DecorItem`) tiene su propio `id`, aunque varios compartan imagen:

- **Posición** `x`/`y` en fracciones de la foto, dentro del mismo rectángulo `cover` (sigue su
  recorte y escala). También tiene **ancla** (centro o base, para los objetos apoyados),
  **escala** (`size`, ancho / ancho de la foto), **rotación** y **espejo**.
- **Profundidad Z** (`depth`, px al llevar el cursor al borde): define la sensación de distancia
  y cuánto se mueve el elemento. Es independiente del orden de dibujado. `parallax.x/y` matiza la
  intensidad por eje (los objetos apoyados usan `y` 0,15 para no separarse de la mesa).
- **Plano y orden** (`layer` y `order`): `back` dibuja detrás del canvas del producto y `front`
  delante (bajo los textos); `order` ordena dentro de cada plano.
- **Aspecto:** `opacity`, `blur` (solo en primer plano: es caro), `light` (sobre el `decorTone`
  de la escena) y una sombra de contacto opcional (`shadow`).
- **Animación ambiental** (`drift`): bucles muy lentos (≥ 10 s) de pocos px y grados, con fase
  propia.
- **`visible` / `locked`:** ocultar o bloquear un elemento (el bloqueo solo afecta al editor).
- **Pantallas:** `breakpoints.desktop` es la composición principal. `tablet` y `mobile` son
  listas propias o `null` (heredan: móvil → tablet → escritorio). Móvil es < 640 px; tablet,
  < 1024 px o vertical.

**Pétalos de Ayurveda (zonas 2 y 3: propiedades y cierre, escritorio):**

| Plano        | Pétalos                    | Tamaño                        | Recorrido por eje |
| ------------ | -------------------------- | ----------------------------- | ----------------- |
| Lejano       | 6                          | pequeño                       | 5–14 px           |
| Intermedio   | 8                          | moderado                      | 16–39 px          |
| Cercano      | 6 (3 delante del producto) | mayor                         | 42–78 px          |
| Primer plano | 3                          | grande, con desenfoque ligero | 84–118 px         |

- Tablet lleva 14 pétalos y móvil 10, sin desenfoque.
- Están colocados fuera de la etiqueta, los textos y los botones (lo comprueba
  `tests/parallax.test.ts`).
- Las seis variantes reutilizan los recortes `petalo-1…6`.
- Cada pétalo mezcla dos canales del cursor, uno rápido (τ 0,42 s) y otro lento (τ 0,95 s), con
  un retardo propio (`--lag`). Así no se mueven en bloque.

**Cursor.** `usePointerParallax` escucha `pointermove` (solo ratón: `hover: hover` y
`pointer: fine`; sin giroscopio), amortigua con una exponencial independiente de la tasa de
fotogramas (`damp`, τ = 0,42 s) en el ticker de GSAP y escribe `--px` / `--py` (−1…1) en los dos
contenedores de escenas: ningún estado de Vue cambia por fotograma y el ticker se detiene cuando
todo está quieto. Al salir el cursor de la ventana, perder el foco o dejar de verse las escenas,
las capas vuelven despacio a su sitio. Cada elemento se mueve solo con `transform` (GPU).

**Con el desplazamiento entre escenas** cada capa viaja con su foto, y además `--slide` le añade
un pequeño recorrido vertical proporcional a su profundidad (`SLIDE_DEPTH`): las capas cercanas se
adelantan un poco, lo que da profundidad al desplazamiento. Es reversible porque deriva del mismo
`progress`. Pedestal, producto y sombra de contacto son la foto (profundidad 0): siempre
alineados.

Con `prefers-reduced-motion` no hay parallax ni deriva. Los listeners y el ticker se liberan al
volver al carrusel (`onScopeDispose`). Las imágenes decorativas tienen `alt=""`,
`aria-hidden` y `pointer-events: none`.

**Sin fotografía** (`image` a `null`) no se pide ningún archivo: el fondo es un decorado en CSS y
el pedestal un cilindro de madera en Three.js (`ScenePedestal`). Requisitos: `ASSETS.md`, sección 7.

### Scene Editor (solo desarrollo)

Editor visual de las composiciones (decoración, producto 3D y encuadre de las fotografías), con
una disposición de editor 3D: barra superior, jerarquía y biblioteca a la izquierda, propiedades a
la derecha y, en el centro, el **viewport**.

**El viewport.** Es el propio sitio, cargado en un `iframe` del tamaño lógico que se edita
(1920 × 1080, 1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024, 390 × 844, 360 × 800 o
320 × 568) y escalado con una transformación CSS para caber en el hueco que dejan los paneles.

- El sitio se maqueta a su tamaño lógico, así que las coordenadas, el tipo de pantalla
  (escritorio, tablet, móvil) y lo que se guarda son exactamente los de esa pantalla. Ajustar,
  acercar o desplazar la vista, o plegar y ocultar los paneles, solo cambia la escala de la vista:
  nunca mueve nada.
- El puntero llega al `iframe` ya convertido a sus coordenadas lógicas; la escena entera, con sus
  bordes, queda siempre visible al ajustar.
- **Ajustar** (F o Ctrl + 0) vuelve a encajar la escena; la rueda acerca y aleja alrededor del
  cursor; el botón central o Espacio + arrastrar desplazan; «100 %» muestra el tamaño real.
- **Tab** oculta o muestra los dos paneles (salvo cuando el foco recorre sus controles). Cada panel
  se pliega con su botón y se redimensiona arrastrando su borde (200–560 px); cada uno tiene su
  propio scroll. La disposición se recuerda.
- **Vista previa** quita paneles y contornos y deja que la página reaccione como para un
  visitante (rueda y teclado incluidos); Esc vuelve.

**Disponibilidad.**

- Solo existe con `npm run dev`. `src/main.ts` monta la página del editor (`?editor=1`) con una
  importación dinámica detrás de `import.meta.env.DEV`, y `App.vue` carga del mismo modo el agente
  que vive dentro del viewport (`?scene-frame=1`). El build de producción no contiene ninguno de
  los dos (comprobado con una búsqueda en `dist/`).
- El middleware de guardado (`tools/sceneEditorServer.ts`) es un plugin `apply: 'serve'`.
- Se abre con `http://localhost:5173/?editor=1` o con Ctrl + Shift + E desde el sitio. ✕ guarda
  los borradores y vuelve al sitio en la colección editada.

**Zonas.** El selector incluye **Inicio · Carrusel** y las zonas de la experiencia. El carrusel
solo admite el producto, el encuadre de la foto y la sombra (sin capas decorativas); las zonas sin
fotografía, solo el producto. Al cambiar de zona, el viewport viaja a ella (cierra o abre la
experiencia y mueve el carrusel si hace falta).

**Fondo (zona de ingredientes).** Segundo elemento de la jerarquía, con su propio panel:

- **Fotografía:** «Automática» (`ingredients.webp`, si existe), «Fondo negro» o cualquier
  `ingredients-*.webp` de la colección. «Buscar fotografías» genera las variantes de los archivos
  nuevos o sustituidos, con el mismo comando que `npm run optimize:images`. Solo escribe
  `generated/` y `src/data/sceneImages.json`. «Restablecer» vuelve a la automática con el aspecto
  por defecto.
- **Encuadre:** posición X/Y (la parte visible) y escala, por tamaño de pantalla, con la herencia
  habitual.
- **Iluminación del producto:** exposición, luz principal, contraluces, acento y sus colores, y
  resplandor bajo el producto.
- **Textos:** colores y velo.
- Con fotografía, la Biblioteca permite añadir elementos con parallax; el producto se mueve, gira
  y escala como en cualquier zona, sobre la pose de la zona.
- Se guarda con «Guardar» en `ingredients.json`. El servidor solo acepta fotos de la carpeta de
  la colección que existan en disco.

**Producto 3D.** Primer elemento de la jerarquía; no se puede eliminar ni duplicar.

- Se selecciona con un clic sobre el envase o en la jerarquía. Arrastrar su cuerpo lo mueve en el
  plano de la pantalla.
- **Gizmo 3D** (`TransformControls`, solo en el editor) en modo Mover, Rotar o Escalar: mueve
  también en profundidad y gira en cada eje. Dibuja en el mismo canvas y sobre la misma instancia
  del modelo: no hay un segundo canvas ni una copia del GLB.
- Teclado: G mueve, S escala, R rota (por defecto en Z, el ladeo; X o Y cambian el eje).
- Propiedades: posición X/Y/Z, rotación X/Y/Z y escala uniforme, con deslizador y campo numérico;
  **Realinear con el pedestal** (vuelve a X/Y/Z = 0 conservando giro y escala) y
  **Restablecer**.
- Los valores son desplazamientos sobre la pose que la coreografía da a esa zona, guardados en
  el JSON de la escena (`staging.<pantalla>.product`). Los GLB no se tocan.
  - X e Y van en fracciones de la fotografía (o de la pantalla, en zonas sin foto); Y negativa
    eleva el producto sobre el pedestal.
  - Z va en unidades del mundo, los giros en grados y la escala es uniforme (20–400 %).
- Las transiciones mezclan las poses de las zonas, así que una pose editada es a la vez origen y
  destino de las transiciones que la tocan, sin saltos. Mientras se edita, la coreografía usa esos
  mismos datos: no hay ningún controlador que la sobrescriba.
- La sombra de contacto sigue la posición, la escala y el ladeo. Si el producto se eleva, la sombra
  se queda en la superficie, se agranda, se difumina y se aclara, y la línea de contacto
  desaparece.

**Fondo y apoyo** (solo carrusel): encuadre X/Y, zoom, punto de apoyo X/Y sobre la foto e
intensidad de la sombra. Vacío significa «el valor medido en `src/data/carouselScenes.ts`».

**Decoración.** Igual que antes:

- clic para seleccionar (gana el elemento más pequeño; los de delante ganan al producto);
- tiradores de escala y giro, y G/S/R con Mayúsculas para un eje o pasos de 15°;
- jerarquía por plano con visibilidad, bloqueo, renombrado y orden;
- biblioteca con los WebP de `public/images/scenes/<colección>/parallax/`;
- propiedades de posición, escala, rotación, ancla, profundidad, parallax, aspecto, sombra y
  animación ambiental.

**Avisos de composición (no bloquean).** `src/experience/compositionAdvice.ts` señala lo que suele
perjudicar la lectura de una escena:

- elementos sobre los textos o, por delante, sobre la etiqueta del producto (zonas medidas por
  escena, solo en escritorio);
- objetos apoyados en la mesa que suben y bajan más de 4 px con el cursor, según su
  desplazamiento real: profundidad × parallax;
- animaciones ambientales amplias o rápidas;
- un número de pétalos en móvil fuera de 8–12.

El editor los muestra en la barra inferior, con un «!» en la jerarquía y en las propiedades del
elemento, pero nunca impiden guardar. Los tests solo bloquean por motivos técnicos:

- el esquema y la compatibilidad de las composiciones guardadas;
- el movimiento del parallax;
- la independencia y el orden de las capas;
- los límites de las transformaciones;
- el desenfoque en móvil;
- el recorrido real de los objetos apoyados en escritorio y tablet, donde existe cursor.

**Atajos** (nunca mientras escribes en un campo):

| Tecla                           | Acción                                          |
| ------------------------------- | ----------------------------------------------- |
| G / S / R                       | Mover / escalar / rotar (clic o Intro confirma) |
| X / Y / Z (rotando el producto) | Eje de giro                                     |
| Esc / clic derecho              | Cancelar; Esc sin gesto deselecciona            |
| Supr                            | Eliminar (nunca el producto)                    |
| Ctrl + D                        | Duplicar                                        |
| Ctrl + Z / Ctrl + Shift + Z     | Deshacer / rehacer                              |
| Ctrl + S                        | Guardar en el proyecto                          |
| F / Ctrl + 0                    | Ajustar al espacio disponible                   |
| Tab                             | Ocultar o mostrar los paneles                   |

**Pantallas.** El tamaño del viewport decide qué composición se edita. Tablet y móvil heredan de
la pantalla mayor (la decoración y el producto por separado) hasta su primer cambio. Entonces
reciben una copia propia; «Volver a heredar» la descarta.

**Guardar.**

1. **Borrador automático** en `localStorage` (`rituals.sceneEditor.v1.draft.<colección>/<zona>`).
   Sobrevive a recargas, y la barra inferior avisa de los cambios sin guardar, también en otras
   zonas.
2. **Guardar** escribe `src/data/scenes/<colección>/<zona>.json` a través del servidor de
   desarrollo, con las mismas garantías que antes:
   - el navegador nunca envía una ruta;
   - se valida con el mismo esquema y cada imagen debe existir en la carpeta de la colección;
   - solo se reescriben escenas que ya existen;
   - mismo origen, cabecera `X-Scene-Editor`, JSON y escritura atómica.
3. **Exportar / Importar** descarga o carga el JSON validado.
4. **Restablecer** vuelve a la versión del proyecto (se puede deshacer).

**Esquema, versión 2.** Añade `staging` (producto y encuadre por pantalla) y la zona `carousel`.

- Los archivos y borradores de la versión 1 se leen y migran sin perder nada: misma decoración,
  `staging` vacío.
- Las composiciones existentes ya se han reescrito en versión 2 con la decoración idéntica.

Producción solo lee los JSON guardados. Después de guardar, revisa el diff de `src/data/scenes/`
y pasa `npm test`.

### Imágenes de los ingredientes

`IngredientPortrait` carga la fotografía real (`image.src`, opcional `srcset`), la decodifica y
la muestra con un fundido. Mientras `image` sea `null`, muestra un disco del tono del ingrediente
con su inicial y la indicación «Fotografía pendiente», **sin hacer ninguna petición**. Si el
archivo falla, vuelve a ese disco. Ayurveda ya tiene sus dos fotografías definitivas; las otras
siete colecciones aún no (`ASSETS.md`, 6.4). Qué
imágenes preparar para otras colecciones: `ASSETS.md`, sección 6.

### Añadir la experiencia de otra colección

Las siete colecciones posteriores a Ayurveda se añadieron exactamente así:

1. Verificar los textos en rituals.com/es-es (colección y producto) y anotarlos en `sources`.
2. Poner los recursos en `public/images/scenes/<id>/`: `scene-wide-2.webp` (pedestal a la
   izquierda, zona 2), `scene-wide.webp` (pedestal centrado, zona 3), `ingredients.webp`
   (opcional, zona 1, sin pedestal) y los recortes WebP con alfa en `parallax/`.
3. `npm run optimize:images` (variantes de 1920 px y manifiesto `src/data/sceneImages.json`). Si
   la foto solo existe en PNG (Karma), el script genera además `generated/<foto>/full.webp` a
   tamaño completo: la página nunca pide el PNG original.
4. Crear `src/data/experiences/<id>.ts` con un `RitualExperience` (puede partir de
   `mehr.ts`, que usa `pedestalScene()` y `sharedPoses()` de `pedestalScene.ts`): color de interfaz, iluminación, textos, ingredientes (imagen o `null`),
   propiedades, cierre, escenas con el pedestal medido sobre la foto (centro, ancho, elipse,
   inclinación), `palette` y `scrim` según la luminosidad de la foto, poses y fuentes.
5. Registrarla en `src/data/experiences/index.ts`.
6. Crear `src/data/scenes/<id>/{ingredients,properties,closing}.json` (pueden empezar con
   `"desktop": []`): el Scene Editor solo reescribe archivos existentes. Después se compone todo
   desde el editor.
7. Opcional: zonas de aviso en `KEEP_CLEAR` (`experience/compositionAdvice.ts`).

No hace falta tocar componentes ni código 3D: el carrusel mostrará «Descubrir ritual» para esa
colección y `tests/experiences.test.ts` comprobará la integridad de los datos (poses en pantalla,
rutas de imagen, fuentes).

## Sustituir modelos y texturas

### Modelos GLB (Blender)

Estado actual de los modelos:

| Colección | Modelo                   | Archivo                                                     | Peso    |
| --------- | ------------------------ | ----------------------------------------------------------- | ------- |
| Sakura    | GLB definitivo (Blender) | `public/models/sakura-final.glb`                            | 470 KB  |
| Yozakura  | GLB definitivo (Blender) | `public/models/yozkura-final.glb` (así se llama el archivo) | 482 KB  |
| Ayurveda  | GLB definitivo (Blender) | `public/models/ayurveda-final.glb`                          | 1,24 MB |
| Mehr      | GLB definitivo (Blender) | `public/models/mehr-final.glb`                              | 882 KB  |
| Karma     | GLB definitivo (Blender) | `public/models/karma-final.glb`                             | 873 KB  |
| Jing      | GLB definitivo (Blender) | `public/models/jing-final.glb`                              | 478 KB  |
| Hammam    | GLB definitivo (Blender) | `public/models/hammam-final.glb`                            | 1,60 MB |
| Amsterdam | GLB definitivo (Blender) | `public/models/amsterdam-final.glb`                         | 2,27 MB |

Los GLB traen incrustadas la etiqueta, las texturas y los materiales PBR (color, roughness,
metalness, normal maps, clearcoat y, en varios, un degradado del cuerpo en el segundo juego de
UV). Se usan tal cual: no se recolorean, no se sustituye la etiqueta y no se genera ninguna
etiqueta procedural encima. Si el GLB no carga, se usa el procedural como respaldo.

**Amsterdam Collection** (`amsterdam-final.glb`): tarro blanco con estampado azul de Delft
(textura `amsterdam-item`, material propio), etiqueta `amsterdam-label` y tapa dorada en dos
nodos hermanos (`lid` y `lid.001`, con los acabados dorados de Karma y Mehr) que se elevan juntos.
Su luz de acento y su resplandor son blanco neutro (`#FFFFFF`), y `model.exposure: 0.78` baja
la ganancia del cuerpo y la etiqueta (no la de la tapa), para que el blanco no se queme y el azul
no vire a lila bajo la luz de estudio. El archivo no se modifica.

#### Rendimiento: Homme (procedural) → Amsterdam (GLB)

Medido el 8 de diciembre de 2026 en el build de producción a 1440 × 900. La geometría se mide
en los buffers. Las llamadas de dibujo y los triángulos por fotograma se cuentan interceptando
`drawElements`/`drawArrays` de WebGL durante ocho transiciones seguidas (unos 900 fotogramas).
La memoria gráfica es una estimación: RGBA8 con mipmaps (×1,33) más los buffers de vértices.

| Métrica                                  | Homme (antes)                                       | Amsterdam (después)                                                       |
| ---------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| Triángulos del modelo                    | 61 184 (cuerpo 40 704, tapa 20 224, etiqueta 256)   | 7 540 (−88 %)                                                             |
| Vértices                                 | 31 218                                              | 4 521                                                                     |
| Materiales                               | 3 (cuerpo, tapa, etiqueta)                          | 5 (cuerpo, etiqueta, estampado de Delft, 2 tapas)                         |
| Texturas                                 | etiqueta en canvas 1536 × 2574; tapa 2 × 1024 × 512 | 2 × 1500 × 1500 (etiqueta, estampado); 6 × 1024 × 512 (dorados); 8 × 1024 |
| Peso del archivo                         | — (generado en el navegador)                        | 2,27 MB (GLB)                                                             |
| Memoria gráfica estimada                 | ≈ 27 MiB (texturas 25,4 + geometría 1,5)            | ≈ 39 MiB (texturas 38,9 + geometría 0,2)                                  |
| Triángulos del carrusel (8 productos)    | 103 240                                             | 49 596 (−52 %)                                                            |
| Triángulos por fotograma en transiciones | media 92 472, máx. 103 244                          | media 44 592, máx. 49 600                                                 |
| Draw calls por fotograma en transiciones | media 23, máx. 26                                   | media 25, máx. 28                                                         |
| Buffers de vértices subidos a la GPU     | 2,6 MB                                              | 1,3 MB                                                                    |

La carga geométrica del carrusel baja a menos de la mitad. La memoria de texturas, en cambio,
sube unos 12 MiB, y Amsterdam añade 2 draw calls, por dos motivos del GLB:

- dos texturas de 1500 × 1500 (etiqueta y estampado);
- dos tapas superpuestas en la misma posición (`lid` con los dorados de Karma y `lid.001` con
  los de Mehr), cada una con su juego de tres texturas de 1024 × 512.

Dejar una sola tapa en Blender ahorraría unos 8 MiB, 1 draw call y peso de archivo.

Al cargarlos, `GltfProduct` hace estos ajustes sin modificar el archivo:

- **Nombres:** acepta `lid`/`label` y sus duplicados de Blender (`lid.001`, `label.003`;
  GLTFLoader quita el punto de los nodos, así que también `lid001`). Si hay varias tapas
  hermanas (`lid` y `lid.001`, como en Amsterdam), todas se elevan juntas. No presupone que
  todos los archivos tengan la misma estructura de materiales.
- **Pivote:** el eje de giro se sitúa en el centro del cuerpo (los archivos traen el tarro
  desplazado en X: ~1,04 en Ayurveda, ~−0,31 en el resto).
- **Orientación:** gira el modelo para que el centro de los vértices de `label` quede de frente
  (compensa los ~6,5° de rotación que traen los nodos).
- **Escala:** escala uniforme a 1 unidad de alto con la base en −0,5, igual que el procedural;
  ningún eje se deforma.
- **Materiales:** se clonan por producto, se aplica anisotropía a todas sus texturas y, como
  secundario, se atenúan color, reflejos y clearcoat. `model.exposure` (opcional, por defecto 1)
  multiplica el color del cuerpo y la etiqueta, nunca el de la tapa. Al liberar el producto se liberan también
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
falla al cargar, se usa el procedural automáticamente.

**¿Sigue haciendo falta el procedural?** Ya ninguna colección lo usa de forma normal: las ocho
tienen GLB y no se genera ninguna geometría procedural al cargar la página. Se conserva solo el
tarro (`cream-jar`), por dos motivos: es el respaldo si un GLB falla (red, archivo corrupto), para
que el carrusel nunca quede con un hueco, y lo usa la herramienta de desarrollo
`tools/export-glb.html`. Sin WebGL no interviene: se muestra la silueta HTML. Si comprimes con meshopt o Draco,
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
- **Amsterdam Collection** (comprobada el 8 de diciembre de 2026) se representa con la
  **Amsterdam Collection Body Cream, 220 ml** (SKU 1118766). El título de la ficha la llama
  «crema corporal densa», pero su descripción dice «crema corporal batida» (_whipped body
  cream_, como su etiqueta). La colección se construye en torno a «Tulipán holandés y yuzu». La
  nota del yuzu es literal de la página de la colección; la del tulipán resume la misma frase
  («combina tulipán holandés y yuzu en una perfumada fusión de culturas»), porque la ficha no
  describe el tulipán por separado. La colección está en `/collection/amsterdam`
  (`/collection/amsterdam-collection` da 404). Sustituye a Homme, que se retiró del proyecto.
- Los enlaces «Ver colección» apuntan a `https://www.rituals.com/es-es/collection/<id>`.
- El nombre visible del carrusel es `shortName`. En Amsterdam es el nombre completo, «Amsterdam
  Collection». Se compone en una sola línea (`white-space: nowrap`): mide 294 px a 320 px de
  ancho y 561 px a 1920 px, y puede sobresalir, centrado, de la columna de 560 px.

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
