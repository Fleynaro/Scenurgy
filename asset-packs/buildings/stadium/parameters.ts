import { colour, range } from "../industrial/fields";
import { inspectFields, readPins, type Pins } from "../industrial/site-controls";

const controls = {
  fieldLength: range("Playing length", 91, 24, 118, 1, "m"),
  fieldWidth: range("Playing width", 58, 18, 82, 1, "m"),
  trackWidth: range("Running track width", 7, 0, 14, 0.25, "m"),
  runoff: range("Runoff around play", 4, 1, 12, 0.25, "m"),
  standDepth: range("Spectator bowl depth", 15, 4, 40, 0.5, "m"),
  tiers: range("Terrace bands", 3, 1, 4, 1),
  standRise: range("Highest terrace", 12, 2, 36, 0.25, "m"),
  rounding: range("Oval roundedness", 0.6),
  promenade: range("Public circulation margin", 3.5, 1, 12, 0.25, "m"),
  roofCover: range("Side stand roof depth", 0.53),
  seed: range("Detail seed", 2803, 0, 65535, 1),
  wallColour: colour("Facade", 0xb4b6af),
  roofColour: colour("Canopy", 0x5d716f),
  accentColour: colour("Seats", 0x9d382f),
};
export type StadiumPins = Pins<typeof controls>;
export const stadiumFields = inspectFields({ Stadium: controls });

/** This is the same bounded domain for presets, editor and world requests.
 * Reject a playing field whose longitudinal axis would not fit its width;
 * callers may issue a narrower district asset rather than squash current stock. */
export function decodeStadium(pins: unknown): StadiumPins {
  const value = readPins(controls, pins);
  if (value.fieldWidth > value.fieldLength * 0.86)
    throw new RangeError("Playing width does not fit the longitudinal venue");
  return value;
}
