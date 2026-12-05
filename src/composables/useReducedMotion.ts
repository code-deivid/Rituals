import { onBeforeUnmount, readonly, ref, type Ref } from 'vue'

/**
 * Tracks `prefers-reduced-motion`. `?motion=reduce` forces it, which is handy
 * for testing.
 */
export function useReducedMotion(): Readonly<Ref<boolean>> {
  const forced = new URLSearchParams(window.location.search).get('motion') === 'reduce'
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  const reduced = ref(forced || query.matches)

  const update = (event: MediaQueryListEvent) => {
    reduced.value = forced || event.matches
  }
  query.addEventListener('change', update)
  onBeforeUnmount(() => {
    query.removeEventListener('change', update)
  })

  return readonly(reduced)
}
