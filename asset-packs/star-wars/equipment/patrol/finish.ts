import {
  wearableColor,
  type GalleryField,
  type GalleryValues,
  type WearableFinish,
  type WearableMesh,
  type WearablePoint,
} from "@scenurgy/asset-sdk";

/** @param key - Stable field identity. @param label - Editor swatch label.
 * @returns A packed full-range colour. Zero means black, not default. */
export function paint(key: string, label: string): GalleryField {
  return {
    key,
    label,
    group: "Livery",
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
  };
}

/** @param key - Saved channel. @param label - Inspector label. @param min - Lower bound.
 * @param max - Upper bound. @param unit - Display unit, or empty for counts.
 * @returns An integer-valued channel shared by admission and the inspector. */
export function amount(
  key: string,
  label: string,
  min: number,
  max: number,
  unit = "%",
): GalleryField {
  return { key, label, group: "Tailoring", kind: "range", min, max, step: 1, unit };
}

/** @param key - Channel. @param label - Inspector label. @returns One detail switch. */
export function toggle(key: string, label: string): GalleryField {
  return { key, label, kind: "toggle", group: "Detail" };
}

/** @param values - Admitted settings. @param key - Number field identifier.
 * @returns Its value. Missing and nonfinite values cannot become a silent zero. */
export function value(values: GalleryValues, key: string) {
  const x = values[key];
  if (typeof x !== "number" || !Number.isFinite(x)) throw RangeError("Missing control " + key);
  return x;
}

/** One set of PBR roles per fit. Reused object identities batch repeating
 * trims and fittings but never pool surfaces across independent equipment. */
export class Finishes {
  /** Coated polymer. */ readonly shell: WearableFinish;
  /** Selectively painted surfaces. */ readonly stripe: WearableFinish;
  /** Soft textile gaskets. */ readonly lining: WearableFinish;
  /** Exposed substrate and fittings. */ readonly alloy: WearableFinish;
  /** Explicit number of fine coat abrasions, not a random density. */ private readonly marks: number;

  /** @param v - Current independent item controls. @param level - Requested LOD. */
  constructor(v: GalleryValues, level: number) {
    const wear = value(v, "wear") / 100,
      gloss = value(v, "gloss") / 100;
    this.shell = {
      material: "patrol.enamel",
      color: wearableColor(value(v, "panels")),
      roughness: 0.63 - 0.43 * gloss + 0.24 * wear,
      clearFinish: gloss * (1 - wear * 0.8),
      weathering: wear,
      weatheringScale: 4,
    };
    this.stripe = {
      ...this.shell,
      material: "patrol.inlay",
      color: wearableColor(value(v, "accent")),
    };
    this.lining = {
      material: "patrol.knit",
      color: wearableColor(value(v, "liner")),
      roughness: 0.86,
      ...(level === 0 ? ({ detail: { kind: "weave", strength: 0.5 } } as const) : {}),
    };
    this.alloy = {
      material: "patrol.edge",
      color: wearableColor(0x636f7f),
      roughness: 0.33 + 0.33 * wear,
      metallic: 0.62,
    };
    this.marks = typeof v.scratches === "number" ? v.scratches : 0;
  }

  /** @param mesh - Requested representation. @param joint - Carrier joint.
   * @param at - Centre of a flat front-facing plate in bind space.
   * @param width - Available area width. @param height - Available height.
   * @returns Nothing. A fixed irrational phase produces a deterministic,
   * prefix-stable scatter when the count changes. At a distance only the
   * shader's mottling remains instead of noisy subpixel geometry. */
  scuffs(mesh: WearableMesh, joint: number, at: WearablePoint, width: number, height: number) {
    if (mesh.level !== 0) return;
    for (let i = 0; i < this.marks; i++) {
      const u = ((0.41 + i * 0.61803398875) % 1) - 0.5,
        v = ((0.64 + i * 0.41421356237) % 1) - 0.5;
      mesh.panel(
        "scuff." + String(i),
        this.alloy,
        joint,
        [at[0] + u * width * 0.78, at[1] + v * height * 0.76, at[2] + 0.00025],
        [width * (0.054 + 0.12 * Math.abs(v)), 0.00083, 0.00076],
        0.61,
        [0, 0, u * 1.7 + 0.32],
      );
    }
  }
}
