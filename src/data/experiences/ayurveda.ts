import type { RitualExperience } from '@/types/experience'

const TURN = Math.PI * 2

/**
 * The Ritual of Ayurveda — first individual experience (proof of concept).
 *
 * Texts, checked on 6 December 2026:
 * - the collection page: "Encuentra el equilibrio" and "Inspirada en la
 *   sabiduría ancestral del ayurveda, esta colección te ayuda a encontrar la
 *   armonía a través de la limpieza suave y la nutrición profunda de tu piel";
 * - the product page: the hydrating "aceite de almendra dulce" and the
 *   "delicado aroma de la rosa de la India";
 * - the ingredient notes already stored in rituals.ts (verified 5 Dec 2026).
 *
 * The ingredient visuals are provisional atmospheres until the final assets
 * exist (see ASSETS.md, section 6).
 */
export const ayurvedaExperience: RitualExperience = {
  ritualId: 'ayurveda',
  accent: '#E7C27F',
  lighting: {
    accent: '#FF3B2F',
    accentIntensity: 0.4,
    key: 1,
    rim: 1.2,
    rimTint: '#ffd9cf',
    exposure: 0.95,
  },
  ingredients: [
    {
      name: 'Rosa de la India',
      eyebrow: 'El aroma',
      text: 'Símbolo universal de pureza y amor, conocida por su aroma dulce y delicado. Es el perfume de la crema.',
      visual: {
        kind: 'atmosphere',
        colors: ['#E3485A', '#F59AAA', '#B92F3C'],
        density: 0.85,
        size: 1.25,
        drift: -0.35,
      },
      provisional: true,
    },
    {
      name: 'Aceite de almendra dulce',
      eyebrow: 'La nutrición',
      text: 'Aceite aromático rico en omegas y vitaminas, suave y nutritivo. Aporta la hidratación de la fórmula.',
      visual: {
        kind: 'atmosphere',
        colors: ['#F4D7A8', '#E4B56C', '#FFF3DE'],
        density: 0.65,
        size: 0.85,
        drift: 0.25,
      },
      provisional: true,
    },
  ],
  chapters: [
    {
      kind: 'intro',
      length: 1.05,
      textSide: 'center',
      eyebrow: 'The Ritual of Ayurveda',
      title: 'Encuentra el equilibrio',
      text: 'Inspirada en la sabiduría ancestral del ayurveda: armonía a través de la limpieza suave y la nutrición profunda de la piel.',
    },
    {
      kind: 'opening',
      length: 1.7,
      textSide: 'left',
      eyebrow: 'Body Cream · 220 ml',
      title: 'Abre el ritual',
      text: 'Una crema corporal con el delicado aroma de la rosa de la India y el aceite de almendra dulce.',
    },
    { kind: 'ingredient', length: 1.5, textSide: 'left', ingredient: 0 },
    { kind: 'ingredient', length: 1.5, textSide: 'right', ingredient: 1 },
    { kind: 'closing', length: 1.25, textSide: 'center' },
  ],
  choreography: {
    // Text on the left in the opening and first ingredient, on the right in the
    // second: the product moves to the free side.
    wide: [
      {
        chapter: 0,
        at: 0,
        x: 0.5,
        y: 0.38,
        size: 0.4,
        turn: 0,
        tiltX: 0.04,
        lidLift: 0,
        lidTilt: 0,
        glow: 1,
      },
      { chapter: 0, at: 1, y: 0.38, size: 0.41, turn: 0.18, tiltX: 0.06 },
      { chapter: 1, at: 0.15, lidLift: 0.02 },
      {
        chapter: 1,
        at: 0.75,
        x: 0.62,
        y: 0.54,
        size: 0.42,
        turn: TURN - 0.28,
        tiltX: 0.1,
        lidLift: 0.38,
        lidTilt: 0.16,
      },
      { chapter: 1, at: 1, x: 0.63, turn: TURN - 0.24 },
      {
        chapter: 2,
        at: 0.4,
        x: 0.66,
        y: 0.55,
        size: 0.4,
        turn: TURN - 0.22,
        lidLift: 0.32,
        lidTilt: 0.1,
        glow: 0.8,
      },
      { chapter: 2, at: 1, x: 0.65, turn: TURN - 0.12 },
      {
        chapter: 3,
        at: 0.45,
        x: 0.34,
        y: 0.55,
        size: 0.4,
        turn: TURN + 0.3,
        lidLift: 0.32,
        lidTilt: 0.12,
      },
      { chapter: 3, at: 1, x: 0.36, turn: TURN + 0.2 },
      {
        chapter: 4,
        at: 0.5,
        x: 0.5,
        y: 0.37,
        size: 0.4,
        turn: TURN,
        tiltX: 0.02,
        lidLift: 0,
        lidTilt: 0,
        glow: 1,
      },
      { chapter: 4, at: 1, turn: TURN },
    ],
    // Portrait: the product stays centred and high, the text sits underneath.
    narrow: [
      {
        chapter: 0,
        at: 0,
        x: 0.5,
        y: 0.34,
        size: 0.48,
        turn: 0,
        tiltX: 0.04,
        lidLift: 0,
        lidTilt: 0,
        glow: 1,
      },
      { chapter: 0, at: 1, size: 0.5, turn: 0.18, tiltX: 0.06 },
      { chapter: 1, at: 0.15, lidLift: 0.02 },
      {
        chapter: 1,
        at: 0.75,
        y: 0.36,
        size: 0.44,
        turn: TURN - 0.28,
        tiltX: 0.1,
        lidLift: 0.36,
        lidTilt: 0.16,
      },
      {
        chapter: 2,
        at: 0.4,
        y: 0.33,
        size: 0.4,
        turn: TURN - 0.22,
        lidLift: 0.3,
        lidTilt: 0.1,
        glow: 0.8,
      },
      { chapter: 3, at: 0.45, y: 0.33, size: 0.4, turn: TURN + 0.3, lidLift: 0.3, lidTilt: 0.12 },
      {
        chapter: 4,
        at: 0.5,
        y: 0.3,
        size: 0.44,
        turn: TURN,
        tiltX: 0.02,
        lidLift: 0,
        lidTilt: 0,
        glow: 1,
      },
      { chapter: 4, at: 1, turn: TURN },
    ],
  },
  closing: {
    title: 'The Ritual of Ayurveda',
    text: 'Un ritual inspirado en la sabiduría ancestral del ayurveda para cuidar la piel con suavidad y nutrirla en profundidad.',
  },
  sources: [
    'https://www.rituals.com/es-es/collection/ayurveda',
    'https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html',
  ],
}
