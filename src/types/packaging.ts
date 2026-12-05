/**
 * Physical description of each packaging family. Values are in "body radius"
 * units (the body radius is 1); the modeller normalises the result to 1 unit of
 * height. Every collection can override any value through
 * `model.dimensions` in src/data/rituals.ts, so jars of the same family do
 * not have to share one geometry.
 */

/** Whipped body cream jar, 220 ml. */
export interface JarDimensions {
  bodyHeight: number
  /** Radius of the rounded edge at the base. */
  baseCorner: number
  /** Radius of the small rounded edge at the top of the body. */
  shoulder: number
  /** Radius and height of the threaded neck hidden under the lid. */
  neckRadius: number
  neckHeight: number
  /** Visible gap between body and lid. */
  lidGap: number
  lidHeight: number
  lidRadius: number
  lidTopCorner: number
  lidBottomCorner: number
  /** Printed area on the body, measured from the base. */
  labelBottom: number
  labelTop: number
  /** Angle of the printed area around the body, in degrees. */
  labelArcDegrees: number
}

/** Foaming shower gel can, 200 ml, with a twist cap of nearly the same diameter. */
export interface FoamCanDimensions {
  bodyHeight: number
  baseCorner: number
  /** Height of the domed shoulder (mostly hidden under the cap). */
  shoulderHeight: number
  neckRadius: number
  capGap: number
  capHeight: number
  capRadius: number
  capTopCorner: number
  capBottomCorner: number
  labelBottom: number
  labelTop: number
  labelArcDegrees: number
}

/**
 * Proportions measured on the art-direction reference (Ayurveda jar: lid ≈ one
 * third of the height, overall height ≈ width).
 */
export const DEFAULT_JAR: JarDimensions = {
  bodyHeight: 1.3,
  baseCorner: 0.11,
  shoulder: 0.05,
  neckRadius: 0.93,
  neckHeight: 0.09,
  lidGap: 0.014,
  lidHeight: 0.66,
  lidRadius: 1.012,
  lidTopCorner: 0.07,
  lidBottomCorner: 0.022,
  labelBottom: 0.16,
  labelTop: 1.22,
  labelArcDegrees: 166,
}

/**
 * PROVISIONAL: approximate proportions of a 200 ml aerosol foam can
 * (height ≈ 3.4 × diameter). To be refined with the measured packshot
 * (see ASSETS.md).
 */
export const DEFAULT_FOAM_CAN: FoamCanDimensions = {
  bodyHeight: 5.3,
  baseCorner: 0.1,
  shoulderHeight: 0.35,
  neckRadius: 0.6,
  capGap: 0.016,
  capHeight: 1.3,
  capRadius: 0.99,
  capTopCorner: 0.08,
  capBottomCorner: 0.03,
  labelBottom: 0.45,
  labelTop: 4.85,
  labelArcDegrees: 150,
}

export type PackagingModel =
  | { shape: 'cream-jar'; dimensions?: Partial<JarDimensions> }
  | { shape: 'foam-can'; dimensions?: Partial<FoamCanDimensions> }

export type PackagingShape = PackagingModel['shape']
