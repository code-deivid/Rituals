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

Parámetros útiles en la URL: `#hero`, `#ingredients`, `#collections`, `#story` abren una escena;
`?webgl=off` fuerza el fallback sin WebGL; `?motion=reduce` fuerza el movimiento reducido.

## Estado por fases

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Arquitectura, geometría de envases, materiales, iluminación | Hecha |
| 2 | Carrusel de 8 colecciones, navegación, rotaciones, transiciones | Hecha |
| 3 | Hero, ingredientes y continuidad del producto entre escenas | Pendiente (escenas con contenido y estructura provisionales) |
| 4 | Escena editorial, responsive fino, accesibilidad, optimización | Pendiente (aviso legal y botón de vuelta ya presentes) |
| 5 | Validación visual Playwright + revisión Impeccable | Pendiente |

Mientras se desarrolla la fase 3, la experiencia abre en el carrusel (`INITIAL_SCENE` en `src/App.vue`).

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
  composables/               Puente Vue ↔ Three y navegación
  components/                experience/, carousel/, layout/, ui/
  scenes/                    Las cuatro escenas a pantalla completa
  utils/                     Máquina de estados, gestos de rueda, easing, matemáticas
tests/                       Vitest
```

### Capas en pantalla

1. `SceneBackdrop`: color de fondo de la escena (#080808 en el carrusel, marfil en las demás).
2. `<canvas>` WebGL único (`ExperienceStage`), transparente, sin eventos de puntero.
3. Interfaces HTML de cada escena (`SceneLayer`), con todo el texto en HTML semántico.
4. `SiteHeader` con la marca y la navegación entre escenas.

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

Todo deriva de un único valor continuo, `position`, animado con GSAP
(`cubic-bezier(.42,0,.08,1)`, 950 ms por paso). Para cada producto se calcula la distancia en el
anillo y de ella salen, por interpolación, el desplazamiento horizontal, la escala, la
inclinación (los laterales se inclinan hacia fuera), el giro hacia el centro, la presencia
(atenuación) y el glow. El giro en Y durante el deslizamiento es `sin(π · fracción)`: cero en
cada posición y máximo a mitad de camino, así nunca salta y todos los productos terminan de
frente. El color del acento se mezcla entre las dos colecciones del tramo. Una nueva orden
siempre parte de los valores vivos, por lo que interrumpir una transición la redirige sin
saltos.

## Navegación

- `utils/sceneMachine.ts`: máquina de estados pura (hero → ingredients → collections → story).
  Durante una transición guarda **un único** paso pendiente, que se reproduce al terminar si
  tiene menos de 1,6 s. Nunca salta dos escenas.
- `utils/wheelGesture.ts`: convierte la rueda en gestos discretos (silencio de 180 ms, pico por
  encima del máximo reciente que decae, umbral de 24 px). Un golpe de trackpad con toda su
  inercia produce exactamente un paso (testeado).
- Vertical (rueda, ↑ ↓, Re Pág/Av Pág, espacio, deslizar arriba/abajo) cambia de escena.
  Horizontal (rueda lateral, ← →, deslizar izquierda/derecha, flechas en pantalla) cambia de
  colección, con navegación circular.
- **No se bloquea nada:** no hay `preventDefault`. El documento simplemente no se desplaza, así
  que el zoom, Tab, los atajos del navegador y los lectores de pantalla siguen funcionando. La
  escena actual se refleja en el hash con `replaceState`.
- Las escenas inactivas son `inert`. El nombre y la descripción de la colección se anuncian en
  una región `aria-live`, y la lista completa de colecciones permanece en el HTML.

## Sustituir modelos y texturas

### Modelos GLB (Blender)

1. Modela el envase con la etiqueta mirando a **+Z** (frente a cámara) y el eje vertical en Y.
2. Agrupa todas las mallas de la tapa bajo un objeto llamado **`lid`**. El resto se trata como cuerpo.
3. Exporta en GLB (glTF Binary), con +Y arriba y texturas incrustadas, a `public/models/<id>.glb`.
   La escala da igual: el modelo se normaliza a 1 unidad de alto al cargarse.
4. En `src/data/rituals.ts` pon `model.glbUrl: '/models/<id>.glb'`.

`GltfProduct` implementa la misma interfaz `ProductModel` que el modelo procedural. Si el GLB
falla al cargar, se usa el procedural automáticamente. Si comprimes con meshopt o Draco,
registra el decodificador en `GltfProduct.load`.

### Texturas

- Etiqueta: PNG/WebP transparente en `public/textures/labels/<id>.webp`, con la proporción del
  área de la etiqueta (ver `ASSETS.md`). Actualmente se generan en canvas (`labelTexture.ts`).
- Tapa: mapa de color y de relieve en `public/textures/lids/`. Actualmente se generan vetas
  procedurales compartidas (`lidTextures.ts`).
- Los campos `textures.label`, `textures.lid` y `textures.lidBump` de cada colección ya están
  tipados para estas rutas. Su carga con `TextureLoader` se conectará en la fase 4, junto con
  la carga progresiva.

## Datos verificados

Los ingredientes y las descripciones se contrastaron con páginas de rituals.com (y, para Homme,
con distribuidores autorizados). Cada colección incluye sus fuentes en el campo `sources`. Hay
que revisar dos puntos:

- **Homme:** su ficha no muestra ingredientes de la colección en rituals.com. «Madera de cedro y
  vitamina E» procede de distribuidores. Su enlace apunta a la página de cuidado facial
  masculino, porque no se confirmó una URL de colección.
- **Hammam:** se usa «eucalipto y aceite de argán» (descripción de Rituals). No se encontró
  ninguna fuente oficial para el romero.
