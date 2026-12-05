<script setup lang="ts">
/**
 * Scene 2 — ingredient discovery.
 * PHASE 3: the enlarged, tilted product with its lid animation and the cut-out
 * ingredients around it. The data (verified ingredients) is already in
 * src/data/rituals.ts.
 */
import { getRitualAt, getRitualIndex, INITIAL_RITUAL_ID } from '@/data/rituals'

const ritual = getRitualAt(getRitualIndex(INITIAL_RITUAL_ID))
</script>

<template>
  <section class="ingredients" aria-labelledby="ingredients-title">
    <h2 id="ingredients-title" class="ingredients__title">{{ ritual.shortName }}</h2>
    <ul class="ingredients__list">
      <li v-for="ingredient in ritual.ingredients" :key="ingredient.name">
        <h3>{{ ingredient.name }}</h3>
        <p>{{ ingredient.note }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.ingredients {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: max(28px, calc(48 * var(--u)));
  text-align: center;
  color: var(--color-ink);
}

.ingredients__title {
  @include mixins.spaced-title(0.24em);

  font-size: max(20px, calc(34 * var(--u)));
}

.ingredients__list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: max(28px, calc(96 * var(--u)));
  list-style: none;

  h3 {
    font-family: var(--font-serif);
    font-style: italic;
    font-weight: 500;
    font-size: max(24px, calc(34 * var(--u)));
  }

  p {
    margin-top: 6px;
    max-width: 24ch;
    font-size: max(14px, calc(15 * var(--u)));
    line-height: 1.5;
    color: var(--color-ink-muted);
  }
}
</style>
