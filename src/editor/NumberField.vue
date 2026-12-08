<script setup lang="ts">
/** DEVELOPMENT TOOL — a slider and a number box bound to one value. */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    value: number
    min: number
    max: number
    step?: number
    /** Shown values are multiplied by this (e.g. 100 for %). */
    scale?: number
    unit?: string
    disabled?: boolean
    hint?: string
  }>(),
  { step: 0.01, scale: 1, unit: '', disabled: false, hint: '' },
)
const emit = defineEmits<{ update: [value: number] }>()

const shown = computed(() => Math.round(props.value * props.scale * 1000) / 1000)

function read(event: Event) {
  const raw = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(raw)) return
  const value = Math.min(Math.max(raw / props.scale, props.min), props.max)
  emit('update', value)
}
</script>

<template>
  <label class="field" :class="{ 'is-disabled': disabled }">
    <span class="field__label">
      {{ label }}
      <small v-if="hint">{{ hint }}</small>
    </span>
    <input
      class="field__range"
      type="range"
      :min="min * scale"
      :max="max * scale"
      :step="step * scale"
      :value="shown"
      :disabled="disabled"
      :aria-label="label"
      @input="read"
    />
    <span class="field__number">
      <input
        type="number"
        :min="min * scale"
        :max="max * scale"
        :step="step * scale"
        :value="shown"
        :disabled="disabled"
        :aria-label="`${label} (valor)`"
        @change="read"
      />
      <span v-if="unit">{{ unit }}</span>
    </span>
  </label>
</template>

<style scoped>
.field {
  display: grid;
  grid-template-columns: 92px 1fr 72px;
  gap: 6px;
  align-items: center;
  min-height: 24px;
}

.field.is-disabled {
  opacity: 0.45;
}

.field__label {
  display: grid;
  color: #c8c8c8;
  line-height: 1.15;
}

.field__label small {
  color: #8d8d8d;
  font-size: 10px;
}

.field__range {
  width: 100%;
  accent-color: #ff9f1c;
}

.field__number {
  display: flex;
  gap: 3px;
  align-items: center;
  color: #8d8d8d;
}

.field__number input {
  width: 100%;
  min-width: 0;
  padding: 2px 4px;
  border: 1px solid #1a1a1a;
  border-radius: 3px;
  background: #1f1f1f;
  color: #e8e8e8;
  font: inherit;
  font-variant-numeric: tabular-nums;
}
</style>
