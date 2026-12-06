import type { RitualExperience } from '@/types/experience'
import type { RitualId } from '@/types/ritual'
import { ayurvedaExperience } from './ayurveda'

/**
 * Registry of the individual experiences. A collection without an entry keeps
 * the link to its official page in the carousel. Adding a collection means
 * adding one data file here: no new component or 3D code.
 */
export const experiences: Partial<Record<RitualId, RitualExperience>> = {
  ayurveda: ayurvedaExperience,
}

export function getExperience(id: RitualId): RitualExperience | null {
  return experiences[id] ?? null
}

export function hasExperience(id: RitualId): boolean {
  return id in experiences
}
