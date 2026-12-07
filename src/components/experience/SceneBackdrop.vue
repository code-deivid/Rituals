<script setup lang="ts">
import { computed } from 'vue'
import type { CoverRect, SceneAnchor } from '@/experience/choreography'
import type { ExperienceScene, SceneFraming, SceneImage } from '@/types/experience'

/**
 * Background of the final scene, drawn behind the WebGL canvas.
 *
 * It is laid out with the same cover rectangle (`coverRect`) that places the
 * product on the pedestal, so picture and product line up at every resolution.
 *
 * - With a photograph (`image`), the photograph is shown. It contains the
 *   empty pedestal; the 3D product stands on it.
 * - Without one, a provisional set is drawn in CSS: a dark warm wall, a soft
 *   beam of light, the table line and a vignette. The pedestal is then drawn in
 *   3D (ScenePedestal). No file is requested.
 * - Without WebGL (`drawPedestal`), the provisional pedestal is drawn here in
 *   CSS, under the fallback silhouette.
 *
 * The contact shadow is drawn here too, over the picture and under the
 * product: an occlusion line where the base meets the surface and a soft cast
 * shadow away from the light, both flattened with the perspective of the
 * pedestal's top (`surfaceRatio`). It appears with `--contact` (0–1), set by
 * the choreography as the product lands.
 */
const props = defineProps<{
  scene: ExperienceScene
  image: SceneImage | null
  framing: SceneFraming
  rect: CoverRect
  drawPedestal?: boolean
  anchor: SceneAnchor
  productWidth: number
}>()

const shadowStyles = computed(() => {
  const { anchor, productWidth: width } = props
  const ratio = props.framing.surfaceRatio
  const { opacity, size, offsetX, offsetZ } = props.scene.shadow
  // Centre of the product's footprint on the surface.
  const footY = anchor.y - (width / 2) * ratio
  const box = (x: number, y: number, w: number, h: number) => ({
    left: `${(x - w / 2).toFixed(1)}px`,
    top: `${(y - h / 2).toFixed(1)}px`,
    width: `${w.toFixed(1)}px`,
    height: `${h.toFixed(1)}px`,
  })
  const castWidth = width * size
  return {
    occlusion: {
      ...box(anchor.x, footY, width * 1.04, Math.max(width * ratio * 1.25, 6)),
      '--strength': Math.min(opacity * 1.2, 1),
    },
    cast: {
      ...box(
        anchor.x + offsetX * width,
        footY + offsetZ * width * ratio,
        castWidth,
        Math.max(castWidth * ratio * 1.2, 10),
      ),
      '--strength': opacity,
    },
  }
})

const frameStyle = computed(() => ({
  left: `${props.rect.left}px`,
  top: `${props.rect.top}px`,
  width: `${props.rect.width}px`,
  height: `${props.rect.height}px`,
  '--horizon': `${props.framing.horizon * 100}%`,
  '--contact-x': `${props.framing.contactX * 100}%`,
  '--contact-y': `${props.framing.contactY * 100}%`,
  '--wall': props.scene.provisional.wall,
  '--wall-light': props.scene.provisional.wallLight,
  '--table': props.scene.provisional.table,
  '--beam': props.scene.provisional.beam,
  '--wood': props.scene.provisional.wood,
  '--pedestal-width': `${props.framing.pedestalWidth * 100}%`,
}))
</script>

<template>
  <div class="backdrop__frame" :style="frameStyle">
    <img
      v-if="image"
      class="backdrop__photo"
      :src="image.src"
      :srcset="image.srcset"
      :width="image.width"
      :height="image.height"
      alt=""
      decoding="async"
    />
    <template v-else>
      <div class="backdrop__wall" />
      <div class="backdrop__beam" />
      <div class="backdrop__table" />
      <div class="backdrop__vignette" />
    </template>
    <div v-if="drawPedestal && !image" class="backdrop__pedestal" />
  </div>
  <div class="backdrop__shadow backdrop__shadow--cast" :style="shadowStyles.cast" />
  <div class="backdrop__shadow backdrop__shadow--occlusion" :style="shadowStyles.occlusion" />
</template>

<style scoped lang="scss">
.backdrop__frame {
  position: absolute;
  overflow: hidden;
}

.backdrop__photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

// ---------- Contact shadow ----------

.backdrop__shadow {
  position: absolute;
  opacity: var(--contact, 0);
  mix-blend-mode: multiply;
}

.backdrop__shadow--cast {
  background: radial-gradient(
    closest-side,
    rgb(0 0 0 / calc(var(--strength) * 100%)) 0%,
    rgb(0 0 0 / calc(var(--strength) * 55%)) 45%,
    transparent 100%
  );
  filter: blur(6px);
}

// Where the base meets the wood: dense and tight, mostly hidden by the jar.
.backdrop__shadow--occlusion {
  background: radial-gradient(
    closest-side,
    rgb(0 0 0 / calc(var(--strength) * 100%)) 72%,
    transparent 100%
  );
  filter: blur(1.5px);
}

// ---------- Provisional set ----------

.backdrop__wall {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(
      ellipse 60% 55% at var(--contact-x) 46%,
      color-mix(in srgb, var(--wall-light) 70%, transparent) 0%,
      transparent 70%
    ),
    linear-gradient(
      to bottom,
      var(--wall) 0%,
      color-mix(in srgb, var(--wall-light) 45%, var(--wall)) 100%
    );
}

// A soft beam of light falling from the upper right onto the table.
.backdrop__beam {
  position: absolute;
  left: 52%;
  top: -10%;
  width: 22%;
  height: 120%;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    color-mix(in srgb, var(--beam) 16%, transparent) 45%,
    color-mix(in srgb, var(--beam) 6%, transparent) 85%,
    transparent 100%
  );
  filter: blur(28px);
  transform: rotate(28deg);
  transform-origin: top center;
  mix-blend-mode: screen;
}

.backdrop__table {
  position: absolute;
  inset: var(--horizon) 0 0;
  background:
    radial-gradient(
      ellipse 45% 40% at var(--contact-x) 18%,
      color-mix(in srgb, var(--beam) 22%, transparent) 0%,
      transparent 75%
    ),
    linear-gradient(
      to bottom,
      color-mix(in srgb, var(--table) 100%, #fff 6%) 0%,
      var(--table) 30%,
      color-mix(in srgb, var(--table) 55%, #000) 100%
    );
  box-shadow: 0 -1px 0 color-mix(in srgb, var(--beam) 18%, transparent);
}

// Without WebGL: a flat wooden disc whose top centre is the contact point.
.backdrop__pedestal {
  position: absolute;
  left: var(--contact-x);
  top: var(--contact-y);
  width: var(--pedestal-width);
  aspect-ratio: 1 / 0.36;
  translate: -50% -14%;
  border-radius: 50% / 40%;
  background:
    radial-gradient(
      ellipse 50% 38% at 50% 14%,
      color-mix(in srgb, var(--wood) 80%, #fff 12%) 0 98%,
      transparent 100%
    ),
    linear-gradient(to bottom, var(--wood), color-mix(in srgb, var(--wood) 50%, #000));
  box-shadow: 0 18px 40px rgb(0 0 0 / 45%);
}

.backdrop__vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 85% 80% at 50% 55%, transparent 55%, rgb(0 0 0 / 55%) 100%);
}
</style>
