# Recursos gráficos necesarios

**Siete colecciones** (Sakura, Yozakura, Ayurveda, Mehr, Karma, Jing y Hammam) usan modelos
GLB definitivos aportados por el autor del proyecto, modelados y texturizados en Blender
(`public/models/<id>-final.glb`), con la etiqueta, las texturas y los materiales incrustados.
Para ellas los campos `textures` siguen en `null`, porque el GLB ya trae su etiqueta.

**Homme** sigue siendo **provisional y generado por código**: geometría torneada, etiqueta
compuesta en canvas con Cormorant Garamond y Geist. Lo mismo vale para el modelo procedural de
respaldo de las demás colecciones. No se ha descargado ni reutilizado ninguna fotografía, modelo,
artwork ni marca de terceros, y nada de lo provisional debe presentarse como oficial.

Mientras un campo de `src/data/rituals.ts` valga `null`, **no se hace ninguna petición HTTP**:
se dibuja directamente el fallback procedural. Para usar un archivo:

1. Cópialo en la carpeta indicada (ya existe una carpeta por colección en `public/textures/`).
2. Pon su ruta en `rituals.ts` (por ejemplo `textures: { label: '/textures/ayurveda/label.webp', … }`).
3. Recarga. No hay que tocar ningún componente. Si el archivo falla, la consola muestra un aviso
   y se mantiene el fallback. En desarrollo, una etiqueta con una proporción incorrecta también
   genera un aviso.

## 1. Producto de referencia por colección

| Colección | Producto que se modela | Página oficial (es-es) |
|---|---|---|
| Sakura | The Ritual of Sakura Body Cream, 220 ml (tarro) | [1118773](https://www.rituals.com/es-es/the-ritual-of-sakura-body-cream-220ml-1118773.html) |
| Yozakura | The Ritual of Yozakura Body Cream, 220 ml (tarro) | [1118771](https://www.rituals.com/es-es/the-ritual-of-yozakura-body-cream-220ml-1118771.html) |
| Ayurveda | The Ritual of Ayurveda Body Cream, 220 ml (tarro) | [1118767](https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html) |
| Mehr | The Ritual of Mehr Body Cream, 220 ml (tarro) | [1121191](https://www.rituals.com/es-es/the-ritual-of-mehr-body-cream-220ml-1121191.html) |
| Karma | The Ritual of Karma Body Cream, 220 ml (tarro) | [1118770](https://www.rituals.com/es-es/the-ritual-of-karma-body-cream-220ml-1118770.html) |
| Jing | The Ritual of Jing Body Cream, 220 ml (tarro) | [1118769](https://www.rituals.com/es-es/the-ritual-of-jing-body-cream-220ml-1118769.html) |
| Hammam | The Ritual of Hammam Body Cream, 220 ml (tarro) | [1118768](https://www.rituals.com/es-es/the-ritual-of-hammam-body-cream-220ml-1118768.html) |
| Homme | Homme Foaming Shower Gel, 200 ml (bote de espuma con tapón de giro) | [1119072](https://www.rituals.com/es-es/rituals-homme-shower-foam-1119072.html) |

## 2. Fotografías de referencia (para medir y modelar; no se muestran)

Para cada uno de los 8 productos. Fondo neutro, luz difusa, objetivo de 85–100 mm o
equivalente (evita la distorsión de gran angular), cámara a la altura del centro del envase
salvo que se indique otra cosa.

| # | Toma | Ángulo | Para qué sirve | Prioridad |
|---|---|---|---|---|
| 1 | Frontal | 0°, etiqueta centrada | Proporciones, color del cuerpo, maquetación de la etiqueta | **Imprescindible** |
| 2 | Perfil | 90° | Grosor de tapa, holgura tapa–cuerpo, curvatura de los cantos | **Imprescindible** |
| 3 | Tres cuartos alto | 45° horizontal, 30° por encima | Brillos de estudio, aspecto del material | **Imprescindible** |
| 4 | Medidas | — | Diámetro del cuerpo, diámetro de la tapa, altura total y altura de tapa, con calibre (mm) | **Imprescindible** |
| 5 | Etiqueta plana | Escáner o foto cenital de la artwork | Base para la textura `label` | **Imprescindible** si no hay artwork vectorial |
| 6 | Detalle de unión | Macro del encuentro tapa–cuerpo | Sombra y holgura reales de la junta | Opcional |
| 7 | Tapa cenital | 90° desde arriba | Veta/cepillado y relieve de la tapa | Opcional |
| 8 | Contraluz | Fuente detrás del producto | Translucidez del cuerpo esmerilado | Opcional |

Para Homme son especialmente importantes las tomas 2 y 4: sus proporciones actuales
(alto ≈ 3,4 × diámetro, tapón ≈ 20 % de la altura) son **una aproximación** pendiente de medir.

## 3. Archivos de textura

Convenciones comunes:

- Formato **WebP** (o PNG). Etiqueta: **con transparencia** (solo la tinta).
- Las texturas de color (`label`, `lid`) se interpretan en **sRGB**; el relieve (`lidBump`)
  es **lineal**, en escala de grises (blanco = alto).
- El centro horizontal de la imagen (u = 0,5) queda **de frente a la cámara**; la costura de la
  tapa queda detrás.

| Archivo | Carpeta | Tamaño | Transparencia | Uso | Prioridad |
|---|---|---|---|---|---|
| `label.webp` | `public/textures/<id>/` | Tarros: **2048 × 747 px**. Homme: **1536 × 2574 px** | Sí | Impresión de la etiqueta. Se envuelve en la banda de la etiqueta (166° del tarro y 150° del bote) | **Imprescindible** para la fidelidad |
| `lid.webp` | `public/textures/<id>/` | **2048 × 1024 px** | No | Color de la tapa (veta de madera, cepillado metálico, tapón mate). No se tiñe: el color va en la imagen | Recomendado |
| `lid-bump.webp` | `public/textures/<id>/` | **2048 × 1024 px** | No | Relieve de la tapa | Opcional |
| `<id>.webp` | `public/images/products/` | Tarros: **1600 × 1600 px**. Homme: **640 × 2000 px** | Sí (recorte limpio) | Packshot de `fallbackImage`, mostrado **solo sin WebGL**. Debe ser una foto oficial o propia, con derechos | Recomendado |
| `<id>-final.glb` | `public/models/` | < 1,5 MB (actuales: 470 KB – 1,6 MB) | — | Sustituye al modelo procedural (ver README). Nombre en minúsculas | Hecho: todas salvo Homme |

**Cambio de dimensiones respecto a la fase 2:**

- La etiqueta de los tarros pasa de 2048 × 721 a **2048 × 747 px**, porque la banda ahora va de
  0,16 a 1,22 radios y abarca 166°.
- La etiqueta de Homme pasa de 2048 × 1477 (frasco) a **1536 × 2574 px** (bote de espuma).
- Las rutas pasan de `textures/labels/` y `textures/lids/` a una carpeta por colección.

Si se cambian las dimensiones de un envase (`model.dimensions` en `rituals.ts`), el tamaño
correcto de la etiqueta lo da `labelTextureSize(profiles, anchura)` en
`src/three/geometry/profiles.ts`.

### Mapeo vertical de las tapas

La textura de tapa recorre el perfil de abajo arriba: v = 0 en el centro de la cara inferior,
y v = 1 en el centro de la cara superior.

| Envase | Cara inferior | Lateral visible | Canto + cara superior |
|---|---|---|---|
| Tarro | v 0–0,39 | **v 0,39–0,60** | v 0,60–1 |
| Bote Homme | v 0–0,31 | **v 0,31–0,68** | v 0,68–1 |

La veta del lateral debe ir en vertical. La de la cara superior se verá de forma radial.

## 4. Lista por colección

En todas las colecciones: rutas bajo `public/textures/<id>/` y `public/images/products/<id>.webp`,
y las fotos 1–5 son imprescindibles.

| Colección | Tapa | Puntos a comprobar en las fotos |
|---|---|---|
| Sakura | Madera clara lacada | Rosa empolvado del cuerpo; artwork floral y glifo 桜 |
| Yozakura | Madera oscura | Púrpura del cuerpo; glifo 夜桜; ¿impresión blanca o plateada? |
| Ayurveda | Madera lacada roja | Rojo de la tapa frente al del cuerpo; dorado de la impresión (se trata como metálico) |
| Mehr | **Metálica dorada cepillada** | Confirmar el acabado real (metal o lacado) y la dirección del cepillado |
| Karma | Madera clara | Turquesa del cuerpo; motivo de flor de loto |
| Jing | Madera clara | Verde salvia; contraste de la impresión blanca |
| Hammam | Madera media | Azul del cuerpo; motivo |
| Homme | **Tapón mate negro** | Proporciones (fotos 2 y 4); acabado del cuerpo (aluminio lacado o satinado); textos de la etiqueta |

Los colores de Karma, Jing y Homme son **aproximados**, porque no aparecen en la imagen de
referencia. Los de las demás colecciones se midieron sobre esa imagen.

## 5. Notas sobre los GLB actuales

Todos comparten la misma malla (cuerpo 2.295 vértices y tapa 1.100; 6.008 triángulos por
producto) y solo usan la extensión `KHR_materials_clearcoat`. Difieren en materiales y texturas:

| Colección | Archivo | Peso | Cuerpo | Tapa | VRAM aprox. |
|---|---|---|---|---|---|
| Sakura | `sakura-final.glb` | 470 KB | Color plano | Madera clara (veta 1024 × 512) | 14 MB |
| Yozakura | `yozkura-final.glb` | 482 KB | Color plano | Madera oscura (veta 1024 × 512) | 14 MB |
| Ayurveda | `ayurveda-final.glb` | 1,24 MB | Degradado (UV 2) + roughness satinado | Madera lacada: color, roughness y normal 1024 × 512 | 20 MB |
| Mehr | `mehr-final.glb` | 882 KB | Degradado (UV 2) + roughness satinado | Oro cepillado: color, roughness y normal, metalness 0,84 | 20 MB |
| Karma | `karma-final.glb` | 873 KB | Degradado (UV 2) + roughness satinado | Oro cepillado: color, roughness y normal, metalness 0,84 | 20 MB |
| Jing | `jing-final.glb` | 478 KB | Color plano | Madera clara (veta 1024 × 512) | 14 MB |
| Hammam | `hammam-final.glb` | 1,60 MB | Degradado (UV 2) + roughness satinado | Madera oscura: color, roughness y normal | 20 MB |

Cada etiqueta es un PNG de 1500 × 1500. La VRAM incluye mipmaps; el total de los siete es de
~120 MB.

Puntos que solo se pueden corregir en Blender (la integración respeta el archivo):

- **Nombres:** Mehr usa `body.001`, `lid.001` y `label.001`; Sakura, Yozakura y Jing, `label.003`.
  Funciona igual, pero conviene unificarlos.
- **Yozakura:** el archivo se llama `yozkura-final.glb` (sin la «a»). Si se renombra, hay que
  actualizar `rituals.ts`.
- **Texturas repetidas:** cada GLB incrusta sus propias texturas, así que las comunes (oro
  cepillado de Mehr y Karma, la veta `Image_0` de Sakura, Yozakura y Jing) se descargan y suben
  a la GPU una vez por producto.
- **Sakura, Yozakura y Jing:** conservan el material de cuerpo y de tapa anterior (clearcoat
  0,45, rugosidad 0,28); el clearcoat de sus tapas refleja el estudio como manchas claras.
- **Contraste de algunas etiquetas:** el texto blanco sobre el rosa claro de Sakura y el naranja
  de Mehr tiene poco contraste en la propia textura.
- **Mezcla de nombres:** varios archivos llevan una textura llamada «Karma frosted satin
  roughness» aunque no sean Karma. Es solo un nombre.

## 6. Experiencia de Ayurveda

La experiencia ya no abre el tarro, así que **no hace falta modelar su interior** (el GLB actual
es un sólido cerrado y así se queda).

### 6.1 Fotografías de los ingredientes (necesarias)

Se muestran recortadas en círculo, encima del producto, en la composición de ingredientes. Mientras no existan, la
interfaz muestra un disco con la inicial y «Fotografía pendiente», sin pedir ningún archivo.

| Ingrediente | Ruta | Contenido sugerido |
|---|---|---|
| Rosa de la India | `public/images/ingredients/ayurveda/rosa-de-la-india.webp` | Flor o pétalos, encuadre cerrado |
| Aceite de almendra dulce | `public/images/ingredients/ayurveda/aceite-de-almendra-dulce.webp` | Almendras con una gota o lámina de aceite |

Requisitos de cada imagen:

- **Cuadrada, 800 × 800 px** (se muestra a 108–150 px; 800 px cubre pantallas 3x y la escala de
  entrada). Opcionalmente una versión `@2x` de 1200 × 1200 px para `srcset`.
- **WebP**, calidad 80–85, **menos de 120 KB**. AVIF opcional.
- Motivo **centrado y ocupando ~80 % del círculo inscrito**: las esquinas se recortan.
- **Fondo oscuro neutro** (cercano a #080808) o un fondo del propio ingrediente oscuro y sin
  textos. Iluminación suave lateral, coherente con el producto.
- Fotografía de producción propia o con licencia. No usar imágenes oficiales de Rituals sin
  autorización ni imágenes generadas que se hagan pasar por fotografía real.

Para activarlas, en `src/data/experiences/ayurveda.ts`:

```ts
image: {
  src: '/images/ingredients/ayurveda/rosa-de-la-india.webp',
  srcset: '/images/ingredients/ayurveda/rosa-de-la-india@2x.webp 2x', // opcional
  alt: 'Pétalos de rosa de la India',
},
```

### 6.2 Recursos opcionales

- **Silueta sin WebGL:** una fotografía del bote (`fallbackImage` en `rituals.ts`, PNG o WebP con
  transparencia, ~1200 px de alto) sustituiría a la silueta plana actual.

### 6.3 Textos y fuentes

Todos los textos se comprobaron el 7 de diciembre de 2026 en la ficha del producto y en la
página de la colección (enlaces en `sources`; citas exactas en el comentario de
`ayurveda.ts`).

- Propiedades verificadas: 48 horas de hidratación, textura batida, complejo Moisture-Lock (aceite
  de cártamo fermentado, karité y aceite de baobab) y frasco de vidrio recargable, no compatible
  con el sistema de recarga anterior.
- **Densa o batida:** la ficha dice «crema corporal densa, 220 ml» en el título y «crema corporal
  batida» / «Elegante textura batida» en la descripción. La experiencia usa «batida», como la
  descripción oficial y la etiqueta del GLB.

## 7. Escena final con pedestal

La cuarta zona de cada experiencia es una fotografía a pantalla completa con un **pedestal vacío**;
el producto 3D real (el mismo GLB) se coloca encima desde el código.

**Estado actual de Ayurveda:** usa provisionalmente `scene-wide.webp` (2048 × 1376, 88 KB), un
pedestal de madera vacío de la referencia HIVEN, con autorización expresa y solo para validar la
integración. **Debe sustituirse** por una ambientación propia (abajo). Medidas actuales en la foto:
centro del pedestal en x 0,500; superficie entre y 0,719 y 0,765; ancho 33 %; elipse 0,092;
contacto en y 0,754. En móvil se usa la misma imagen.

### 7.1 Archivos de Ayurveda

| Variante | Ruta | Resolución | Uso |
|---|---|---|---|
| Horizontal | `public/images/scenes/ayurveda/scene-wide.webp` | **2400 × 1350 px** (16:9) | Escritorio y tableta horizontal |
| Vertical | `public/images/scenes/ayurveda/scene-narrow.webp` | **1080 × 1920 px** (9:16) | Móvil y tableta vertical (**obligatoria**) |

- **WebP**, calidad 78–82. Máximo **450 KB** la horizontal y **300 KB** la vertical. AVIF
  opcional. Opcionalmente, versiones de 3200 px / 1440 px para `srcset`.
- La variante vertical es necesaria: recortar la horizontal en un móvil dejaría el pedestal
  demasiado pequeño o fuera de cuadro.

### 7.2 Composición

- **Pedestal de madera, completamente vacío**, centrado en horizontal, en la parte inferior.
- **Posición ideal** (en fracciones de la imagen, es lo que hay que medir en la foto final):

  | | Horizontal | Vertical |
  |---|---|---|
  | Centro de la superficie superior del pedestal (`contactX`, `contactY`) | 0,50 / 0,79 | 0,50 / 0,82 |
  | Ancho del pedestal (`pedestalWidth`) | 30 % del ancho | 62 % del ancho |
  | Punto de enfoque del recorte (`focusX`, `focusY`) | 0,50 / 0,60 | 0,50 / 0,70 |

- **Espacio negativo arriba** (el tercio superior, sin objetos ni brillos fuertes): ahí van la
  cita y los botones, en claro (`#f6eee2`).
- Ambiente **oscuro y cálido, granate y marrón**, luz cinematográfica lateral o cenital suave,
  que justifique la luz cálida del producto (`scene.lighting`). Elementos discretos de rosas de la
  India y almendras, fuera del pedestal y sin competir con el producto.
- La superficie del pedestal, **vista ligeramente desde arriba** (la cámara 3D está a la altura
  del producto: un ángulo de 5–10° encaja con la perspectiva de la sombra de contacto).
- **Sin el producto en la foto** ni ningún otro envase, sin textos ni logotipos. Fotografía de
  producción propia o con licencia; no usar recursos de HIVEN ni imágenes oficiales sin
  autorización, ni imágenes generadas presentadas como fotografía real.

### 7.3 Activarla

En `src/data/experiences/ayurveda.ts`, dentro de `scene`:

```ts
image: {
  wide: { src: '/images/scenes/ayurveda/scene-wide.webp', width: 2400, height: 1350 },
  narrow: { src: '/images/scenes/ayurveda/scene-narrow.webp', width: 1080, height: 1920 },
},
```

y ajustar `framing.wide` / `framing.narrow` con las medidas reales de la foto (`width`, `height`,
`contactX`, `contactY`, `pedestalWidth`, `surfaceRatio`). `contactY` es la parte delantera de la
huella del producto: el centro de la superficie más la mitad del ancho del producto ×
`surfaceRatio`. Con la foto activa, el pedestal 3D provisional deja de
dibujarse y solo queda la sombra de contacto (`scene.shadow`). `productScale` fija el tamaño final
del producto respecto al ancho del pedestal.

