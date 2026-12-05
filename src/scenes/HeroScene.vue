<script setup lang="ts">
/**
 * Scene 1 — cinematic hero.
 * PHASE 3: the shared 3D product, its suspended motion and the logo layering
 * arrive in phase 3. This version already carries the final copy and structure.
 */
defineEmits<{ continue: [] }>()
</script>

<template>
  <section class="hero" aria-labelledby="hero-title">
    <p class="hero__brand" aria-hidden="true">RITUALS...</p>
    <h1 id="hero-title" class="hero__title">Pequeños momentos.<br />Grandes rituales.</h1>
    <button type="button" class="hero__hint" @click="$emit('continue')">
      Desliza para descubrir
    </button>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.hero {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  text-align: center;
  color: var(--color-ink);
}

.hero__brand {
  font-family: var(--font-sans);
  font-size: max(12px, calc(14 * var(--u)));
  letter-spacing: 0.42em;
  padding-left: 0.42em;
}

.hero__title {
  margin-top: max(20px, calc(32 * var(--u)));
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: max(38px, calc(76 * var(--u)));
  line-height: 1.04;
}

.hero__hint {
  position: absolute;
  bottom: max(20px, calc(32 * var(--u)));
  left: 50%;
  transform: translateX(-50%);
  min-height: 44px;
  padding: 0 12px;
  font-size: 11px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--color-ink-muted);
  @include mixins.focus-ring;
}
</style>
