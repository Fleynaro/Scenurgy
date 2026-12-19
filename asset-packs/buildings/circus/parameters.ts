import type { GalleryValues } from "@scenurgy/asset-sdk";
import { colour, range, toggle } from "../industrial/fields";
import { inspectFields } from "../industrial/site-controls";
import type { Circus } from "./index";

const controls = {
  interior: toggle("Build walkable interiors", false),
  width: range("Drum width", 30, 18, 62, 0.5, "m"),
  depth: range("Drum depth", 27, 16, 60, 0.5, "m"),
  eaves: range("Height to eaves", 7, 4, 18, 0.25, "m"),
  rise: range("Roof rise", 5, 0.5, 18, 0.25, "m"),
  dome: range("Roof curvature", 0.64),
  lantern: range("Crown radius fraction", 0.24, 0.08, 0.42, 0.01),
  doors: range("Public portal width", 4.8, 2, 8, 0.1, "m"),
  seed: range("Finish seed", 71, 0, 65535, 1),
  weathering: range("Weathering", 0.21),
  wallColour: colour("Exterior cladding", 0xc4b5a5),
  roofColour: colour("Roof", 0x536874),
  accentColour: colour("Marquee", 0x934f40),
};

export const circusFields = inspectFields({ Layout: controls });

/** Validate native admission, not just the gallery panel. A malformed map
 * override fails explicitly instead of emitting a zero-area face in a Worker.
 * Portal width responds to the measured drum even at narrow extreme. */
export function decodeCircus(pins: GalleryValues = {}): Circus {
  for (const name of Object.keys(pins))
    if (!Object.hasOwn(controls, name))
      throw new RangeError("Unsupported circus parameter " + name);
  const num = (key: keyof Circus, fallback: number, min: number, max: number) => {
    const value = pins[key] ?? fallback;
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      throw new RangeError("Circus parameter outside range: " + key);
    return value;
  };
  if (Object.hasOwn(pins, "interior") && typeof pins.interior !== "boolean")
    throw new RangeError("Invalid circus interior");
  const width = num("width", 30, 18, 62);
  const doors = num("doors", 4.8, 2, 8);
  if (doors > width * 0.36) throw new RangeError("Public portal does not fit the drum");
  const colourAt = (key: "wallColour" | "roofColour" | "accentColour", fallback: number) =>
    Math.round(num(key, fallback, 0, 0xffffff));
  return {
    ...(pins.interior === true && { interior: true }),
    width,
    depth: num("depth", 27, 16, 60),
    eaves: num("eaves", 7, 4, 18),
    rise: num("rise", 5, 0.5, 18),
    dome: num("dome", 0.64, 0, 1),
    lantern: num("lantern", 0.24, 0.08, 0.42),
    doors,
    seed: Math.round(num("seed", 71, 0, 65535)),
    weathering: num("weathering", 0.21, 0, 1),
    wallColour: colourAt("wallColour", 0xc4b5a5),
    roofColour: colourAt("roofColour", 0x536874),
    accentColour: colourAt("accentColour", 0x934f40),
  };
}
