<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { useSceneMotionLayer } from '@/composables/useSceneMotion'
import type { CoverRect } from '@/experience/choreography'
import { DEFAULT_SHADOW_COLOR } from '@/experience/compositionSchema'
import { srcsetOf } from '@/experience/imageSizes'
import type { ResolvedDecor } from '@/experience/parallax'
import type { ExperienceScene } from '@/types/experience'

/**
 * Decorative layers of a photographic scene (cut-outs with transparency).
 *
 * Laid out in the same cover rectangle as the photograph, in fractions of the
 * picture, so every element keeps its place on the table at any resolution.
 * Each element is placed by its anchor here (CSS `translate`) and moved by the
 * experience's motion engine (experience/sceneMotion.ts, no Vue update per
 * frame): the damped cursor and the scene's slide between zones, times its
 * depth and its parallax share per axis, in its own `transform`. Floating
 * elements also drift slowly (a Web Animation on `.decor__body`, paused while
 * the scene is out of sight or the tab is hidden, off with reduced motion).
 *
 * The cut-outs of later zones download at low priority: the first zone's
 * photograph and decor come first. The ritual may hold them back altogether
 * (`load` false) until the zones before are ready (Phase 4.5): the elements
 * stay in place, only their pictures wait.
 *
 * Each cut-out offers its smaller copies (experience/imageSizes.ts) with the
 * width it is drawn at (`sizes`): the browser picks the smallest file with
 * the pixels this screen draws. `ready` is emitted once every picture is
 * decoded (or failed), so the zone is never shown while they still pop in.
 *
 * Purely decorative: hidden from assistive tech, never catches the pointer.
 */
const props = withDefaults(
  defineProps<{
    items: readonly ResolvedDecor[]
    rect: CoverRect
    tone?: ExperienceScene['decorTone']
    /** Index of the zone the layer belongs to (its slide and its visibility). */
    zone: number
    /** Whether the pictures may be requested now. Absent: at once. */
    load?: boolean
  }>(),
  { load: true, tone: undefined },
)

const emit = defineEmits<{
  /** Every picture of the layer is decoded (or failed). */
  ready: []
}>()

const root = useTemplateRef<HTMLElement>('root')
useSceneMotionLayer({ zone: () => props.zone, items: () => props.items, root: () => root.value })

const frameStyle = computed(() => ({
  left: `${props.rect.left}px`,
  top: `${props.rect.top}px`,
  width: `${props.rect.width}px`,
  height: `${props.rect.height}px`,
}))

/** A shadow with its own colour or softness (Scene Editor). */
function customShadow(item: ResolvedDecor) {
  const shadow = item.shadow
  return Boolean(shadow && (shadow.color !== DEFAULT_SHADOW_COLOR || shadow.blur > 0))
}

/** Smaller copies of each cut-out, for the width it is drawn at. */
function itemSources(item: ResolvedDecor) {
  const srcset = srcsetOf([item])
  return srcset
    ? {
        srcset,
        sizes: `${String(Math.max(1, Math.ceil(item.placement.width * props.rect.width)))}px`,
      }
    : {}
}

const loading = computed(() => props.load)

// --- Readiness: every picture decoded (decode() keeps it off the main thread). ---
let generation = 0
async function checkReady() {
  const run = ++generation
  await nextTick()
  const images = [...(root.value?.querySelectorAll<HTMLImageElement>('img.decor__image') ?? [])]
  await Promise.all(
    images.map(async (image) => {
      if (!image.complete) {
        await new Promise<void>((resolve) => {
          image.addEventListener(
            'load',
            () => {
              resolve()
            },
            { once: true },
          )
          image.addEventListener(
            'error',
            () => {
              resolve()
            },
            { once: true },
          )
        })
      }
      if (image.naturalWidth > 0) await image.decode().catch(() => undefined)
    }),
  )
  if (run === generation) emit('ready')
}
watch(
  () => (loading.value ? props.items.map((item) => item.src).join('|') : null),
  (key) => {
    if (key !== null) void checkReady()
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  generation++
})

/**
 * A cut-out that arrives after its zone is on screen (a move that could not
 * wait for it) fades in instead of popping in (Phase 4.5.1). One already in
 * the cache shows at once: its load event fires before the zone is seen.
 */
function showLoaded(event: Event) {
  ;(event.target as HTMLElement).classList.add('is-loaded')
}

function itemStyle(item: ResolvedDecor) {
  const { placement, anchor, shadow } = item
  const tone = props.tone ?? { brightness: 1, saturate: 1, warmth: 0 }
  const filters = [
    `brightness(${(tone.brightness * item.light).toFixed(3)})`,
    `saturate(${tone.saturate})`,
    `sepia(${tone.warmth})`,
  ]
  if (item.blur > 0) filters.push(`blur(${item.blur}px)`)
  return {
    left: `${placement.x * 100}%`,
    top: `${placement.y * 100}%`,
    width: `${placement.width * 100}%`,
    aspectRatio: `${item.width} / ${item.height}`,
    zIndex: item.order,
    opacity: item.opacity === 1 ? undefined : item.opacity,
    '--ax': anchor.x,
    '--ay': anchor.y,
    '--rotate': `${placement.rotate}deg`,
    '--flip': placement.flip ? -1 : 1,
    '--filter': filters.join(' '),
    ...(shadow
      ? {
          '--sw': shadow.width,
          '--sh': shadow.height,
          '--so': shadow.opacity,
          '--sx': shadow.offsetX,
          '--sy': shadow.offsetY,
          // Colour and softness only when set: older shadows keep their exact gradient.
          ...(customShadow(item)
            ? { '--sc': shadow.color, '--sm': `${(55 - 35 * shadow.blur).toFixed(1)}%` }
            : {}),
        }
      : {}),
  }
}
</script>

<template>
  <div ref="root" class="parallax" :style="frameStyle" aria-hidden="true">
    <div
      v-for="item in items"
      :key="item.id"
      class="decor"
      :class="{ 'is-drifting': item.drift }"
      :data-decor="item.id"
      :style="itemStyle(item)"
    >
      <span
        v-if="item.shadow"
        class="decor__shadow"
        :class="{ 'decor__shadow--custom': customShadow(item) }"
      />
      <div class="decor__body">
        <img
          v-if="loading"
          class="decor__image"
          v-bind="itemSources(item)"
          :src="item.src"
          :width="item.width"
          :height="item.height"
          alt=""
          decoding="async"
          :fetchpriority="zone === 0 ? undefined : 'low'"
          draggable="false"
          @load="showLoaded"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.parallax {
  position: absolute;
  pointer-events: none;
  user-select: none;
}

// Placed by its anchor (`translate`); the motion engine adds the cursor and the
// slide in `transform`, element by element (GPU only). Written only for the
// elements that move: the rest keep this default.
.decor {
  position: absolute;
  translate: calc(var(--ax) * -100%) calc(var(--ay) * -100%);
  transform: translate3d(0, 0, 0);
  will-change: transform;
}

.decor__body,
.decor__image {
  display: block;
  width: 100%;
  height: 100%;
}

.decor__image {
  transform: rotate(var(--rotate)) scaleX(var(--flip));
  filter: var(--filter);
  opacity: 0;
  transition: opacity 0.4s var(--ease-fade);

  &.is-loaded {
    opacity: 1;
  }
}

// Contact shadow on the table, under the base, shifted away from the light:
// `--sx` in fractions of the element's width (+ right), `--sy` of its height
// (+ down). Both move with the element (parallax, slide): they are offsets
// from its anchor, independent of where the element is placed.
.decor__shadow {
  position: absolute;
  left: calc(var(--ax) * 100% + var(--sx) * 100%);
  top: calc(var(--ay) * 100% + var(--sy, 0) * 100%);
  width: calc(var(--sw) * 100%);
  aspect-ratio: calc(var(--sw) / var(--sh));
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgb(28 8 3 / calc(var(--so) * 100%)),
    rgb(28 8 3 / calc(var(--so) * 45%)) 55%,
    transparent
  );
  mix-blend-mode: multiply;
}

// Own colour (`--sc`) and softness (`--sm`: where the falloff starts).
.decor__shadow--custom {
  background: radial-gradient(
    closest-side,
    color-mix(in srgb, var(--sc) calc(var(--so) * 100%), transparent),
    color-mix(in srgb, var(--sc) calc(var(--so) * 45%), transparent) var(--sm),
    transparent
  );
}

@media (prefers-reduced-motion: reduce) {
  .decor {
    will-change: auto;
  }
}
</style>
