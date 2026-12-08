<script setup lang="ts">
import { computed } from 'vue'
import type { CoverRect } from '@/experience/choreography'
import { SLIDE_DEPTH, type ResolvedDecor } from '@/experience/parallax'
import type { ExperienceScene } from '@/types/experience'

/**
 * Decorative layers of a photographic scene (cut-outs with transparency).
 *
 * Laid out in the same cover rectangle as the photograph, in fractions of the
 * picture, so every element keeps its place on the table at any resolution.
 * Each element moves on its own from inherited custom properties (no Vue
 * update per frame, no listener per element):
 * - `--px`, `--py` (fast) and `--pxs`, `--pys` (slow): the damped cursor
 *   (usePointerParallax); each element mixes both by its own `lag`, so
 *   neighbours never move in lockstep;
 * - `--slide`: the scene's slide between zones (the choreography);
 * times its depth and its parallax share per axis. Floating elements also
 * drift slowly (CSS animation, paused by the parent while the scene is out of
 * sight or the tab is hidden — `.is-idle` — and off with reduced motion).
 *
 * Purely decorative: hidden from assistive tech, never catches the pointer.
 */
const props = defineProps<{
  items: readonly ResolvedDecor[]
  rect: CoverRect
  tone?: ExperienceScene['decorTone']
}>()

const frameStyle = computed(() => ({
  left: `${props.rect.left}px`,
  top: `${props.rect.top}px`,
  width: `${props.rect.width}px`,
  height: `${props.rect.height}px`,
}))

function itemStyle(item: ResolvedDecor) {
  const { placement, anchor, drift, shadow } = item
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
    '--depth': item.depth,
    '--kx': item.parallax.x,
    '--ky': item.parallax.y,
    '--lag': item.lag.toFixed(3),
    '--slide-k': SLIDE_DEPTH * Math.min(item.parallax.y, 1),
    '--rotate': `${placement.rotate}deg`,
    '--flip': placement.flip ? -1 : 1,
    '--filter': filters.join(' '),
    ...(drift
      ? {
          '--dx': `${drift.x}px`,
          '--dy': `${drift.y}px`,
          '--dr': `${drift.rotate}deg`,
          '--ds': `${drift.seconds}s`,
          '--dd': `${-drift.phase * drift.seconds}s`,
        }
      : {}),
    ...(shadow
      ? {
          '--sw': shadow.width,
          '--sh': shadow.height,
          '--so': shadow.opacity,
          '--sx': shadow.offsetX,
        }
      : {}),
  }
}
</script>

<template>
  <div class="parallax" :style="frameStyle" aria-hidden="true">
    <div
      v-for="item in items"
      :key="item.id"
      class="decor"
      :class="{ 'is-drifting': item.drift }"
      :data-decor="item.id"
      :style="itemStyle(item)"
    >
      <span v-if="item.shadow" class="decor__shadow" />
      <div class="decor__body">
        <img
          class="decor__image"
          :src="item.src"
          :width="item.width"
          :height="item.height"
          alt=""
          decoding="async"
          draggable="false"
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

// Placed by its anchor, then moved by the cursor and the slide (GPU only).
.decor {
  --mx: calc(var(--px, 0) * (1 - var(--lag)) + var(--pxs, 0) * var(--lag));
  --my: calc(var(--py, 0) * (1 - var(--lag)) + var(--pys, 0) * var(--lag));

  position: absolute;
  transform: translate3d(
    calc(var(--ax) * -100% - var(--mx) * var(--depth) * var(--kx) * 1px),
    calc(
      var(--ay) * -100% - var(--my) * var(--depth) * var(--ky) * 1px + var(--slide, 0) *
        var(--depth) * var(--slide-k) * 1px
    ),
    0
  );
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
}

// Contact shadow on the table, under the base (the light comes from the back
// right: it falls forward and left).
.decor__shadow {
  position: absolute;
  left: calc(var(--ax) * 100% + var(--sx) * 100%);
  top: calc(var(--ay) * 100%);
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

// A slow loop around its place: never in step with the others.
.is-drifting .decor__body {
  animation: decor-drift var(--ds) var(--dd) ease-in-out infinite;
}

@keyframes decor-drift {
  0%,
  100% {
    transform: translate3d(0, 0, 0) rotate(0deg);
  }

  25% {
    transform: translate3d(var(--dx), calc(var(--dy) * 0.45), 0) rotate(var(--dr));
  }

  50% {
    transform: translate3d(calc(var(--dx) * 0.15), var(--dy), 0) rotate(calc(var(--dr) * 0.2));
  }

  75% {
    transform: translate3d(calc(var(--dx) * -0.7), calc(var(--dy) * 0.5), 0)
      rotate(calc(var(--dr) * -0.65));
  }
}

@media (prefers-reduced-motion: reduce) {
  .is-drifting .decor__body {
    animation: none;
  }

  .decor {
    will-change: auto;
  }
}
</style>
