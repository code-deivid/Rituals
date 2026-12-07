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

| Fase | Contenido                                                                                                                                                          | Estado                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| 1    | Arquitectura, geometría de envases, materiales, iluminación                                                                                                        | Hecha                                            |
| 2    | Carrusel de 8 colecciones, navegación, rotaciones, transiciones                                                                                                    | Hecha                                            |
| 2.5  | Fidelidad visual: envases parametrizables, bote Homme, texturas externas, configuración central                                                                    | Hecha                                            |
| 2.6  | Modelos GLB definitivos de Ayurveda y Mehr, resplandor solo en el producto activo, preparación para Vercel                                                         | Hecha                                            |
| 2.7  | GLB definitivos para siete colecciones (todas salvo Homme), ajuste de la luz de acento                                                                             | Hecha                                            |
| 3    | Experiencias de ritual guiadas por datos; Ayurveda como prueba de concepto                                                                                         | Hecha (solo Ayurveda)                            |
| 3.1  | Experiencia replanteada en cuatro zonas a pantalla completa (scroll por secciones, referencia HIVEN)                                                               | Sustituida por 3.2                               |
| 3.2  | Recorrido continuo ligado al scroll nativo (GSAP ScrollTrigger con `scrub`), sin scroll snap                                                                       | Sustituida por 3.3                               |
| 3.3  | Zonas a pantalla completa (un gesto = una transición completa), sin indicadores, regreso directo al carrusel, escenas fotográficas con pedestal en las zonas 3 y 4 | Hecha (solo Ayurveda, fotografías provisionales) |
| 4    | Experiencias de las demás colecciones, Homme, recursos definitivos de ingredientes                                                                                 | Pendiente                                        |
| 5    | Validación visual Playwright + revisión Impeccable finales                                                                                                         | Pendiente                                        |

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

Cada colección puede tener una experiencia individual. **Solo Ayurveda la tiene por ahora**; las
demás conservan el enlace «Ver colección» a rituals.com en el carrusel.

### Cuatro zonas, una coreografía continua

La experiencia son **cuatro zonas a pantalla completa**, que son los puntos de reposo de una sola
coreografía continua (`experience/choreography.ts`). Un valor, `progress` (0 → 3), describe todo:
la pose del producto, la visibilidad de cada capa de texto y la presencia de cada escena.

1. **Presentación.** Al pulsar «Descubrir ritual», los secundarios se apartan, los textos del
   carrusel se desvanecen y el bote se acerca y baja al centro, cerrado y de frente (1,6 s).
2. **Ingredientes.** El producto crece, recortado por el borde inferior; los ingredientes aparecen
   encima, en arco (`ingredientArc`).
3. **Propiedades.** Los ingredientes se desvanecen; el producto viaja a la izquierda, se reduce y
   se posa en el pedestal de una escena fotográfica que sale del negro. El resplandor inferior se
   apaga, aparece la sombra de contacto y las propiedades entran escalonadas a la derecha.
4. **Escena final.** Las propiedades se desvanecen; el producto se eleva en un arco suave del
   pedestal izquierdo al central (su sombra se va al despegar). La primera foto se oscurece y la
   segunda surge de esa penumbra mientras el producto está en el aire, de modo que nunca se ven
   los dos pedestales a la vez; al posarse aparece la nueva sombra. Arriba, una cita, «Ver la
   colección» y «Volver a las colecciones». La tapa no se abre en ningún momento.

### Navegación por zonas

- **Un gesto, una zona.** `useZoneNavigation` anima `progress` con un único tween de GSAP hasta la
  zona siguiente (1,5 s, 1,9 s y 2,2 s según el tramo, `TRANSITIONS`). La transición se reproduce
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
- **Escenas.** `sceneAmountAt(progress, zona, hasScene)` da, para cada escena, la opacidad de su
  foto (`set`), su peso en la luz (`weight`) y su sombra de contacto (`contact`). Desde el negro,
  la foto aparece del 15 % al 85 % del tramo. Entre dos escenas, la primera se oscurece hasta un
  10 % (`DIM_WINDOW`, 14–42 %) y la segunda, dibujada encima, aparece del 42 % al 72 %
  (`REVEAL_WINDOW`): en ningún momento se superponen dos fotos visibles. La sombra se va en el
  primer 12 % del despegue y llega en el último 30 % del aterrizaje. La luz del producto es la
  mezcla ponderada de la de cada escena (`RitualDirector.setScenes`).
- **La cámara no se mueve**: la colocación en píxeles depende de un FOV fijo.

Con `prefers-reduced-motion` cada tramo dura 0,35 s, el producto solo cambia de posición y escala
y los textos solo cambian de opacidad. Sin WebGL, la silueta del envase sigue el mismo recorrido.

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

**Ayurveda** usa dos fotografías **provisionales**:

- Zona 3: `public/images/scenes/ayurveda/scene-wide-2.webp` (1389 × 941, aportada por el usuario),
  pedestal a la izquierda (centro x 0,296, y 0,791, ancho 34,4 %, elipse 0,10). En vertical se
  recorta la misma imagen centrando el pedestal; el producto es menor (`productScale` 0,42).
- Zona 4: `public/images/scenes/ayurveda/scene-wide.webp` (2048 × 1376), el pedestal vacío de la
  referencia HIVEN, usado temporalmente con autorización expresa (centro 0,5 / 0,742, ancho 33 %).

**Sin fotografía** (`image` a `null`) no se pide ningún archivo: el fondo es un decorado en CSS y
el pedestal un cilindro de madera en Three.js (`ScenePedestal`). Requisitos: `ASSETS.md`, sección 7.

### Imágenes de los ingredientes

`IngredientPortrait` carga la fotografía real (`image.src`, opcional `srcset`), la decodifica y
la muestra con un fundido. Mientras `image` sea `null`, muestra un disco del tono del ingrediente
con su inicial y la indicación «Fotografía pendiente», **sin hacer ninguna petición**. Si el
archivo falla, vuelve a ese disco. Qué imágenes preparar: `ASSETS.md`, sección 6.

### Añadir la experiencia de otra colección

1. Crear `src/data/experiences/<id>.ts` con un `RitualExperience`: color de interfaz,
   iluminación, proporción del producto, textos de cada composición, ingredientes (con su imagen o
   `null`), propiedades, cierre, escenas opcionales por zona (`scenes`), poses `wide` y `narrow` por composición y
   fuentes oficiales.
2. Registrarla en `src/data/experiences/index.ts`.

No hace falta tocar componentes ni código 3D: el carrusel mostrará «Descubrir ritual» para esa
colección y `tests/experiences.test.ts` comprobará la integridad de los datos (poses en pantalla,
rutas de imagen, fuentes).

## Sustituir modelos y texturas

### Modelos GLB (Blender)

Estado actual de los modelos:

| Colección | Modelo                      | Archivo                                                     | Peso    |
| --------- | --------------------------- | ----------------------------------------------------------- | ------- |
| Sakura    | GLB definitivo (Blender)    | `public/models/sakura-final.glb`                            | 470 KB  |
| Yozakura  | GLB definitivo (Blender)    | `public/models/yozkura-final.glb` (así se llama el archivo) | 482 KB  |
| Ayurveda  | GLB definitivo (Blender)    | `public/models/ayurveda-final.glb`                          | 1,24 MB |
| Mehr      | GLB definitivo (Blender)    | `public/models/mehr-final.glb`                              | 882 KB  |
| Karma     | GLB definitivo (Blender)    | `public/models/karma-final.glb`                             | 873 KB  |
| Jing      | GLB definitivo (Blender)    | `public/models/jing-final.glb`                              | 478 KB  |
| Hammam    | GLB definitivo (Blender)    | `public/models/hammam-final.glb`                            | 1,60 MB |
| Homme     | Procedural (bote de espuma) | —                                                           | —       |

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
