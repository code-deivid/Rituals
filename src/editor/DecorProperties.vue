<script setup lang="ts">
/** DEVELOPMENT TOOL — properties of the selected decor element (Scene Editor). */
import { computed } from 'vue'
import type { CompositionWarning } from '@/experience/compositionAdvice'
import type { DecorItem } from '@/experience/compositionSchema'
import { LIMITS } from '@/experience/compositionSchema'
import NumberField from './NumberField.vue'
import { defaultDrift, defaultShadow, duplicate, remove, round, update } from './store'

const props = withDefaults(
  defineProps<{ item: DecorItem; notes?: readonly CompositionWarning[] }>(),
  { notes: () => [] },
)
const item = computed(() => props.item)

/** Depth bands of the brief, shown next to the Z slider. */
function plane(depth: number) {
  if (depth < 5) return 'pared'
  if (depth <= 15) return 'lejano'
  if (depth <= 40) return 'intermedio'
  if (depth <= 80) return 'cercano'
  return 'primer plano'
}

function set(patch: Partial<DecorItem>, key?: string) {
  update(props.item.id, patch, key)
}

const fileName = (src: string) =>
  src
    .split('/')
    .pop()
    ?.replace(/\.webp$/, '') ?? src
</script>

<template>
  <section class="panel__section props" data-editor="properties">
    <h2>Propiedades</h2>
    <p v-for="note in notes" :key="note.message" class="advice" data-editor="item-advice">
      Aviso (no bloquea): {{ note.message }}
    </p>
    <label class="row">
      <span>Nombre</span>
      <input
        :value="item.name"
        data-editor="name"
        @change="set({ name: ($event.target as HTMLInputElement).value.trim() || item.name })"
      />
    </label>
    <p class="panel__note">
      <code>{{ item.id }}</code> · {{ fileName(item.asset.src) }}
    </p>

    <h3>Transformación</h3>
    <NumberField
      label="Posición X"
      :value="item.x"
      :min="LIMITS.position[0]"
      :max="LIMITS.position[1]"
      :step="0.001"
      :disabled="item.locked"
      @update="set({ x: round($event) })"
    />
    <NumberField
      label="Posición Y"
      :value="item.y"
      :min="LIMITS.position[0]"
      :max="LIMITS.position[1]"
      :step="0.001"
      :disabled="item.locked"
      @update="set({ y: round($event) })"
    />
    <NumberField
      label="Escala"
      hint="ancho / foto"
      :value="item.size"
      :min="LIMITS.size[0]"
      :max="0.4"
      :step="0.001"
      :scale="100"
      unit="%"
      :disabled="item.locked"
      @update="set({ size: round($event) })"
    />
    <NumberField
      label="Rotación"
      :value="item.rotate"
      :min="-180"
      :max="180"
      :step="0.5"
      unit="°"
      :disabled="item.locked"
      @update="set({ rotate: round($event, 1) })"
    />
    <label class="row">
      <span>Voltear</span>
      <input
        type="checkbox"
        :checked="item.flip"
        :disabled="item.locked"
        @change="set({ flip: ($event.target as HTMLInputElement).checked })"
      />
    </label>
    <NumberField
      label="Ancla X"
      :value="item.anchor.x"
      :min="0"
      :max="1"
      :step="0.01"
      :disabled="item.locked"
      @update="set({ anchor: { ...item.anchor, x: round($event, 3) } }, `${item.id}:anchor`)"
    />
    <NumberField
      label="Ancla Y"
      :value="item.anchor.y"
      :min="0"
      :max="1"
      :step="0.01"
      :disabled="item.locked"
      @update="set({ anchor: { ...item.anchor, y: round($event, 3) } }, `${item.id}:anchor`)"
    />
    <p class="row row--buttons">
      <button type="button" :disabled="item.locked" @click="set({ anchor: { x: 0.5, y: 0.5 } })">
        Ancla al centro
      </button>
      <button type="button" :disabled="item.locked" @click="set({ anchor: { x: 0.5, y: 0.96 } })">
        Ancla a la base
      </button>
    </p>

    <h3>Profundidad y parallax</h3>
    <NumberField
      label="Profundidad Z"
      :hint="plane(item.depth)"
      :value="item.depth"
      :min="0"
      :max="150"
      :step="1"
      unit="px"
      :disabled="item.locked"
      @update="set({ depth: Math.round($event) })"
    />
    <NumberField
      label="Parallax X"
      :value="item.parallax.x"
      :min="0"
      :max="2"
      :step="0.05"
      :scale="100"
      unit="%"
      :disabled="item.locked"
      @update="
        set({ parallax: { ...item.parallax, x: round($event, 2) } }, `${item.id}:parallax-x`)
      "
    />
    <NumberField
      label="Parallax Y"
      :value="item.parallax.y"
      :min="0"
      :max="2"
      :step="0.05"
      :scale="100"
      unit="%"
      :disabled="item.locked"
      @update="
        set({ parallax: { ...item.parallax, y: round($event, 2) } }, `${item.id}:parallax-y`)
      "
    />
    <label class="row">
      <span>Plano</span>
      <select
        :value="item.layer"
        :disabled="item.locked"
        data-editor="layer"
        @change="set({ layer: ($event.target as HTMLSelectElement).value as DecorItem['layer'] })"
      >
        <option value="back">Detrás del producto</option>
        <option value="front">Delante del producto</option>
      </select>
    </label>
    <NumberField
      label="Orden"
      hint="dentro del plano"
      :value="item.order"
      :min="-50"
      :max="200"
      :step="1"
      :disabled="item.locked"
      @update="set({ order: Math.round($event) })"
    />

    <h3>Aspecto</h3>
    <NumberField
      label="Opacidad"
      :value="item.opacity"
      :min="0"
      :max="1"
      :step="0.01"
      :scale="100"
      unit="%"
      :disabled="item.locked"
      @update="set({ opacity: round($event, 2) })"
    />
    <NumberField
      label="Desenfoque"
      :hint="item.blur > 0 ? 'usar con moderación' : ''"
      :value="item.blur"
      :min="0"
      :max="6"
      :step="0.1"
      unit="px"
      :disabled="item.locked"
      @update="set({ blur: round($event, 1) })"
    />
    <NumberField
      label="Luz"
      :value="item.light"
      :min="0.4"
      :max="1.6"
      :step="0.01"
      :disabled="item.locked"
      @update="set({ light: round($event, 2) })"
    />

    <h3>
      <label>
        <input
          type="checkbox"
          :checked="item.shadow !== null"
          :disabled="item.locked"
          @change="
            set({
              shadow: ($event.target as HTMLInputElement).checked ? defaultShadow() : null,
            })
          "
        />
        Sombra de contacto
      </label>
    </h3>
    <template v-if="item.shadow">
      <NumberField
        label="Ancho"
        :value="item.shadow.width"
        :min="0"
        :max="2"
        :disabled="item.locked"
        @update="set({ shadow: { ...item.shadow!, width: round($event, 2) } }, `${item.id}:sw`)"
      />
      <NumberField
        label="Alto"
        :value="item.shadow.height"
        :min="0"
        :max="1"
        :disabled="item.locked"
        @update="set({ shadow: { ...item.shadow!, height: round($event, 2) } }, `${item.id}:sh`)"
      />
      <NumberField
        label="Intensidad"
        :value="item.shadow.opacity"
        :min="0"
        :max="1"
        :disabled="item.locked"
        @update="set({ shadow: { ...item.shadow!, opacity: round($event, 2) } }, `${item.id}:so`)"
      />
      <NumberField
        label="Desplazamiento X"
        hint="+ derecha · − izquierda"
        :value="item.shadow.offsetX"
        :min="-0.5"
        :max="0.5"
        :disabled="item.locked"
        @update="set({ shadow: { ...item.shadow!, offsetX: round($event, 2) } }, `${item.id}:sx`)"
      />
      <NumberField
        label="Desplazamiento Y"
        hint="+ abajo · − arriba"
        :value="item.shadow.offsetY ?? 0"
        :min="-0.5"
        :max="0.5"
        :disabled="item.locked"
        @update="set({ shadow: { ...item.shadow!, offsetY: round($event, 2) } }, `${item.id}:sy`)"
      />
    </template>

    <h3>
      <label>
        <input
          type="checkbox"
          :checked="item.drift !== null"
          :disabled="item.locked"
          data-editor="drift"
          @change="
            set({
              drift: ($event.target as HTMLInputElement).checked ? defaultDrift(item.id) : null,
            })
          "
        />
        Animación ambiental
      </label>
    </h3>
    <template v-if="item.drift">
      <NumberField
        label="Oscilación X"
        :value="item.drift.x"
        :min="-30"
        :max="30"
        :step="0.5"
        unit="px"
        :disabled="item.locked"
        @update="set({ drift: { ...item.drift!, x: round($event, 1) } }, `${item.id}:dx`)"
      />
      <NumberField
        label="Oscilación Y"
        :value="item.drift.y"
        :min="-30"
        :max="30"
        :step="0.5"
        unit="px"
        :disabled="item.locked"
        @update="set({ drift: { ...item.drift!, y: round($event, 1) } }, `${item.id}:dy`)"
      />
      <NumberField
        label="Giro"
        :value="item.drift.rotate"
        :min="-30"
        :max="30"
        :step="0.5"
        unit="°"
        :disabled="item.locked"
        @update="set({ drift: { ...item.drift!, rotate: round($event, 1) } }, `${item.id}:dr`)"
      />
      <NumberField
        label="Duración"
        :value="item.drift.seconds"
        :min="LIMITS.driftSeconds[0]"
        :max="40"
        :step="0.5"
        unit="s"
        :disabled="item.locked"
        @update="set({ drift: { ...item.drift!, seconds: round($event, 1) } }, `${item.id}:ds`)"
      />
      <NumberField
        label="Fase"
        :value="item.drift.phase"
        :min="0"
        :max="1"
        :disabled="item.locked"
        @update="set({ drift: { ...item.drift!, phase: round($event, 2) } }, `${item.id}:dp`)"
      />
    </template>

    <h3>Estado</h3>
    <label class="row">
      <span>Visible</span>
      <input
        type="checkbox"
        :checked="item.visible"
        @change="set({ visible: ($event.target as HTMLInputElement).checked })"
      />
    </label>
    <label class="row">
      <span>Bloqueado</span>
      <input
        type="checkbox"
        :checked="item.locked"
        data-editor="locked"
        @change="set({ locked: ($event.target as HTMLInputElement).checked })"
      />
    </label>
    <p class="row row--buttons">
      <button type="button" data-editor="duplicate" @click="duplicate()">Duplicar (Ctrl+D)</button>
      <button
        type="button"
        class="is-danger"
        data-editor="delete"
        :disabled="item.locked"
        @click="remove()"
      >
        Eliminar (Supr)
      </button>
    </p>
  </section>
</template>
