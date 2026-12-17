# Mejoras del Scene Editor y fondos responsive

Fecha: 2026-12-16, con una segunda revisión el 2026-12-17 (apartado 12) y la corrección del arrastre en el escenario (apartado 13). Sin commits ni despliegues.
Las fases 4.5 y 4.6 no se han empezado.

Este documento describe qué cambia, cómo se usa y cómo se ha verificado. No se han tocado los
fondos originales, los `mobile.webp` personalizados, los ocho GLB, las composiciones decorativas
(`src/data/scenes/**`), las tipografías, las transiciones, KTX2, la resolución del canvas, el
antialiasing ni la distribución del carrusel.

---

## 1. Archivos

**Nuevos**

| Archivo                                 | Para qué                                                                                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/experience/devicePicture.ts`       | Imagen propia del móvil: qué archivo se dibuja por clase de pantalla y conversión de coordenadas entre la fotografía principal y el `mobile.webp` personalizado |
| `src/experience/backdropLook.ts`        | Traduce los ajustes visuales del fondo (brillo, contraste…) a un filtro y dos capas                                                                             |
| `src/data/mobilePictures.json`          | Calibración opcional de los `mobile.webp` personalizados: dónde está su pedestal (revisión 2)                                                                   |
| `tools/protected-backgrounds.json`      | Registro de fondos personalizados protegidos y huellas de los archivos generados                                                                                |
| `tests/sceneEditorImprovements.test.ts` | 40 pruebas de regresión de todo lo nuevo                                                                                                                        |
| `SCENE-EDITOR-IMPROVEMENTS.md`          | Este documento                                                                                                                                                  |

**Modificados**

- Página:
  - `src/scenes/RitualScene.vue` y `src/scenes/CollectionsScene.vue`;
  - `src/components/experience/SceneBackdrop.vue`, `src/components/experience/ParallaxScene.vue` y `src/components/carousel/CarouselBackdrop.vue`;
  - `src/three/carousel/carouselStage.ts`.
- Lógica:
  - `src/experience/compositionSchema.ts`, `photoVariants.ts`, `zoneBackground.ts`, `choreography.ts` y `parallax.ts`;
  - `src/data/carouselScenes.ts` y `src/types/carousel.ts`.
- Editor (solo desarrollo):
  - `src/editor/store.ts`, `EditorShell.vue`, `BackgroundProperties.vue`, `ProductProperties.vue`, `DecorProperties.vue`, `FrameAgent.vue` y `protocol.ts`.
- Script: `tools/optimize-images.mjs` y `tools/optimize-images.d.mts`.
- Manifiestos (reescritos por el script protegido): `src/data/carouselImages.json` y `src/data/sceneImages.json`.
- Pruebas actualizadas:
  - `tests/collections.test.ts`, `decorShadow.test.ts`, `editorEmptyScene.test.ts`, `experiences.test.ts` y `zoneBackground.test.ts`.
- Calibración: `src/data/experiences/ayurveda.ts` (tamaño real de `scene-wide-2.webp`, revisión 2).
- Documentación: `README.md` y `ASSETS.md`.

---

## 2. Selección responsive del fondo

| Clase de pantalla | Regla (`breakpointOf`)        | Archivo                                                                                       |
| ----------------- | ----------------------------- | --------------------------------------------------------------------------------------------- |
| Escritorio        | ≥ 1024 px de ancho y apaisada | `generated/<foto>/desktop.webp` (o `full.webp` en pantallas grandes o densas, como antes)     |
| Tableta           | 640–1023 px, o vertical       | Igual que antes de esta fase: recorte o imagen completa según el encuadre; calibración propia |
| Móvil             | < 640 px                      | `generated/<foto>/mobile.webp`                                                                |

- **`mobile.webp` personalizado** (`"custom": true` en el manifiesto):
  - En móvil se dibuja **entero, como imagen propia**: nunca se deforma ni se recorta la versión de escritorio.
  - El producto, el contacto con el pedestal y la decoración se colocan sobre esa imagen. La conversión de coordenadas está en `devicePicture.ts`.
- **`mobile.webp` generado** por el script: se usa como recorte del original cuando ese recorte contiene lo que se ve en el móvil. Si no lo contiene (por ejemplo, un recorte centrado y un pedestal a la izquierda), no es válido para esa escena y se usa `desktop.webp`. Es una regla general, sin excepciones por colección.
- **Correspondencia con la foto de escritorio.** Un `mobile.webp` personalizado es otra composición, no un recorte. Por defecto se supone que equivale al recorte del manifiesto. Si se calibra en `src/data/mobilePictures.json` (centro y ancho del pedestal medidos sobre la imagen), la correspondencia se deduce del pedestal: el producto se apoya en el pedestal de la imagen y la decoración antigua se coloca a su alrededor. Véase el apartado 12.
- **Antes de esta fase** los `mobile.webp` personalizados (941 × 1672) se estiraban dentro de una caja 2:3. En Mehr, propiedades y cierre ni siquiera se usaban (se dibujaba `desktop.webp`). Ahora se ven en su proporción real.
- **Una sola descarga.** Cada zona descarga solo el archivo de su clase de pantalla:
  - en el `<img>` no hay `srcset` cuando no hay alternativas;
  - el carrusel pide únicamente el archivo de cada colección visible.
- **Respaldo:**
  - si `mobile.webp` falla, se usa `desktop.webp` con `object-fit: cover`, sin deformar;
  - si falla también, el original;
  - si no hay ninguno, el fondo negro.
- **Mismo archivo en la web y en el editor:**
  - el editor muestra la vista real de la web en su marco;
  - el panel «Fondo y encuadre» indica qué archivo se está dibujando (`currentSrc`), con la etiqueta «personalizado» cuando corresponde.

---

## 3. Fondos móviles personalizados: sustituirlos y protegerlos

**Sustituir uno a mano**

1. Exportar la composición vertical como WebP (recomendado 941 × 1672 o similar, vertical).
2. Guardarla como `public/images/<carousel|scenes/<colección>>/generated/<foto>/mobile.webp`.
3. Ejecutar `npm run optimize:images -- --dry-run` para ver qué detecta sin escribir nada.
4. Ejecutar `npm run optimize:images`. El script:
   - detecta que el archivo no es suyo;
   - lo registra como protegido;
   - actualiza el tamaño en el manifiesto y lo marca `custom`.
   - No modifica el archivo.

**Calibrar un fondo móvil** (si el producto no cae sobre su pedestal)

- Opción A: medir el pedestal en la imagen (centro x, y y ancho de la cara superior, en fracciones de la imagen) y añadirlo a `src/data/mobilePictures.json` con el tamaño del archivo. Si se sustituye la imagen por otra de distinto tamaño, su entrada se ignora hasta medirla de nuevo.
- Opción B, sin tocar datos: en el editor, en Móvil, ajustar «Apoyo en el pedestal» y la escala del producto, y guardar.

**Protección** (`tools/optimize-images.mjs`)

- **Antes de escribir nada**, el script comprueba cada archivo de salida existente y lo trata como personalizado si:
  - figura en `tools/protected-backgrounds.json` → `protected`;
  - su contenido no coincide con la huella del archivo que el propio script escribió (`generated`);
  - es un `mobile.webp` que el registro no conoce, sea cual sea su tamaño (añadido a mano; revisión 2: antes, uno de 1080 × 1620 se habría tomado por generado);
  - (otros archivos anteriores al registro) su tamaño no es el que el script generaría.
- **Un archivo personalizado:**
  - nunca se sobrescribe, recorta ni regenera, **ni siquiera con `--force`**;
  - el script imprime un resumen previo con los archivos protegidos.
- **Carpetas en preparación.** Si una carpeta tiene otros archivos `mobile*` hechos a mano (`mobile.png`, `mobile-old.webp`…), el script entiende que está en preparación y **no genera** `mobile.webp` allí.
- **Originales borrados.** Si se borra un original después de generar sus variantes, su entrada se conserva con `source.missing` y la página no lo pide nunca.
- **`--unprotect=<ruta pública>`** quita un archivo del registro. Para que el script lo vuelva a generar, hay que borrarlo o renombrarlo también.
- **Primera ejecución:**
  - 16 fondos protegidos: los 8 del carrusel y los `scene-wide*` de Amsterdam, Hammam, Jing, Karma y Mehr;
  - **los 63 archivos generados quedaron idénticos byte a byte** (comprobado por huella SHA-1 antes y después), y los originales también.

---

## 4. Composiciones independientes por dispositivo

- **Cada clase de pantalla tiene su propia lista:**
  - `breakpoints.desktop`, `breakpoints.tablet` y `breakpoints.mobile`, con su número de elementos y todas sus propiedades;
  - también su `staging` (producto, encuadre del fondo y ajustes visuales).
- **Compatibilidad.** En los archivos antiguos, `null` significa «hereda» (móvil → tableta → escritorio) y **se sigue leyendo igual**, así que su aspecto no cambia.
- **Independencia:**
  - Al editar una clase de pantalla, el editor materializa antes como copia propia las clases más pequeñas que heredaban de ella. Ya no heredan, y ningún cambio se propaga.
  - Una lista vacía (`[]`) es una composición válida y vacía: **nunca hereda**.
  - «Copiar elementos de Escritorio / Tablet» hace una copia única, no un enlace.
  - «Vaciar» deja la clase actual sin elementos. Pide confirmación y Ctrl+Z lo deshace.
- **Composiciones medidas sobre el `mobile.webp` personalizado:**
  - Llevan `mobileFrame` (tamaño y recorte de la imagen).
  - Los archivos móviles antiguos, medidos sobre la fotografía principal, se convierten al vuelo al dibujarlos. El editor los normaliza al abrirlos sin marcarlos como cambiados.
  - Si la imagen personalizada desaparece, la conversión inversa los devuelve a la fotografía principal.
- **Recursos de otro dispositivo.** Los elementos de otra clase de pantalla no se montan, no se descargan y no se animan, porque cada clase dibuja solo su lista.
  - Además, un elemento que nunca puede entrar en el ancho de la pantalla (en ninguna posición del parallax) no se monta (`withinScreenWidth`).
  - El catálogo del editor no forma parte del bundle de producción.

---

## 5. Controles del fondo (las cuatro zonas)

Panel «Fondo · <clase de pantalla>» en carrusel, ingredientes, propiedades y cierre.

- **Fondo y encuadre:**
  - Posición X/Y y Zoom.
  - La foto siempre cubre la pantalla y nunca se deforma: el zoom es uniforme.
  - «Encuadre original» vuelve a la calibración.
  - X/Y solo desplazan la foto cuando sobra imagen fuera de la pantalla (con zoom > 1 o fotos más anchas que la pantalla).
- **Ajustes visuales del fondo:**
  - Brillo, Contraste, Saturación, Temperatura, Velo y Color del velo.
  - «Ajustes neutros» los devuelve a su valor neutro.
- **«Copiar encuadre y producto de X»** (apartado «Desde otro dispositivo»): copia una vez el encuadre, los ajustes y la pose del producto de otra clase de pantalla.
- **Herencia.** Una nota bajo el título indica si los valores son propios o heredados de otra clase de pantalla.
- **Cómo se guardan:**
  - En `staging[clase].look`, por colección, zona y clase de pantalla.
  - Si son neutros, no se escribe nada: los archivos actuales no cambian.
- **Cómo se dibujan:**
  - Un `filter` CSS **solo en el `<img>` del fondo**.
  - Dos capas planas dentro del marco de la foto: tinte de temperatura (`soft-light`) y velo.
  - No afectan al producto 3D, la decoración, los textos ni los botones.
  - Sin animaciones de filtros: se aplican una vez y la vista previa del editor es inmediata.
- **Iluminación del producto 3D** sigue siendo una sección aparte en el panel del producto.

---

## 6. Reordenar capas (arrastrar y soltar)

- **Arrastre.** Cada fila del panel de capas tiene un asa `⠿`.
  - Se arrastra hacia arriba o hacia abajo, y una línea indica dónde caerá.
  - Se puede soltar en «delante del producto» o «detrás», incluso en un grupo vacío.
- **Orden de la lista.** Arriba = más al frente.
  - Solo cambia el orden de dibujo (`order`, y la capa si se cambia de grupo).
  - Posición, escala, rotación, profundidad, sombra y animaciones no cambian.
  - El orden de dibujo no es la profundidad del parallax.
- **Comportamiento:**
  - La selección se mantiene.
  - Funciona con deshacer y rehacer, guardado, importación y exportación, borradores y por clase de pantalla.
  - Los elementos bloqueados no se mueven.
- **Teclado.** Las flechas ↑/↓ de cada fila siguen disponibles, con etiqueta accesible.
- **Dependencias.** Sin dependencias nuevas: HTML5 drag and drop.

---

## 7. Valores por defecto de los elementos nuevos

Solo para elementos añadidos desde el catálogo. Los elementos existentes no cambian. Los duplicados conservan todas las propiedades del original, incluida la posición y el orden (revisión 2): quedan justo encima del original. Solo cambian el identificador, el nombre («(copia)») y el bloqueo (una copia siempre se puede mover).

- **Sombra activada:**
  - suave y discreta: elipse de 0,9 × 0,14 del ancho y opacidad 0,35, apoyada en la base del elemento;
  - sigue la silueta (degradado elíptico), nunca un rectángulo;
  - editable: activar o desactivar, color, opacidad, difuminado, X e Y.
- **Profundidad 0** (plano de la pared):
  - sin movimiento con el cursor ni con el desplazamiento: verificado, el desplazamiento es 0 en ambos;
  - no es el orden de capas.
- **Animación ambiental desactivada** (`drift: null`).

---

## 8. Rendimiento

|              | Antes (HEAD)                 | Después                      |
| ------------ | ---------------------------- | ---------------------------- |
| JS principal | 1 397,94 kB (301,67 kB gzip) | 1 404,93 kB (304,38 kB gzip) |
| CSS          | 37,19 kB (6,91 kB gzip)      | 37,78 kB (7,00 kB gzip)      |

- Unos 2,7 kB gzip más de JS. El editor no está en `dist` (comprobado buscando su código).
- Nada se descarga dos veces:
  - en móvil no se pide `desktop.webp` cuando hay `mobile.webp`;
  - en escritorio no se pide `mobile.webp`.
- Los ajustes del fondo neutros no añaden filtros ni capas.

---

## 9. Pruebas

- **Comprobaciones automáticas:**
  - `vue-tsc -b`, `eslint .` y `prettier --check src tests` limpios.
  - `vitest`: **442 de 442** (eran 388; 40 nuevas en la primera revisión y 14 en `tests/stageMove.test.ts`).
  - Build de producción correcto.
- **Pruebas nuevas** (`tests/sceneEditorImprovements.test.ts`):
  - manifiestos con tamaños reales y marca `custom`, y registro de protección;
  - sin estiramiento;
  - conversión de coordenadas en ambos sentidos;
  - independencia por clase de pantalla y móvil vacío guardable;
  - ajustes del fondo en las cuatro zonas, con deshacer y rehacer, y que solo afectan a la foto;
  - reordenación: arriba, abajo, entre grupos, bloqueados, duplicados, deshacer y rehacer;
  - valores por defecto de los elementos nuevos y conservación de los duplicados;
  - protección del script con archivos temporales;
  - viaje de ida y vuelta byte a byte de todas las composiciones guardadas.
- **Playwright:** véase el apartado 10.
- **Sin escritura en tus archivos.** Ninguna prueba escribe en tus composiciones: usan copias en memoria y borradores que se borran.

---

## 10. Verificación en navegador (Playwright)

Servidor de desarrollo propio en el puerto 5180. Capturas en `.playwright-mcp/after/`.

- **Barrido: 8 colecciones × escritorio (1440 × 900), tableta (768 × 1024) y móvil (390 × 844), con desplazamiento por las cuatro zonas:**
  - Escritorio y tableta descargan solo `desktop.webp`.
  - En móvil:
    - `mobile.webp` en todas las zonas que lo tienen;
    - `desktop.webp` solo donde no hay `mobile.webp` (Hammam y Jing `scene-wide-2`);
    - Sakura y Yozakura `scene-wide-2` también usan `desktop.webp`, como antes: su recorte generado no cubre ese encuadre.
  - Ningún fondo personalizado aparece estirado: proporción en pantalla = proporción del archivo.
  - Carrusel en móvil: los `mobile.webp` personalizados de 941 × 1672, sin deformar.
- **Red:**
  - En móvil no se pide ningún elemento decorativo exclusivo de escritorio. En Sakura hay 14 exclusivos y no se pidió ninguno.
  - Nunca se pide un elemento que no esté en la lista móvil.
- **Editor (Mehr › Cierre):**
  - El marco dibuja el mismo archivo que la web: `scene-wide/mobile.webp` en móvil y `desktop.webp` en escritorio. El panel lo indica.
  - **Elemento solo en móvil.** Un elemento añadido en Móvil pasa la lista móvil de 46 a 47, mientras escritorio (45) y tableta no cambian. Quitarlo deja la escena sin cambios.
  - Elemento nuevo: profundidad 0, `drift: null`, sombra `{0.9 × 0.14, opacidad 0.35}`.
  - **Brillo al 60 %:** `filter` solo en la foto de la zona. Canvas 3D, textos y decoración sin filtro. El velo aparece y «Deshacer» lo quita.
  - **Arrastrar y soltar con el ratón:**
    - una fila hacia arriba (a la primera posición) y otra hacia abajo, con su línea indicadora;
    - el orden resultante coincide con la línea;
    - deshacer, deshacer y rehacer devuelven exactamente cada orden.
  - **«Vaciar» en Móvil** (con confirmación): lista móvil vacía y válida, escritorio intacto.
  - Al terminar se descartaron todos los cambios y borradores (`dirtyKeys` vacío). Nunca se pulsó «Guardar».
- **Comparación antes y después:** `.playwright-mcp/after/compare-mehr-closing-mobile.jpg`.
  - A la izquierda, antes: el `mobile.webp` personalizado estirado (arcos y columnas ensanchados).
  - A la derecha, después: proporciones reales. Producto, pedestal y decoración en el mismo sitio.

### Revisión de usabilidad (skill Impeccable, `critique`)

Dos evaluaciones independientes: revisión de diseño y detector automático con capa en el navegador.

- **Detector:** 0 hallazgos estáticos. En el navegador, contraste 4,3:1 del gris secundario y 2,8:1 en la fila seleccionada.
- **Revisión de diseño:** 28/40 («bueno»). Herramienta específica y densa, adecuada a su uso.
- **Correcciones aplicadas, sin rediseño:**
  - «Copiar de X» era ambiguo. Ahora:
    - «Copiar elementos de X» en Jerarquía;
    - «Copiar encuadre y producto de X» bajo «Desde otro dispositivo» en Fondo.
  - Nota de herencia (propio o heredado) en el panel Fondo.
  - «Vaciar»: estilo de acción destructiva existente y confirmación.
  - Asa de arrastre:
    - más visible al pasar sobre la fila;
    - zona de agarre de 16 px;
    - ▲ desactivado en la primera fila y ▼ en la última.
  - El indicador de grupo vacío ya no cambia de altura al empezar a arrastrar. Este fallo lo encontró la prueba con ratón: desplazaba la lista bajo el cursor.
  - Color del velo y su muestra en una sola línea.
  - Textos más claros:
    - «100 % = cubre justo» en vez de «sobre cubrir»;
    - se elimina «(archivo anterior)».
  - Contraste: gris secundario `#9a9a9a` (≈ 5:1), y profundidad legible en la fila seleccionada.
- **Pendiente (menor):** jerarquía tipográfica plana y textos de 10–11 px del panel. Es el estilo establecido del editor y no se ha cambiado.

---

## 11. Limitaciones pendientes

Actualizado en la revisión 2. Lo resuelto (Ayurveda, producto fuera del pedestal, guardado) está en el apartado 12.

- **Fondos móviles que faltan** (los preparas tú). En móvil usan `desktop.webp` recortado hasta que exista su `mobile.webp`:
  - Jing `scene-wide-2`: solo tiene `mobile-old.webp`.
  - Hammam `scene-wide-2`: tiene `mobile.png` y «mobile - copia.webp», pero no `mobile.webp`.
  - Sakura y Yozakura `scene-wide-2`: su `mobile.webp` es el recorte centrado que generó el script y no contiene el pedestal (x ≈ 0,23–0,26). Al sustituirlo por el tuyo, el script lo detecta y lo protege, y se usa.
  - Ayurveda `scene-wide` y `scene-wide-2`: no tienen carpeta `generated`.
  - Después de añadir uno: `npm run optimize:images -- --dry-run`, luego `npm run optimize:images`. Si el producto no cae en su pedestal, calibrarlo (apartado 3).
- **Karma:** sus originales PNG ya no existen. Se dibujan sus variantes (`source.missing`).
- **Producto más pequeño en propiedades móvil (Amsterdam, Karma, Mehr).** Tus `mobile.webp` muestran el pedestal más lejos (≈ 60 % del ancho) que la foto de escritorio en móvil, que lo cortaba. El producto mantiene su proporción con el pedestal. Si lo quieres mayor, ajusta su escala en el editor (Móvil).
- **Cierre y carrusel con `mobile.webp` personalizado** siguen usando el recorte del manifiesto (ahí el producto ya cae en su pedestal y tu decoración móvil se hizo así). No se han calibrado para no mover tu decoración.
- **Iluminación del producto 3D:** es por zona, para todas las pantallas (así lo indica el panel). No es por dispositivo.
- **Arrastrar en listas largas:** el arrastre se ha verificado entre filas visibles. Para llevar un elemento muy lejos, el navegador desplaza la lista al acercarse al borde; si no, siguen las flechas ▲▼.
- **Encuadre X/Y.** Solo mueven la foto cuando hay imagen sobrante fuera de la pantalla.
- **Ctrl+Z dentro de un campo numérico** deshace el texto del campo, no el ajuste: es el comportamiento nativo. Se usa «Deshacer» o Ctrl+Z fuera del campo.
- **Composiciones JSON:** se empaquetan con la web (`import.meta.glob` con `eager`, como antes de esta fase). Lo que se carga bajo demanda son las imágenes, por colección y por clase de pantalla.

---

## 12. Segunda revisión (2026-12-17)

### 12.1 Fondos móviles: regla genérica y producto sobre el pedestal

- **Fallo encontrado:** en propiedades de Amsterdam, Karma y Mehr, el producto quedaba fuera del pedestal en móvil (en Mehr, a −83 px del borde). El `mobile.webp` personalizado se relacionaba con la foto de escritorio mediante un recorte centrado, pero en esas imágenes el pedestal está a la izquierda y más lejos.
- **Corrección genérica:**
  - Calibración opcional por imagen (`src/data/mobilePictures.json`). De ella se deduce el recorte equivalente, superponiendo pedestal con pedestal a la misma escala en ambos ejes, sin estirar.
  - Las imágenes propias se dibujan siempre enteras, cubriendo la pantalla. Antes el zoom se multiplicaba por la altura del recorte, que valía 1 en todas, así que lo demás no cambia.
  - Las tres imágenes de propiedades se han medido: Amsterdam (0,360; 0,698; ancho 0,586), Karma (0,250; 0,649; 0,424) y Mehr (0,2675; 0,642; 0,445).
- **Sin excepciones por colección.** Un `mobile.webp` que añadas lo detecta el script, lo protege y lo usan la web y el editor sin tocar componentes.
- **Comparación:** `.playwright-mcp/r2-after/` (`b-*` antes, `c-*` después).

### 12.2 Ayurveda `scene-wide-2.webp`

- **Causa:** el archivo se sustituyó el 8 de diciembre (1389 × 941 → 1586 × 992), pero la calibración seguía en 1672 × 941. Se dibujaba un 11 % más ancho.
- **Análisis:**
  - Posiciones, punto de apoyo, anchura del pedestal y tamaños de la decoración son fracciones de la foto. Siguen al contenido aunque cambie el tamaño.
  - Solo `surfaceRatio` (la elipse del pedestal) se mide en píxeles.
  - No hace falta transformar tu composición.
- **Corrección** (`src/data/experiences/ayurveda.ts`):
  - tamaño 1586 × 992;
  - `surfaceRatio` 0,109 → 0,121, una conversión exacta, no una medida nueva: 0,109 × (1672/941) / (1586/992).
- **Tu composición:**
  - `src/data/scenes/ayurveda/properties.json` no se ha modificado: sombras, escalas, rotaciones, animaciones y ajuste del producto se conservan.
  - Referencia guardada en `.playwright-mcp/ayurveda-reference/`: JSON, calibración anterior y capturas antes/después a 1920, 1440, 1280, 768 y 390 px.
- **Resultado:**
  - Proporción en pantalla 1,5988, igual a la del archivo, en los 5 tamaños.
  - El producto sigue apoyado en el pedestal.
  - A 1920 × 1080 la posición horizontal y el tamaño de todo son idénticos; la foto ya no se ve aplastada.
  - En pantallas menos panorámicas (1440, tablet, móvil), escena, producto y decoración se ven un 10 % más estrechos a la vez. Antes la foto se recortaba por los lados al estar estirada, y ahora se ven elementos de los bordes que antes quedaban fuera.

### 12.3 Funcionalidades verificadas en el navegador (Playwright)

Hecho con clics, teclado y arrastre reales.

| Funcionalidad                   | Resultado                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Posición X, Y y zoom del fondo  | ✔ mueven la foto en carrusel, ingredientes, propiedades y cierre, en móvil, tablet y escritorio (12 combinaciones) |
| Brillo, contraste, saturación   | ✔ `filter` solo en la foto de fondo; la decoración mantiene su propio tono                                         |
| Temperatura                     | ✔ capa `soft-light` (cálida o fría)                                                                                |
| Velo: color e intensidad        | ✔ capa del color elegido con su opacidad                                                                           |
| Deshacer                        | ✔ las 12 combinaciones vuelven exactamente al estado original                                                      |
| Independencia por dispositivo   | ✔ guardar en móvil deja escritorio y tablet idénticos (listas y `staging`); escritorio mantiene brillo 100         |
| Arrastrar y soltar              | ✔ hacia arriba y hacia abajo, selección mantenida, deshacer y rehacer, vuelta al orden del archivo                 |
| Sombra activada al añadir       | ✔                                                                                                                  |
| Desplazamiento X/Y de la sombra | ✔ se guarda y se conserva al duplicar                                                                              |
| Parallax 0 al añadir            | ✔ profundidad 0                                                                                                    |
| Animación ambiental desactivada | ✔ `drift: null`                                                                                                    |
| Duplicar                        | ✔ todas las propiedades (corregido: antes desplazaba la copia y la subía de orden)                                 |
| Elementos existentes            | ✔ sin cambios (prueba de ida y vuelta de todas las composiciones)                                                  |

**Corregido también:** con empates de `order`, la lista de capas los mostraba al revés de como los dibuja la web. Era visual, pero podía desviar una posición al arrastrar.

### 12.4 Guardado real (copia aislada)

- **Copia aislada:**
  - Copia completa del proyecto (`src`, `public`, `tools`) en una carpeta temporal, con su propio servidor (puerto 5181).
  - Tus archivos reales se comprobaron por huella antes y después: idénticos.
  - La copia se borró al terminar.
- **Amsterdam · Propiedades · Móvil:**
  - Operaciones: añadir, duplicar, sombra X/Y, eliminar, reordenar, fondo X/Y/zoom, los seis ajustes y la luz; luego «Guardar».
  - El archivo queda con 24 elementos en móvil, el eliminado fuera, `staging.mobile.look`, `lighting` y `mobileFrame` del recorte calibrado.
  - Escritorio y tablet quedan idénticos.
- **Recargar el editor:** se recupera todo y aparece «Sin cambios respecto al proyecto».
- **Fuera del editor (la web):**
  - En móvil: el filtro está solo en la foto de propiedades, el elemento nuevo y su copia aparecen y el eliminado no.
  - En escritorio: 22 elementos, sin filtro.
- **Identidad (Karma · Propiedades · Móvil):**
  - Se guarda solo un cambio de luz.
  - La lista móvil se reescribe en coordenadas de la imagen propia (`mobileFrame`), y en la web ningún elemento se mueve: desplazamiento máximo 0 px.
- **Composición vacía (Sakura · Cierre · Móvil):**
  - «Vaciar» y «Guardar» dejan `mobile: []`.
  - La web muestra 0 elementos en móvil y 43 en escritorio.
  - En móvil no se pide ninguno de los 14 recursos exclusivos de escritorio o tablet.
- **Build de la copia:** incluye los valores guardados (color del velo, elemento duplicado y `mobileFrame`) y no contiene código del editor.

### 12.5 Rendimiento (red y montaje)

- **Barrido:** 8 colecciones × móvil, tablet y escritorio, por todas las zonas.
- **Decoración:** 0 imágenes de decoración de otra clase de pantalla y 0 elementos montados que no sean de la propia (24 de 24 combinaciones). Lo no montado no se anima.
- **Fondos:** cada escena descarga uno solo, nunca `desktop.webp` y `mobile.webp` a la vez.
- **Build real:** JS 1 404,93 kB (304,38 kB gzip) y CSS 37,78 kB. Sin código del editor.

## 13. Mover elementos sobre el escenario (2026-12-17)

Síntoma: los elementos no se dejaban arrastrar sobre el escenario, como si estuvieran bloqueados, sin estarlo.
El bloqueo no era la causa. Se reprodujo con arrastres reales de ratón (Playwright) y aparecieron seis causas.

### 13.1 Causas encontradas

1. **El producto se quedaba el gesto (causa principal).**
   - `handleDown` (FrameAgent) decidía con una regla fija: la decoración delante del producto gana, y el producto gana a la que está detrás.
   - No tenía en cuenta la selección. Un elemento de la capa «Detrás» seleccionado en la lista, y que estuviera bajo la silueta del producto, no se podía arrastrar: el clic seleccionaba el producto y lo que se movía era el producto.
   - Todo elemento nuevo cae justo ahí: se coloca en el centro de la pantalla (encima del producto), en la capa «Detrás» y con profundidad 0. Por eso «añadir y arrastrar» fallaba siempre.
   - Reproducido en Mehr · Cierre (escritorio y móvil): tras el arrastre la selección pasaba a `@product` y la X del elemento no cambiaba.
2. **Espacio «pegado».**
   - Espacio + arrastrar desplaza la vista. Si se soltaba Espacio con el foco fuera del iframe (en los paneles, otra ventana…), el `keyup` no llegaba y `spaceHeld` quedaba en `true`.
   - Desde ese momento, todos los arrastres desplazaban la vista en lugar de mover el elemento, hasta volver a pulsar Espacio. Reproducido: 0 px de movimiento.
3. **Soltar fuera del iframe.**
   - El `pointerup` no llegaba y el gesto seguía activo sin botón: el elemento seguía al cursor hasta el clic siguiente.
   - Lo mismo ocurría con el desplazamiento de la vista.
4. **Error en el móvil al hacer el primer cambio (`DataCloneError`).**
   - Afectaba a las escenas cuyo móvil hereda los elementos y dibuja su propio `mobile.webp` (Karma, Mehr…).
   - El primer cambio en el móvil copia la lista heredada convertida a las coordenadas de la imagen (`ownItems` → `clone`).
   - Esa lista eran objetos nuevos con objetos reactivos dentro (`asset`, `anchor`, `shadow`…). `toRaw` solo limpiaba el primer nivel y `structuredClone` no puede copiar un proxy: el cambio fallaba y ningún arrastre se aplicaba.
   - **Lo introdujo la conversión al fondo móvil propio de la primera revisión de este documento.** Reproducido en Karma · Propiedades · Móvil 360 y Mehr · Propiedades · Móvil 320.
5. **Los tiradores tapaban los elementos pequeños.**
   - En un elemento pequeño (pétalos de unos 20 × 14 px), el tirador de escala (11 px a tamaño de pantalla, más grande con el zoom reducido) cubría su centro.
   - Al pulsar sobre el elemento se escalaba en vez de moverse. Reproducido en Ayurveda · Propiedades (pétalo `petal-far-5`).
6. **Velocidad incorrecta sin «Congelado».**
   - El parallax del cursor se sumaba al arrastre: el elemento avanzaba alrededor de un 10 % más que el puntero (202 px para 183 px).

No había ninguna regresión en la calibración móvil, en la independencia por dispositivo ni en el reordenado de capas. Las coordenadas eran correctas en todos los casos medidos.

### 13.2 Corrección

- **`src/editor/stageHit.ts` (nuevo, puro y probado):**
  - `stagePick`: el elemento seleccionado conserva la pulsación cuando está bajo el puntero, aunque se superponga al producto o a otros elementos.
  - Sin selección bajo el puntero, se mantiene el orden de siempre: decoración delante del producto, después el producto y después la decoración de detrás.
  - `pointInBox`: la prueba de impacto de un elemento girado.
- **`FrameAgent.vue`:**
  - `handleDown` usa `stagePick`.
  - `blur` de la ventana suelta Espacio.
  - Un `pointermove` sin botón termina el arrastre o el desplazamiento de la vista que perdieron su `pointerup`.
  - Al empezar y terminar un gesto se activa y desactiva `devScene.held`.
- **`store.ts`:** `clone` copia los datos sin proxies a cualquier profundidad (`rawDeep`).
- **`FrameAgent.vue`, elementos pequeños:** con menos de 48 px (a tamaño real), el tirador de escala se coloca fuera de la esquina (clase `is-compact`), así que pulsar sobre el elemento siempre lo mueve.
- **`devScene.held` (`sceneComposition.ts`), `usePointerParallax` (opción `held`) y `RitualScene.vue`:**
  - Mientras se mueve un elemento, el parallax del cursor se queda quieto, así que el elemento sigue al puntero 1:1 esté «Congelado» activado o no. Al soltar, el parallax continúa con su suavizado.
  - Solo en desarrollo: en producción `devScene` es `null` y la condición se elimina.
- **Sin cambios:**
  - el bloqueo de elementos (un elemento bloqueado sigue sin moverse);
  - los valores de los elementos nuevos, los fondos, los GLB, las calibraciones, las sombras, la iluminación, las animaciones y las transiciones;
  - las composiciones guardadas (mismo md5 antes y después).

### 13.3 Pruebas

- **`tests/stageMove.test.ts`** (14 pruebas):
  - reglas de `stagePick` y `pointInBox`;
  - `FrameAgent` montado de verdad, con un editor simulado y eventos de puntero, para comprobar:
    - arrastre horizontal y vertical exacto;
    - el seleccionado gana a un elemento más pequeño encima;
    - sin selección, gana el más pequeño;
    - el bloqueado no se mueve hasta desbloquearlo;
    - Espacio soltado fuera;
    - liberación perdida;
    - el parallax retenido durante el gesto.
  - Con el `FrameAgent` anterior fallan 4 de ellas: selección, Espacio, liberación y parallax.
  - Primer movimiento en el móvil que hereda, en Amsterdam, Karma y Mehr · Propiedades, a través del store real:
    - sin error de copia;
    - Escritorio intacto y Tablet sin crear lista propia;
    - antes del arreglo, las 3 fallaban con `DataCloneError`.
- **Batería real con ratón** (Playwright, `.playwright-mcp/stage-suite.js.txt`): borradores en memoria, sin guardar nada.
  - Escenas:
    - **Escritorio:** Mehr · Cierre (1440) y Ayurveda · Propiedades (1920).
    - **Tablet:** Sakura · Propiedades y Hammam · Ingredientes (horizontal).
    - **Móvil:** Mehr · Cierre (390), y Amsterdam (390), Karma (360) y Mehr (320) · Propiedades, con su `mobile.webp` propio.
  - En las 8, todo correcto:
    - arrastre horizontal y vertical: el elemento sigue al cursor con 0,1 px de diferencia, cambian X/Y y se conserva la selección;
    - deshacer y rehacer, y coordenadas manuales;
    - un asset nuevo con profundidad 0, arrastrado nada más añadirlo;
    - sin «Congelado», con profundidad 35;
    - tiradores de rotación y escala, y la tecla G;
    - zoom al 100 % y ajustado × 1,25;
    - elementos delante del producto, en las escenas que los tienen (Ayurveda y Sakura);
    - bloqueado: no se mueve y, al desbloquearlo, sí;
    - los demás dispositivos no cambian.
  - 0 errores en la página y 0 peticiones de escritura.
  - En la última pasada completa, la escena de Karma se cortó por un tiempo de espera de la prueba; repetida sola, pasó entera.
