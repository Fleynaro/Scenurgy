/** Scalar pin. Fractional controls default to 0–1 in hundredths; counts and
 * centimetre increments use their declared grid for both Models and the SDK. */
export function range(label: string, initial: number, min = 0, max = 1, step = 0.01, unit = "") {
  return { kind: "range", label, initial, min, max, step, unit } as const;
}
/** Architectural dimensions in metres. */
export function m(label: string, initial: number, min: number, max: number, step = 0.01) {
  return range(label, initial, min, max, step, "m");
}
/** Structural counts are whole numbers; zero can disable the corresponding part. */
export function count(label: string, initial: number, min: number, max: number) {
  return range(label, initial, min, max, 1);
}
/** An opaque sRGB8 paint swatch; never a material ID. */
export function colour(label: string, initial: number) {
  return { ...count(label, initial, 0, 0xffffff), display: "color" } as const;
}
/** Only mutually exclusive fabrication details use choices. A preset never reaches geometry. */
export function choice<const T extends string>(label: string, ...options: [T, ...T[]]) {
  return {
    kind: "select",
    label,
    initial: options[0],
    options: options.map((value) => ({
      label: value.charAt(0).toUpperCase() + value.slice(1),
      value,
    })),
  } as const;
}

/** @param label - Which occupancy zone this field controls.
 * @param first - Family default, independent of the building's architectural style.
 * @returns Identical uses for both historic and modern mixed-use facades. */
export function windowUse(label: string, first: "residential" | "office" | "civic") {
  const uses = ["residential", "office", "retail", "hotel", "civic", "service"] as const;
  return choice(label, first, ...uses.filter((use) => use !== first));
}
