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

export interface PackagingModel {
  shape: 'cream-jar'
  dimensions?: Partial<JarDimensions>
}

export type PackagingShape = PackagingModel['shape']
