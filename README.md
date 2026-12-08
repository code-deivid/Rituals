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
| 4    | Experiencias de las demás colecciones (Amsterdam incluida), recursos definitivos de ingredientes                                                                                        | Pendiente             |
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
4. **Escena final.** Como si se bajara por la página: las dos escenas son secciones consecutivas
   a pantalla completa. La foto de las propiedades sube y sale por arriba, con sus textos, mientras
   la final entra desde abajo, pegada a ella, las dos siempre opacas. El producto, siempre
   visible, deja el pedestal izquierdo en un arco suave (su sombra se va al despegar), va al centro
   reduciéndose y se posa en el pedestal central cuando este ya está quieto; entonces aparece la
   nueva sombra, y la cita, «Ver la colección» y «Volver a las colecciones» se asientan arriba. La
   tapa no se abre en ningún momento.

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

- Zona 3: `scene-wide-2.webp` (1672 × 941), pedestal a la izquierda (centro 0,2554 / 0,780,
  ancho 37,4 %, elipse 0,109, inclinación 0,1). En vertical se recorta centrando el pedestal.
- Zona 4: `scene-wide.webp` (1672 × 941), pedestal centrado (0,4994 / 0,791, ancho 38,9 %,
  elipse 0,107).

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

**Pétalos de Ayurveda (zonas 3 y 4, escritorio):**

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

Editor visual de las composiciones de decoración, integrado en la propia página: la escena real
(con su recorte, su luz y el canvas del producto) es el viewport.

**Disponibilidad.**

- Solo existe con `npm run dev`. `App.vue` lo carga con una importación dinámica detrás de
  `import.meta.env.DEV`, así que el build de producción no contiene ni sus componentes, ni sus
  estilos, ni sus listeners.
- El middleware de guardado (`tools/sceneEditorServer.ts`) es un plugin `apply: 'serve'`.
- En Vercel o con `npm run preview`, `?editor=1` y Ctrl + Shift + E no hacen nada.

**Abrir y cerrar.**

- Para abrirlo, añade `?editor=1` a la URL (por ejemplo `http://localhost:5173/?editor=1`) o pulsa
  Ctrl + Shift + E. Queda abierto al recargar esa pestaña.
- Ctrl + Shift + E o ✕ lo cierran y quitan `?editor=1`: el sitio vuelve a ser exactamente el
  publicado.
- Al abrirlo, entra en la experiencia de la colección y viaja a la zona elegida.

**Interfaz.**

- **Barra superior:**
  - colección y zona;
  - pantalla: Auto, Escritorio, Tablet o Móvil, para forzar qué composición se edita y se ve;
  - herramientas G/S/R, deshacer y rehacer;
  - **Congelado / En movimiento**: congela el parallax y la animación ambiental mientras colocas;
  - **Vista previa** (sin controles; Esc vuelve);
  - **⧉ Tablet / ⧉ Móvil**: ventanas de 768 × 1024 y 390 × 844 que siguen en directo los
    cambios y la zona;
  - guardar, exportar, importar, restablecer y cerrar.
- **Izquierda:**
  - jerarquía por plano (delante o detrás del producto), con visibilidad, bloqueo, doble clic para
    renombrar, subir y bajar en el orden, y la profundidad de cada elemento;
  - **biblioteca** con los WebP de `public/images/scenes/<colección>/parallax/` (clic para añadir
    una instancia nueva).
- **Derecha:** propiedades, con deslizador y campo numérico:
  - posición, escala, rotación, espejo y ancla;
  - profundidad Z (indica el plano), intensidad del parallax X/Y, plano y orden;
  - opacidad, desenfoque y luz;
  - sombra de contacto y animación ambiental;
  - visible y bloqueado; duplicar y eliminar.

**Edición directa sobre la escena.**

- Clic para seleccionar (gana el elemento más pequeño bajo el cursor) y arrastrar para mover.
- El tirador de la esquina escala y el superior rota. Con Mayúsculas el movimiento va en un solo
  eje y el giro en pasos de 15°.

**Atajos.** Solo con el editor abierto y nunca mientras escribes en un campo de texto:

| Tecla | Acción  |
| ----- | ------- |
| G     | Mover   |
| S     | Escalar |
| R     | Rotar   |

- Estas tres siguen al cursor: clic o Intro confirma; Esc o clic derecho cancela.
- Supr elimina.
- Ctrl + D duplica.
- Ctrl + Z deshace y Ctrl + Shift + Z (o Ctrl + Y) rehace.
- Esc deselecciona; con el editor abierto, no cierra la experiencia.

**Pantallas.** Tablet y móvil heredan de la pantalla mayor hasta su primer cambio. Entonces
reciben una copia propia, editable por separado. «Volver a heredar» la descarta.

**Guardar.**

1. **Borrador automático:** cada cambio se guarda en `localStorage`
   (`rituals.sceneEditor.v1.draft.<colección>/<zona>`). Sobrevive a recargas, y el punto naranja
   de la barra inferior indica que hay cambios sin llevar al proyecto.
2. **Guardar** escribe `src/data/scenes/<colección>/<zona>.json` a través del servidor de
   desarrollo. El navegador nunca envía una ruta: el servidor valida la composición con el mismo
   esquema, comprueba que cada imagen exista en la carpeta de la colección, construye el nombre
   del archivo a partir de la colección y la zona, y solo reescribe escenas que ya existen dentro
   de `src/data/scenes`. Además exige el mismo origen, la cabecera `X-Scene-Editor`, JSON y como
   máximo 1 MB. La escritura es atómica.
3. **Exportar / Importar** descarga o carga el JSON de la escena, validado al importar. Sirve de
   alternativa si el servidor no está disponible.
4. **Restablecer** vuelve a la versión del proyecto (se puede deshacer).

Producción solo lee los JSON guardados: nunca `localStorage` ni el editor. Después de guardar,
revisa el diff de `src/data/scenes/` y pasa `npm test`.

### Imágenes de los ingredientes

`IngredientPortrait` carga la fotografía real (`image.src`, opcional `srcset`), la decodifica y
la muestra con un fundido. Mientras `image` sea `null`, muestra un disco del tono del ingrediente
con su inicial y la indicación «Fotografía pendiente», **sin hacer ninguna petición**. Si el
archivo falla, vuelve a ese disco. Ayurveda ya tiene sus dos fotografías definitivas. Qué
imágenes preparar para otras colecciones: `ASSETS.md`, sección 6.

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
