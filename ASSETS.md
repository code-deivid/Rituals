# Recursos gráficos pendientes

Todo lo que hoy aparece en pantalla es **provisional y generado por código**. No se ha
descargado ni reutilizado ninguna fotografía, modelo ni marca de terceros. Esta lista indica
qué hay que sustituir, dónde va cada archivo y con qué formato.

## 1. Modelos 3D (prioridad alta)

| Archivo | Colección | Provisional actual | Notas |
|---|---|---|---|
| `public/models/sakura.glb` | Sakura | Tarro procedural | Cuerpo y tapa separados; tapa en un nodo `lid` |
| `public/models/yozakura.glb` | Yozakura | Tarro procedural | |
| `public/models/ayurveda.glb` | Ayurveda | Tarro procedural | |
| `public/models/mehr.glb` | Mehr | Tarro procedural, tapa metálica | Comprobar si la tapa real es metálica o lacada |
| `public/models/karma.glb` | Karma | Tarro procedural | |
| `public/models/jing.glb` | Jing | Tarro procedural | |
| `public/models/hammam.glb` | Hammam | Tarro procedural | |
| `public/models/homme.glb` | Homme | **Frasco procedural** | **Hay que confirmar con el packshot real qué producto y qué forma representan a Homme** |

Convenciones (detalladas en README.md): etiqueta mirando a +Z, Y arriba, nodo `lid`, GLB con
texturas incrustadas y menos de ~1,5 MB por modelo. Se recomienda comprimir con meshopt y
texturas WebP/KTX2.

## 2. Texturas de etiqueta (si se mantienen los modelos procedurales)

`public/textures/labels/<id>.webp`, PNG/WebP **transparente**, solo la impresión (texto y
motivo). Anchura de 2048 px y altura según la forma:

- Tarros: **2048 × 721 px** (área de etiqueta = 0,517 de alto × arco de 165,6°).
- Frasco Homme: **2048 × 1477 px**.

La artwork actual se compone en canvas con Cormorant Garamond y Geist, y sus motivos son
dibujos geométricos propios. **No reproduce la artwork oficial.**

## 3. Texturas de tapa

| Archivo | Uso |
|---|---|
| `public/textures/lids/wood-color.webp` | Luminancia de la veta (casi blanca; el color lo pone el material) |
| `public/textures/lids/wood-bump.webp` | Relieve de la veta, en escala de grises |
| `public/textures/lids/metal-color.webp` / `metal-bump.webp` | Tapa metálica cepillada (Mehr) |

1024 × 512 px, repetibles en horizontal (U = alrededor de la tapa, V = a lo largo del perfil).

## 4. Imágenes de fallback (sin WebGL)

`public/images/products/<id>.webp`, una por colección: packshot frontal sobre fondo
**transparente**, cuadrado de 1200 × 1200 px y producto centrado. Mientras no existan, se
dibuja una silueta SVG con los colores de la colección.

## 5. Escenas (fases 3 y 4)

| Ruta | Uso |
|---|---|
| `public/images/ingredients/<ingrediente>.webp` | Recortes de ingredientes con fondo transparente, ~1024 px (fase 3). Dos por colección, según `src/data/rituals.ts` |
| `public/images/scenes/story-*.webp` | Composición editorial cálida de la escena 4 |
| `public/videos/` | Vacío. Solo se añadiría vídeo propio si la dirección de arte lo justifica |

## 6. Datos que conviene revisar con material oficial

- Colores de `colors` en cada colección (se aproximaron a partir de la imagen de referencia).
- Ingredientes de Homme (fuente: distribuidores) y su URL de colección.
- Acabado real de las tapas (madera, lacado o metal) de cada colección.
