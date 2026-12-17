# Recursos gráficos necesarios

**Las ocho colecciones** (Sakura, Yozakura, Ayurveda, Mehr, Karma, Jing, Hammam y Amsterdam
Collection) usan modelos GLB definitivos aportados por el autor del proyecto, modelados y
texturizados en Blender (`public/models/<id>-final.glb`), con la etiqueta, las texturas y los
materiales incrustados. Los campos `textures` siguen en `null`, porque el GLB ya trae su
etiqueta. Amsterdam Collection sustituyó a Homme el 8 de diciembre de 2026; el bote de espuma
procedural de Homme se retiró del código.

Solo queda generado por código el **tarro procedural de respaldo**, que se usa si un GLB no
carga: geometría torneada y etiqueta compuesta en canvas con Cormorant Garamond y Geist. No se ha descargado ni reutilizado ninguna fotografía, modelo,
artwork ni marca de terceros, y nada de lo provisional debe presentarse como oficial.

Mientras un campo de `src/data/rituals.ts` valga `null`, **no se hace ninguna petición HTTP**:
se dibuja directamente el fallback procedural. Para usar un archivo:

1. Cópialo en la carpeta indicada (ya existe una carpeta por colección en `public/textures/`).
2. Pon su ruta en `rituals.ts` (por ejemplo `textures: { label: '/textures/ayurveda/label.webp', … }`).
3. Recarga. No hay que tocar ningún componente. Si el archivo falla, la consola muestra un aviso
   y se mantiene el fallback. En desarrollo, una etiqueta con una proporción incorrecta también
   genera un aviso.

## 1. Producto de referencia por colección

| Colección | Producto que se modela                            | Página oficial (es-es)                                                                        |
| --------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Sakura    | The Ritual of Sakura Body Cream, 220 ml (tarro)   | [1118773](https://www.rituals.com/es-es/the-ritual-of-sakura-body-cream-220ml-1118773.html)   |
| Yozakura  | The Ritual of Yozakura Body Cream, 220 ml (tarro) | [1118771](https://www.rituals.com/es-es/the-ritual-of-yozakura-body-cream-220ml-1118771.html) |
| Ayurveda  | The Ritual of Ayurveda Body Cream, 220 ml (tarro) | [1118767](https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html) |
| Mehr      | The Ritual of Mehr Body Cream, 220 ml (tarro)     | [1121191](https://www.rituals.com/es-es/the-ritual-of-mehr-body-cream-220ml-1121191.html)     |
| Karma     | The Ritual of Karma Body Cream, 220 ml (tarro)    | [1118770](https://www.rituals.com/es-es/the-ritual-of-karma-body-cream-220ml-1118770.html)    |
| Jing      | The Ritual of Jing Body Cream, 220 ml (tarro)     | [1118769](https://www.rituals.com/es-es/the-ritual-of-jing-body-cream-220ml-1118769.html)     |
| Hammam    | The Ritual of Hammam Body Cream, 220 ml (tarro)   | [1118768](https://www.rituals.com/es-es/the-ritual-of-hammam-body-cream-220ml-1118768.html)   |
| Amsterdam | Amsterdam Collection Body Cream, 220 ml (tarro)   | [1118766](https://www.rituals.com/es-es/amsterdam-collection-body-cream-220ml-1118766.html)   |

## 2. Fotografías de referencia (para medir y modelar; no se muestran)

Para cada uno de los 8 productos. Fondo neutro, luz difusa, objetivo de 85–100 mm o
equivalente (evita la distorsión de gran angular), cámara a la altura del centro del envase
salvo que se indique otra cosa.

| #   | Toma              | Ángulo                               | Para qué sirve                                                                            | Prioridad                                      |
| --- | ----------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | Frontal           | 0°, etiqueta centrada                | Proporciones, color del cuerpo, maquetación de la etiqueta                                | **Imprescindible**                             |
| 2   | Perfil            | 90°                                  | Grosor de tapa, holgura tapa–cuerpo, curvatura de los cantos                              | **Imprescindible**                             |
| 3   | Tres cuartos alto | 45° horizontal, 30° por encima       | Brillos de estudio, aspecto del material                                                  | **Imprescindible**                             |
| 4   | Medidas           | —                                    | Diámetro del cuerpo, diámetro de la tapa, altura total y altura de tapa, con calibre (mm) | **Imprescindible**                             |
| 5   | Etiqueta plana    | Escáner o foto cenital de la artwork | Base para la textura `label`                                                              | **Imprescindible** si no hay artwork vectorial |
| 6   | Detalle de unión  | Macro del encuentro tapa–cuerpo      | Sombra y holgura reales de la junta                                                       | Opcional                                       |
| 7   | Tapa cenital      | 90° desde arriba                     | Veta/cepillado y relieve de la tapa                                                       | Opcional                                       |
| 8   | Contraluz         | Fuente detrás del producto           | Translucidez del cuerpo esmerilado                                                        | Opcional                                       |

## 3. Archivos de textura

Convenciones comunes:

- Formato **WebP** (o PNG). Etiqueta: **con transparencia** (solo la tinta).
- Las texturas de color (`label`, `lid`) se interpretan en **sRGB**; el relieve (`lidBump`)
  es **lineal**, en escala de grises (blanco = alto).
- El centro horizontal de la imagen (u = 0,5) queda **de frente a la cámara**; la costura de la
  tapa queda detrás.

| Archivo          | Carpeta                   | Tamaño                                | Transparencia       | Uso                                                                                                        | Prioridad                            |
| ---------------- | ------------------------- | ------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `label.webp`     | `public/textures/<id>/`   | **2048 × 747 px**                     | Sí                  | Impresión de la etiqueta. Se envuelve en la banda de la etiqueta (166° del tarro)                          | **Imprescindible** para la fidelidad |
| `lid.webp`       | `public/textures/<id>/`   | **2048 × 1024 px**                    | No                  | Color de la tapa (veta de madera o cepillado metálico). No se tiñe: el color va en la imagen               | Recomendado                          |
| `lid-bump.webp`  | `public/textures/<id>/`   | **2048 × 1024 px**                    | No                  | Relieve de la tapa                                                                                         | Opcional                             |
| `<id>.webp`      | `public/images/products/` | **1600 × 1600 px**                    | Sí (recorte limpio) | Packshot de `fallbackImage`, mostrado **solo sin WebGL**. Debe ser una foto oficial o propia, con derechos | Recomendado                          |
| `<id>-final.glb` | `public/models/`          | < 1,5 MB (actuales: 470 KB – 2,27 MB) | —                   | Sustituye al modelo procedural (ver README). Nombre en minúsculas                                          | Hecho: las ocho                      |

**Cambio de dimensiones respecto a la fase 2:**

- La etiqueta de los tarros pasa de 2048 × 721 a **2048 × 747 px**, porque la banda ahora va de
  0,16 a 1,22 radios y abarca 166°.
- Las rutas pasan de `textures/labels/` y `textures/lids/` a una carpeta por colección.

Si se cambian las dimensiones de un envase (`model.dimensions` en `rituals.ts`), el tamaño
correcto de la etiqueta lo da `labelTextureSize(profiles, anchura)` en
`src/three/geometry/profiles.ts`.

### Mapeo vertical de las tapas

La textura de tapa recorre el perfil de abajo arriba: v = 0 en el centro de la cara inferior,
y v = 1 en el centro de la cara superior.

| Envase | Cara inferior | Lateral visible | Canto + cara superior |
| ------ | ------------- | --------------- | --------------------- |
| Tarro  | v 0–0,39      | **v 0,39–0,60** | v 0,60–1              |

La veta del lateral debe ir en vertical. La de la cara superior se verá de forma radial.

## 4. Lista por colección

En todas las colecciones: rutas bajo `public/textures/<id>/` y `public/images/products/<id>.webp`,
y las fotos 1–5 son imprescindibles.

| Colección | Tapa                          | Puntos a comprobar en las fotos                                                       |
| --------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| Sakura    | Madera clara lacada           | Rosa empolvado del cuerpo; artwork floral y glifo 桜                                  |
| Yozakura  | Madera oscura                 | Púrpura del cuerpo; glifo 夜桜; ¿impresión blanca o plateada?                         |
| Ayurveda  | Madera lacada roja            | Rojo de la tapa frente al del cuerpo; dorado de la impresión (se trata como metálico) |
| Mehr      | **Metálica dorada cepillada** | Confirmar el acabado real (metal o lacado) y la dirección del cepillado               |
| Karma     | Madera clara                  | Turquesa del cuerpo; motivo de flor de loto                                           |
| Jing      | Madera clara                  | Verde salvia; contraste de la impresión blanca                                        |
| Hammam    | Madera media                  | Azul del cuerpo; motivo                                                               |
| Amsterdam | **Metálica dorada cepillada** | Blanco del cuerpo; azul del estampado de Delft y de la impresión                      |

Los colores de Karma y Jing son **aproximados**, porque no aparecen en la imagen de referencia.
Los de las demás colecciones se midieron sobre esa imagen. En Amsterdam los colores de
`rituals.ts` solo alimentan la luz (blanco neutro) y el tarro procedural de respaldo: el GLB trae
los suyos.

## 5. Notas sobre los GLB actuales

Todos comparten la misma malla (cuerpo 2.295 vértices y tapa 1.100; 6.008 triángulos por
producto) y solo usan la extensión `KHR_materials_clearcoat`. Difieren en materiales y texturas:

| Colección | Archivo               | Peso    | Cuerpo                                    | Tapa                                                     | VRAM aprox. |
| --------- | --------------------- | ------- | ----------------------------------------- | -------------------------------------------------------- | ----------- |
| Sakura    | `sakura-final.glb`    | 470 KB  | Color plano                               | Madera clara (veta 1024 × 512)                           | 14 MB       |
| Yozakura  | `yozkura-final.glb`   | 482 KB  | Color plano                               | Madera oscura (veta 1024 × 512)                          | 14 MB       |
| Ayurveda  | `ayurveda-final.glb`  | 1,24 MB | Degradado (UV 2) + roughness satinado     | Madera lacada: color, roughness y normal 1024 × 512      | 20 MB       |
| Mehr      | `mehr-final.glb`      | 882 KB  | Degradado (UV 2) + roughness satinado     | Oro cepillado: color, roughness y normal, metalness 0,84 | 20 MB       |
| Karma     | `karma-final.glb`     | 873 KB  | Degradado (UV 2) + roughness satinado     | Oro cepillado: color, roughness y normal, metalness 0,84 | 20 MB       |
| Jing      | `jing-final.glb`      | 478 KB  | Color plano                               | Madera clara (veta 1024 × 512)                           | 14 MB       |
| Hammam    | `hammam-final.glb`    | 1,60 MB | Degradado (UV 2) + roughness satinado     | Madera oscura: color, roughness y normal                 | 20 MB       |
| Amsterdam | `amsterdam-final.glb` | 2,27 MB | Blanco + estampado de Delft (1500 × 1500) | Dos tapas superpuestas: oro de Karma y oro de Mehr       | 39 MB       |

Cada etiqueta es un PNG de 1500 × 1500. La VRAM incluye mipmaps; el total de los ocho es de
~160 MB.

**Amsterdam** (7 540 triángulos, 4 521 vértices, 5 materiales) es distinto del resto:

- Tiene una malla propia, con una tercera primitiva en el cuerpo para el estampado de Delft
  (material `Material`, textura `amsterdam-item`).
- La tapa son dos nodos hermanos en la misma posición: `lid` (dorados de Karma) y `lid.001`
  (dorados de Mehr). Se elevan juntos. Dejar una sola en Blender ahorraría ~8 MiB de VRAM,
  1 draw call y peso de archivo. Es también el único GLB por encima de 1,5 MB.
- Ver la comparación con Homme en el README.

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

### 6.1 Fotografías de los ingredientes (disponibles)

**Ya están disponibles e integradas** (7 de diciembre de 2026): son las fotografías definitivas
aportadas por el usuario, referenciadas en `src/data/experiences/ayurveda.ts` y mostradas con
`IngredientPortrait`, recortadas en círculo (`object-fit: cover`, centradas) encima del producto.
El disco con la inicial y «Fotografía pendiente» ya no se muestran; el disco solo vuelve si un
archivo fallara al cargar.

| Ingrediente              | Ruta                                                               | Archivo actual                                | Texto alternativo                    |
| ------------------------ | ------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------ |
| Rosa de la India         | `public/images/ingredients/ayurveda/rosa-de-la-india.webp`         | 1254 × 1254 px, 81 KB                         | «Capullos secos de rosa de la India» |
| Aceite de almendra dulce | `public/images/ingredients/ayurveda/aceite-de-almendra-dulce.webp` | 2187 × 1917 px, 81 KB (se recorta a cuadrado) | «Almendras dulces»                   |

Requisitos para sustituirlas o para las demás colecciones:

- **Cuadrada, 800 × 800 px** (se muestra a 108–150 px; 800 px cubre pantallas 3x y la escala de
  entrada). Opcionalmente una versión `@2x` de 1200 × 1200 px para `srcset`.
- **WebP**, calidad 80–85, **menos de 120 KB**. AVIF opcional.
- Motivo **centrado y ocupando ~80 % del círculo inscrito**: las esquinas se recortan.
- **Fondo oscuro neutro** (cercano a #080808) o un fondo del propio ingrediente oscuro y sin
  textos. Iluminación suave lateral, coherente con el producto.
- Fotografía de producción propia o con licencia. No usar imágenes oficiales de Rituals sin
  autorización ni imágenes generadas que se hagan pasar por fotografía real.

Para activar una imagen, en `src/data/experiences/<id>.ts`:

```ts
image: {
  src: '/images/ingredients/ayurveda/rosa-de-la-india.webp',
  srcset: '/images/ingredients/ayurveda/rosa-de-la-india@2x.webp 2x', // opcional
  alt: 'Pétalos de rosa de la India',
},
```

### 6.1b Fondo de la zona de ingredientes

`public/images/scenes/ayurveda/ingredients.webp` (1586 × 992, aportada por el usuario): pared
cálida con luz diagonal, sin pedestal. Sus variantes (`generated/ingredients/desktop.webp`, 16 KB,
y `mobile.webp`, 5 KB) las genera `npm run optimize:images`.

Para otra colección: `public/images/scenes/<id>/ingredients.webp`. Recomendado:

- horizontal, de 1920 px o más;
- sin pedestal ni producto;
- con la zona central inferior tranquila (el producto se ve grande y recortado abajo);
- la parte superior lo bastante uniforme para los textos (el editor añade un velo regulable).

Las alternativas, `ingredients-<nombre>.webp`, se eligen en el Scene Editor. Ver README,
«Fondo fotográfico de la zona de ingredientes».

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

### 6.4 Las otras siete colecciones: fotografías de ingredientes pendientes

Textos verificados en rituals.com/es-es (Sakura y Yozakura el 9 de diciembre de 2026; Amsterdam,
Mehr, Hammam, Jing y Karma el 15 de diciembre de 2026; `sources` de cada archivo de
`src/data/experiences/`). Fotografías **pendientes** (hasta entonces, disco del tono con la
inicial y «Fotografía pendiente», sin ninguna petición). Nombres sugeridos:

| Colección | Ingrediente      | Archivo a preparar                                          |
| --------- | ---------------- | ----------------------------------------------------------- |
| Sakura    | Flor de cerezo   | `public/images/ingredients/sakura/flor-de-cerezo.webp`      |
| Sakura    | Leche de arroz   | `public/images/ingredients/sakura/leche-de-arroz.webp`      |
| Yozakura  | Cereza Yoshino   | `public/images/ingredients/yozakura/cereza-yoshino.webp`    |
| Yozakura  | Arroz negro      | `public/images/ingredients/yozakura/arroz-negro.webp`       |
| Amsterdam | Tulipán holandés | `public/images/ingredients/amsterdam/tulipan-holandes.webp` |
| Amsterdam | Yuzu             | `public/images/ingredients/amsterdam/yuzu.webp`             |
| Mehr      | Naranja dulce    | `public/images/ingredients/mehr/naranja-dulce.webp`         |
| Mehr      | Madera de cedro  | `public/images/ingredients/mehr/madera-de-cedro.webp`       |
| Hammam    | Eucalipto        | `public/images/ingredients/hammam/eucalipto.webp`           |
| Hammam    | Aceite de argán  | `public/images/ingredients/hammam/aceite-de-argan.webp`     |
| Jing      | Flor de loto     | `public/images/ingredients/jing/flor-de-loto.webp`          |
| Jing      | Jinjolero        | `public/images/ingredients/jing/jinjolero.webp`             |
| Karma     | Flor de loto     | `public/images/ingredients/karma/flor-de-loto.webp`         |
| Karma     | Té blanco        | `public/images/ingredients/karma/te-blanco.webp`            |

Mismo formato que las de Ayurveda (6.1). Al tenerlas, se rellena `image: { src, alt }` en el
ingrediente.

**Fondos de la zona 1:** las ocho colecciones tienen ya su `ingredients.*`. Karma solo lo tiene
en PNG (como sus dos escenas con pedestal): `npm run optimize:images` genera sus variantes WebP,
incluida `generated/<foto>/full.webp` a 3840 × 2160 (331–669 KB frente a 6,6–8,8 MB del PNG), y
la página no pide nunca el PNG. Si más adelante se exporta `karma/*.webp`, el script lo preferirá
automáticamente.

## 7. Escenas con pedestal (zonas 2 y 3: propiedades y cierre)

Cualquier zona puede ser una fotografía a pantalla completa con un **pedestal vacío**; el producto
3D real (el mismo GLB) se coloca encima desde el código. En Ayurveda lo son las propiedades (zona
2, pedestal a la izquierda) y el cierre (zona 3, pedestal centrado).

**Estado actual de Ayurveda:** fondos limpios aportados por el usuario (pared, luz, mesa y
pedestal, sin decoración), medidos de nuevo el 7 de diciembre de 2026:

| Zona | Archivo             | Tamaño     | Superficie superior del pedestal (en px de la foto)                                                         |
| ---- | ------------------- | ---------- | ----------------------------------------------------------------------------------------------------------- |
| 3    | `scene-wide-2.webp` | 1672 × 941 | x 114–739 (centro 0,2554, ancho 37,4 %); borde trasero y 700, delantero 768 (centro 0,780); elipse 0,109    |
| 4    | `scene-wide.webp`   | 1672 × 941 | x 510–1160 (centro 0,4994, ancho 38,9 %); borde trasero y 709,5, delantero 779 (centro 0,791); elipse 0,107 |

La decoración (rosas, almendras, aceite, pétalos) va en capas independientes con parallax (7.4).
En móvil se usa la misma imagen horizontal, recortada centrando el pedestal (`centerPedestal`) en
la zona 2 (propiedades). Una versión vertical sigue siendo opcional (7.1).

### 7.1 Archivos

| Zona | Variante   | Ruta                                                   | Resolución                | Uso                                 |
| ---- | ---------- | ------------------------------------------------------ | ------------------------- | ----------------------------------- |
| 3    | Horizontal | `public/images/scenes/ayurveda/properties-wide.webp`   | **2400 × 1350 px** (16:9) | Escritorio y tableta horizontal     |
| 3    | Vertical   | `public/images/scenes/ayurveda/properties-narrow.webp` | **1080 × 1920 px** (9:16) | Móvil y tableta vertical (opcional) |
| 4    | Horizontal | `public/images/scenes/ayurveda/scene-wide.webp`        | **2400 × 1350 px** (16:9) | Escritorio y tableta horizontal     |
| 4    | Vertical   | `public/images/scenes/ayurveda/scene-narrow.webp`      | **1080 × 1920 px** (9:16) | Móvil y tableta vertical (opcional) |

- **WebP**, calidad 78–82. Máximo **450 KB** la horizontal y **300 KB** la vertical. AVIF
  opcional. Opcionalmente, versiones de 3200 px / 1440 px para `srcset`.
- Las dos fotos de una experiencia deben ser **el mismo decorado y la misma luz** (misma mesa,
  pared y temperatura de color), para que el paso de una a otra sea una continuidad y no un salto.
- **Vertical de la zona 2 (propiedades):** pedestal centrado en horizontal, su superficie hacia y 0,80, ancho
  60–65 % de la imagen; la mitad superior, pared lisa y oscura (ahí se leen el título y las
  propiedades, en claro). Misma luz que la horizontal.

### 7.2 Composición

- **Pedestal de madera, completamente vacío**, en la parte inferior: centrado en la zona 3 (cierre); en
  la zona 2, a la izquierda (centro hacia x 0,28–0,32), con la pared libre a la derecha para las
  propiedades.
- **Posición ideal de la zona 3 (cierre)** (en fracciones de la imagen, es lo que hay que medir en la foto
  final; en la zona 2 cambia solo `contactX`):

  |                                                                        | Horizontal     | Vertical       |
  | ---------------------------------------------------------------------- | -------------- | -------------- |
  | Centro de la superficie superior del pedestal (`contactX`, `contactY`) | 0,50 / 0,79    | 0,50 / 0,82    |
  | Ancho del pedestal (`pedestalWidth`)                                   | 30 % del ancho | 62 % del ancho |
  | Punto de enfoque del recorte (`focusX`, `focusY`)                      | 0,50 / 0,60    | 0,50 / 0,70    |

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

En `src/data/experiences/ayurveda.ts`, dentro de `scenes.properties` o `scenes.closing`:

```ts
image: {
  wide: { src: '/images/scenes/ayurveda/scene-wide.webp', width: 2400, height: 1350 },
  narrow: { src: '/images/scenes/ayurveda/scene-narrow.webp', width: 1080, height: 1920 },
},
```

y ajustar `framing.wide` / `framing.narrow` con las medidas reales de la foto (`width`, `height`,
`contactX`, `contactY`, `pedestalWidth`, `surfaceRatio`, `tilt`). `contactX` / `contactY` son el
**centro de la superficie superior** del pedestal (el punto medio entre su borde trasero y el
delantero); el código centra ahí la huella del producto y calcula la parte delantera de su base.
Con una foto vertical propia, quitar `centerPedestal` de `framing.narrow`. Con la foto activa, el pedestal 3D provisional deja de
dibujarse y solo queda la sombra de contacto (`scene.shadow`). `productScale` fija el tamaño final
del producto respecto al ancho del pedestal.

### 7.4 Capas decorativas con parallax

Recortes con **fondo transparente** en `public/images/scenes/ayurveda/parallax/`, aportados por
el usuario; cada uno es una capa independiente sobre la fotografía (`scenes.*.decor`, componente
`ParallaxScene`):

| Archivo                                     | Tamaño     | Uso en la composición                                        |
| ------------------------------------------- | ---------- | ------------------------------------------------------------ |
| `09-rama-almendro.webp`                     | 741 × 464  | Rama que entra por la izquierda, al fondo (profundidad 5 px) |
| `08-cuenco-dorado-rosas.webp`               | 556 × 414  | Abajo a la izquierda, sobre la mesa (10–11 px)               |
| `07-jarron-rosas.webp`                      | 439 × 535  | Extremo derecho, sobre la mesa (7 px)                        |
| `03-aceite-almendra-dulce.webp`             | 640 × 986  | Abajo a la derecha (10 px)                                   |
| `04-cuenco-almendras.webp`                  | 365 × 276  | Abajo a la derecha, delante del aceite (12 px)               |
| `05-almendras-sueltas.webp`                 | 338 × 217  | Sobre la mesa (14 px)                                        |
| `06-petalos-rosa.webp`                      | 1756 × 846 | Origen de los pétalos sueltos (no se carga)                  |
| `petalos/petalo-1…6.webp`                   | ≤ 200 px   | Pétalos separados de `06` conservando la transparencia       |
| `01-rosa-india.webp`, `02-grupo-rosas.webp` | —          | Disponibles, sin usar por ahora (la escena ya tiene rosas)   |

`petalos/` se generó a partir de `06-petalos-rosa.webp`: se detectó cada pétalo por su canal alfa,
se recortó con 6 px de margen y se exportó a WebP con transparencia (200 px de ancho, 5–7 KB).
Se usan los pétalos 1, 2, 3, 4 y 6. `background.png` y `background-center.png` (en la misma
carpeta) no se usan ni se publican en ninguna petición.

Requisitos para nuevos recortes: WebP con canal alfa, bordes limpios (sin halo blanco), luz
coherente con la escena (cálida, desde arriba a la derecha) y, para objetos apoyados, la base
completa visible. El código les aplica el tono de la escena (`decorTone`: brillo 0,8,
saturación 0,9, calidez 0,14) y una sombra de contacto sobre la mesa (`shadow`).

### 7.5 Sakura y Yozakura

Recursos del usuario, analizados el 9 de diciembre de 2026 (no se ha generado ni sobrescrito
ninguna imagen):

| Recurso                         | Formato y tamaño          | Peso     | Uso                                       |
| ------------------------------- | ------------------------- | -------- | ----------------------------------------- |
| `sakura/scene-wide-2.webp`      | WebP 3840 × 2160          | 308 KB   | Zona 2; variante 1920 px de 134 KB        |
| `sakura/scene-wide.webp`        | WebP 3840 × 2160          | 413 KB   | Zona 3; variante 1920 px de 190 KB        |
| `yozakura/scene-wide-2.webp`    | WebP 3840 × 2160          | 319 KB   | Zona 2; variante 1920 px de 133 KB        |
| `yozakura/scene-wide.webp`      | WebP 3840 × 2160          | 523 KB   | Zona 3; variante 1920 px de 228 KB        |
| `yozakura/ingredients.webp`     | WebP 3840 × 2160          | 133 KB   | Zona 1 (sin pedestal); variantes 51/20 KB |
| `sakura/parallax/*.webp` (23)   | WebP con alfa, 87–1060 px | 3–142 KB | Decoración                                |
| `yozakura/parallax/*.webp` (24) | WebP con alfa, 144–956 px | 5–109 KB | Decoración                                |

- Todos los recortes tienen canal alfa real (mínimo 0) y se muestran a su tamaño nativo o menor:
  ninguno se amplía. No se convirtió nada: los PNG originales del parallax de Sakura ya estaban
  sustituidos por sus WebP en la carpeta.
- Los `.png` maestros, `scene-wide-2-2.*`, `*-decorado.*` y `Sakura-*-decorado-4K.webp` (las
  referencias de dirección de arte) no se publican en ninguna petición.
- Composiciones: `src/data/scenes/{sakura,yozakura}/{ingredients,properties,closing}.json`, con
  listas propias para escritorio, tablet y móvil (móvil: 8–12 elementos con deriva, sin bodegones
  fuera del recorte vertical). Los objetos del suelo tienen profundidad 2–5 y parallax vertical
  0,15: casi quietos, con sombra de contacto. Los pétalos en cuatro planos y las ramas o flores
  en primer plano dan la profundidad con la deriva WAAPI de la fase 4.3.
  - **Sakura** sigue las referencias decoradas del usuario: jarrón de cerezo junto a la
    barandilla y el servicio de leche de arroz sobre lino y bandeja (bajado y desplazado para no
    tocar los textos); en el cierre, bodegón a ambos lados (jarrón, farol, incensario / bandeja
    con jarra, cuencos y granos) y flores en las esquinas inferiores.
  - **Yozakura** no es Sakura oscura: pedestal de piedra, farol de piedra entre pedestal y
    textos, seda burdeos con arroz negro al pie, jarrón lacado con incensario, pétalos esparcidos
    por el suelo lacado, y en el cierre una ceremonia simétrica con ramas enmarcando la luna.

## 8. Fondos fotográficos del carrusel

Una fotografía por colección, con un pedestal central libre donde se apoya el producto activo. Las
**ocho** existen: `public/images/carousel/<id>.webp`. Son los originales del usuario y **no se
modifican**. El fondo negro queda solo como respaldo, si no se puede cargar ninguna versión.

### 8.1 Variantes (`npm run optimize:images`)

`tools/optimize-images.mjs` (sharp, dependencia de desarrollo) genera, por cada original:

- `public/images/carousel/generated/<id>/desktop.webp`: la imagen completa, como máximo
  1920 × 1080, calidad 80;
- `public/images/carousel/generated/<id>/mobile.webp`: un recorte 2:3 centrado en el pedestal,
  como máximo 1080 × 1620, calidad 78;
- `src/data/carouselImages.json`: el manifiesto con tamaños, recortes (en fracciones del
  original) y el hash del original. No se edita a mano.

Funcionamiento:

- Detecta las colecciones por los archivos presentes (`.webp`, `.jpg`, `.png` o `.avif`).
- Nunca amplía una imagen.
- Solo regenera una variante si cambian el original o el recorte (`-- --force` regenera todas).
- Una colección sin calibración recibe un recorte centrado y un aviso.
- **Fondos móviles personalizados:** un `mobile.webp` hecho a mano (composición vertical propia)
  no se sobrescribe, recorta ni regenera nunca, ni siquiera con `--force`. Queda registrado en
  `tools/protected-backgrounds.json`, marcado `custom` en el manifiesto y se dibuja en móvil
  como imagen propia, sin deformarla. `-- --dry-run` comprueba sin escribir. Un `mobile.webp`
  que el registro no conoce es tuyo, sea cual sea su tamaño. Si el producto no cae sobre su
  pedestal, se calibra midiendo el pedestal de la imagen en `src/data/mobilePictures.json` (o
  con «Apoyo en el pedestal» del editor, en Móvil). Detalles y cómo sustituir uno:
  `SCENE-EDITOR-IMPROVEMENTS.md`.

En la página:

- Una variante que no está en el manifiesto nunca se pide.
- Si una variante falla al cargar, se usa el original con la misma alineación.
- Solo se piden la foto activa y sus dos vecinas, no las ocho.

### 8.2 Calibración por foto (`src/data/carouselCalibration.json`)

Medida sobre cada original, en fracciones de la imagen. Ningún valor se copia de otra colección.

| Colección | Original             | Escritorio | Móvil | Apoyo X | Superficie Y | Ancho del pedestal | Perspectiva |
| --------- | -------------------- | ---------- | ----- | ------- | ------------ | ------------------ | ----------- |
| Sakura    | 3840 × 2160 · 240 KB | 102 KB     | 31 KB | 0.4883  | 0.582        | 0.528              | 0.074       |
| Yozakura  | 3840 × 2160 · 290 KB | 132 KB     | 43 KB | 0.4934  | 0.6075       | 0.524              | 0.07        |
| Ayurveda  | 3840 × 2160 · 192 KB | 84 KB      | 22 KB | 0.4955  | 0.614        | 0.522              | 0.07        |
| Mehr      | 3840 × 2160 · 250 KB | 107 KB     | 24 KB | 0.4955  | 0.6125       | 0.522              | 0.07        |
| Karma     | 3840 × 2160 · 266 KB | 119 KB     | 40 KB | 0.4922  | 0.6045       | 0.523              | 0.069       |
| Jing      | 3840 × 2160 · 242 KB | 109 KB     | 34 KB | 0.4922  | 0.608        | 0.519              | 0.072       |
| Hammam    | 3840 × 2160 · 359 KB | 156 KB     | 44 KB | 0.4871  | 0.605        | 0.427              | 0.082       |
| Amsterdam | 3840 × 2160 · 304 KB | 134 KB     | 36 KB | 0.4918  | 0.61         | 0.52               | 0.069       |

Además, por colección:

- inclinación y escala del producto (Hammam: pedestal más estrecho, producto al 92 %);
- encuadre horizontal y vertical;
- luz: exposición, luz principal, contraluces, acento y resplandor;
- sombra de contacto;
- paleta de textos, controles e intensidad del velo.

Sakura y Amsterdam tienen la exposición y el acento más bajos, para no sobreexponer el envase
claro sobre una foto luminosa. Amsterdam conserva su contraluz blanco neutro.

Los ajustes finos por pantalla (escritorio, tablet y móvil) se hacen en el Scene Editor, zona
«Inicio · Carrusel», y se guardan en `src/data/scenes/<id>/carousel.json`. Ese archivo existe vacío
(versión 2) para las ocho colecciones.

El mismo comando genera también las variantes de los fondos de la zona de ingredientes
(`public/images/scenes/<id>/ingredients*.webp` → `generated/` y `src/data/sceneImages.json`; ver
la sección 6.1b).

### 8.3 Añadir o sustituir una foto

1. Dejar el original en `public/images/carousel/<id>.webp` (o `.jpg`/`.png`), con el pedestal
   centrado y libre.
2. Medir el pedestal y añadir o ajustar la entrada en `carouselCalibration.json`.
3. Ejecutar `npm run optimize:images`.
4. Afinar por pantalla en el Scene Editor.
