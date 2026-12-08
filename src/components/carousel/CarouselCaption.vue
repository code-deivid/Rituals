<script setup lang="ts">
import type { Ritual } from '@/types/ritual'

defineProps<{ ritual: Ritual }>()
</script>

<template>
  <div class="carousel-caption" aria-live="polite" aria-atomic="true">
    <Transition name="caption" mode="out-in">
      <div :key="ritual.id" class="carousel-caption__inner">
        <h3 class="carousel-caption__name">
          <span class="visually-hidden">{{ ritual.name }}: </span>
          <span aria-hidden="true">{{ ritual.shortName }}</span>
        </h3>
        <p class="carousel-caption__summary">{{ ritual.summary }}</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.carousel-caption {
  display: grid;
  justify-items: center;
  text-align: center;
  // Reserve two lines so the controls below never jump between collections.
  min-height: calc(max(40px, 58 * var(--u)) + 2.7em);
}

.carousel-caption__inner {
  display: grid;
  justify-items: center;
}

.carousel-caption__name {
  // EB Garamond Regular, upright. It is wider than the italic Cormorant it
  // replaces, so it is set a touch smaller to keep the same footprint.
  font-family: var(--font-collection);
  font-style: normal;
  font-weight: 400;
  font-size: max(34px, calc(54 * var(--u)));
  line-height: 1.05;
  letter-spacing: -0.005em;
  font-kerning: normal;
  // One line, even for "Amsterdam Collection": it may run past the 560 px
  // details column on large screens (centred), never past the screen.
  white-space: nowrap;
  color: var(--color-ivory);
}

.carousel-caption__summary {
  margin-top: max(8px, calc(12 * var(--u)));
  max-width: 34ch;
  font-family: var(--font-serif);
  font-size: max(18px, calc(23 * var(--u)));
  line-height: 1.3;
  color: var(--color-ivory-muted);
  text-wrap: balance;
}

.caption-leave-active {
  transition:
    opacity 0.26s var(--ease-fade),
    transform 0.3s var(--ease-fade),
    filter 0.26s var(--ease-fade);
}

.caption-leave-to {
  opacity: 0;
  transform: translateY(-6px);
  filter: blur(4px);
}

.caption-enter-active {
  transition:
    opacity 0.55s var(--ease-fade) 0.1s,
    transform 0.75s var(--ease-surface) 0.1s,
    filter 0.55s var(--ease-fade) 0.1s;
}

.caption-enter-from {
  opacity: 0;
  transform: translateY(10px);
  filter: blur(6px);
}

@media (prefers-reduced-motion: reduce) {
  .caption-leave-active,
  .caption-enter-active {
    transition: opacity 0.18s linear;
  }

  .caption-leave-to,
  .caption-enter-from {
    transform: none;
    filter: none;
  }
}
</style>
