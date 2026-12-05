<script setup lang="ts">
/**
 * Scene 4 — philosophy and wellbeing.
 * PHASE 4: the warm editorial product composition. Copy, the way back to the
 * collections and the independence notice are final.
 */
defineEmits<{ explore: [] }>()
</script>

<template>
  <section class="story" aria-labelledby="story-title">
    <div class="story__text">
      <h2 id="story-title" class="story__title">Lo cotidiano,<br />convertido en ritual</h2>
      <p class="story__body">
        Una ducha por la mañana, unas manos que se cuidan antes de dormir. Los gestos de cada día
        pueden convertirse en momentos que te pertenecen.
      </p>
      <button type="button" class="story__button" @click="$emit('explore')">
        Explorar las colecciones
      </button>
    </div>
    <p class="story__notice">
      Proyecto conceptual independiente. No está afiliado, patrocinado ni respaldado por Rituals
      Cosmetics.
    </p>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.story {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  color: var(--color-ink);
}

.story__text {
  width: min(84vw, 560px);
  text-align: center;
  display: grid;
  justify-items: center;
}

.story__title {
  @include mixins.spaced-title(0.16em);

  font-size: max(24px, calc(40 * var(--u)));
  line-height: 1.15;
}

.story__body {
  margin-top: max(18px, calc(26 * var(--u)));
  font-size: max(15px, calc(17 * var(--u)));
  line-height: 1.65;
  color: var(--color-ink-muted);
  text-wrap: pretty;
}

.story__button {
  margin-top: max(26px, calc(38 * var(--u)));
  min-height: var(--tap-target);
  padding: 0 1.9em;
  border-radius: 999px;
  background: var(--color-ink);
  color: var(--color-ivory);
  font-size: 14px;
  font-weight: 500;
  @include mixins.focus-ring;
}

.story__notice {
  position: absolute;
  left: 50%;
  bottom: max(16px, calc(26 * var(--u)));
  transform: translateX(-50%);
  width: min(90vw, 620px);
  text-align: center;
  font-size: 11px;
  line-height: 1.5;
  color: var(--color-ink-muted);
}
</style>
