# Recursos gráficos necesarios

**Ayurveda y Mehr** usan modelos GLB definitivos aportados por el autor del proyecto y
modelados en Blender (`public/models/ayurveda-final.glb` y `public/models/mehr-final.glb`), con
la etiqueta, las texturas y los materiales incrustados. Para esas dos colecciones, los campos
`textures` siguen en `null`, porque el GLB ya trae su etiqueta.

Las **otras seis colecciones** siguen siendo **provisionales y generadas por código**:
geometría torneada, etiquetas compuestas en canvas con Cormorant Garamond y Geist, y vetas
procedurales. No se ha descargado ni reutilizado ninguna fotografía, modelo, artwork ni marca de
terceros, y nada de lo provisional debe presentarse como oficial.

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
| `<id>-final.glb` | `public/models/` | < 1,5 MB (los actuales: ~480 KB) | — | Sustituye al modelo procedural (ver README). Nombre en minúsculas | Hecho: Ayurveda y Mehr. Opcional para el resto |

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

| | Ayurveda | Mehr |
|---|---|---|
| Archivo | `ayurveda-final.glb`, 479 KB | `mehr-final.glb`, 470 KB |
| Geometría | Cuerpo 2.295 vért. / 4.476 triángulos; tapa 1.100 / 1.532 | Igual |
| Etiqueta | PNG 1500 × 1500 «ayurveda-label-rojo» | PNG 1500 × 1500 «mehr-label-naranja» |
| Tapa | Madera lacada (textura de veta 1024 × 512) | Metálica dorada (textura 1024 × 512, metallic 1) |
| Extensiones | `KHR_materials_clearcoat` | `KHR_materials_clearcoat` |

Puntos que solo se pueden corregir en Blender (la integración respeta el archivo):

- La veta de la tapa va en horizontal por cómo están las UV; en el procedural va en vertical.
- El clearcoat de las tapas refleja el entorno de estudio como manchas blancas difusas.
- Mehr: el logotipo RITUALS... y el sol están impresos tono sobre tono en la propia textura, así
  que se leen poco sobre el naranja. Es fiel a la textura, no un efecto del render.
- El texto de las etiquetas está unos píxeles a la izquierda del centro de la imagen (~0,5°).
- Ayurveda: el cuerpo usa el rojo de la tapa (#D21C20), más intenso que el procedural (#B3383A).
