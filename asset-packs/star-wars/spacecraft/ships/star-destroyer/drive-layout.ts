/**
 * Authored shaft centres on the Z = −740 m transom in the 1,600 m drawing.
 * The rear view puts the large bells about two diameters apart (204 m).
 * Each pair of auxiliaries sits almost halfway between them at X = ±101 m,
 * with a 78 m pitch leaving 18 m between their 60 m mouths. Y increases
 * dorsally and negative X is port. These measurements approximate the
 * reference at orthographic scale, ignoring its slight perspective skew.
 *
 * The housing's local ID is also the stem for its nozzle and emitter.
 * Construction, surface slots and geometry share these same occurrences.
 * The main flag selects the long, luminous profile or the short, dark one.
 */
export const driveStations = [
  { id: "drive.port", x: -204, y: 0, main: true },
  { id: "drive.center", x: 0, y: 0, main: true },
  { id: "drive.starboard", x: 204, y: 0, main: true },
  { id: "aux.port.upper", x: -101, y: 39, main: false },
  { id: "aux.port.lower", x: -101, y: -39, main: false },
  { id: "aux.starboard.upper", x: 101, y: 39, main: false },
  { id: "aux.starboard.lower", x: 101, y: -39, main: false },
] as const;
