<script setup lang="ts">
import type { SceneId } from '@/utils/sceneMachine'

defineProps<{ scene: SceneId; tone: 'light' | 'dark' }>()
defineEmits<{ navigate: [scene: SceneId] }>()

const links: { scene: SceneId; label: string }[] = [
  { scene: 'hero', label: 'Inicio' },
  { scene: 'ingredients', label: 'Ingredientes' },
  { scene: 'collections', label: 'Colecciones' },
  { scene: 'story', label: 'Filosofía' },
]
</script>

<template>
  <header class="site-header" :data-tone="tone">
    <button type="button" class="site-header__brand" @click="$emit('navigate', 'hero')">
      RITUALS<span aria-hidden="true">...</span>
      <span class="visually-hidden">: volver al inicio</span>
    </button>
    <nav class="site-header__nav" aria-label="Escenas">
      <ol>
        <li v-for="(link, index) in links" :key="link.scene">
          <button
            type="button"
            :aria-current="link.scene === scene ? 'step' : undefined"
            @click="$emit('navigate', link.scene)"
          >
            <span class="site-header__number" aria-hidden="true">0{{ index + 1 }}</span>
            <span class="site-header__label">{{ link.label }}</span>
          </button>
        </li>
      </ol>
    </nav>
  </header>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.site-header {
  position: absolute;
  inset: 0 0 auto;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: max(14px, calc(26 * var(--u))) max(16px, calc(40 * var(--u)));
  color: var(--color-ink);
  font-family: var(--font-sans);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  transition: color var(--scene-duration) var(--ease-surface);

  &[data-tone='light'] {
    color: var(--color-ivory);
  }

  button {
    min-height: 44px;
    @include mixins.focus-ring;
  }
}

.site-header__brand {
  font-weight: 500;
  letter-spacing: 0.32em;
}

.site-header__nav ol {
  display: flex;
  gap: max(8px, calc(26 * var(--u)));
  list-style: none;
}

.site-header__nav button {
  display: flex;
  align-items: center;
  gap: 0.7em;
  padding: 0 4px;
  opacity: 0.5;
  transition: opacity 0.4s var(--ease-fade);

  &[aria-current] {
    opacity: 1;
  }

  @media (hover: hover) {
    &:hover {
      opacity: 1;
    }
  }
}

.site-header__number {
  font-variant-numeric: tabular-nums;
}

// Labels only where they cannot meet the centred scene titles.
@media (max-width: 1599px) {
  .site-header__label {
    @include mixins.visually-hidden;
  }

  .site-header__nav ol {
    gap: 0;
  }

  .site-header__nav button {
    min-width: 36px;
    justify-content: center;
  }
}
</style>
