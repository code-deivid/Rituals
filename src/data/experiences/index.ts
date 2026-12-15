import type { RitualExperience } from '@/types/experience'
import type { RitualId } from '@/types/ritual'
import { amsterdamExperience } from './amsterdam'
import { ayurvedaExperience } from './ayurveda'
import { hammamExperience } from './hammam'
import { jingExperience } from './jing'
import { karmaExperience } from './karma'
import { mehrExperience } from './mehr'
import { sakuraExperience } from './sakura'
import { yozakuraExperience } from './yozakura'

/**
 * Registry of the individual experiences: the eight collections. Every one
 * uses the same component, 3D director and zone engine; only its data file
 * (and its compositions in src/data/scenes/<id>/) differ. A collection without
 * an entry would keep the link to its official page in the carousel. Adding a
 * collection means adding one data file here: no new component or 3D code.
 */
export const experiences: Partial<Record<RitualId, RitualExperience>> = {
  ayurveda: ayurvedaExperience,
  sakura: sakuraExperience,
  yozakura: yozakuraExperience,
  amsterdam: amsterdamExperience,
  mehr: mehrExperience,
  hammam: hammamExperience,
  jing: jingExperience,
  karma: karmaExperience,
}

export function getExperience(id: RitualId): RitualExperience | null {
  return experiences[id] ?? null
}

export function hasExperience(id: RitualId): boolean {
  return id in experiences
}
