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

## 6. Experiencia de Ayurveda (fase 3)

### 6.1 Interior del tarro: lo que hay que preparar en Blender

Se ha comprobado el GLB `ayurveda-final.glb` (sin modificarlo):

- El **cuerpo es un sólido cerrado**: su parte superior es un disco plano (y local ≈ 0,366) con
  las normales hacia arriba. No hay pared interior, cavidad ni grosor.
- La **tapa también es maciza**: su cara inferior es un disco plano.

Por eso la experiencia abre el tarro **sin mirar dentro**: la tapa se eleva y queda suspendida,
y el producto se inclina como máximo ~6° (0,1 rad) para que no se vea el disco plano como si
fuera el interior. Para mostrar el tarro abierto de verdad hacen falta, en el mismo GLB o en uno
nuevo con los mismos nombres de malla (`body`, `lid`, `label`):

1. **Cuerpo hueco:** pared con grosor real (~2–3 mm a escala), borde superior redondeado y
   cavidad interior con su fondo. Material interior: el mismo plástico, algo más rugoso.
2. **Superficie de crema:** una malla separada (por ejemplo `cream`) dentro de la cavidad, a
   ~85 % de la altura, con el relieve de una crema batida (ondas suaves, no ruido). Material
   claro, satinado (roughness 0,45–0,6), opcionalmente con un ligero subsurface o sheen.
3. **Interior de la tapa:** cavidad o disco interior (liner) visible al elevarla, con la rosca o
   el resalte que encaja en el cuello.
4. **Cuello y rosca** del cuerpo, si se quiere un primer plano del cierre.
5. Mantener el **origen y la escala actuales** para que la integración siga funcionando sin
   cambios, y exportar con las mismas convenciones (Y arriba, +Z al frente, sin escalas no
   uniformes aplicadas).

Con esos cambios se podría aumentar la inclinación en el capítulo «Abre el ritual» para mirar
dentro del tarro.

### 6.2 Ingredientes: recursos definitivos

Ahora mismo cada ingrediente usa una **atmósfera de partículas provisional** (generada en
código, sin imágenes), marcada en pantalla como «Visual provisional · recurso definitivo
pendiente». Para sustituirla, cualquiera de estas opciones:

| Ingrediente | Opción A: imagen | Opción B: modelo 3D |
|---|---|---|
| Rosa de la India | Fotografía de producción propia o con licencia, de pétalos o flor sobre negro puro, 2400 px por el lado largo, PNG con alfa o WebP + AVIF | GLB < 1,5 MB: flor o 5–12 pétalos sueltos, texturas 1024–2048 px, materiales PBR (subsurface si es posible) |
| Aceite de almendra dulce | Fotografía de gotas, chorro o almendras sobre negro puro, mismas medidas | GLB < 1,5 MB: almendras (2–4) y una gota o lámina de aceite con transmisión |

- Ruta prevista: `public/images/ingredients/ayurveda/` o `public/models/ingredients/ayurveda/`.
- No usar fotografías oficiales de Rituals sin autorización ni imágenes generadas que se hagan
  pasar por fotografía real del producto.
- Al recibirlos hay que implementar el renderizador de los visuales `image` / `model` (ya
  tipados en `src/types/experience.ts`) y cambiar `provisional` a `false`.

### 6.3 Textos y fuentes

Los textos proceden de la página de la colección y de la ficha del producto en rituals.com
(consultadas el 6 de diciembre de 2026). **Discrepancia pendiente:** la ficha oficial describe
el producto como «crema corporal densa, 220 ml», mientras que `rituals.ts` y la etiqueta del GLB
dicen «whipped body cream / crema corporal batida». No se ha cambiado nada; conviene confirmar
cuál es la versión vigente.

