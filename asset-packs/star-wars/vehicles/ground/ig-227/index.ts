import type {
  GalleryBuilder,
  GalleryBuildContext,
  GalleryGeometryQuality,
  GalleryTextureQuality,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { carrier, sides } from "./carrier";
import { coat } from "./finish";
import { motion } from "./motion";
import { decode, fields, radius, vocabulary, type Ig227Controls, type Rig } from "./parameters";
import { pod } from "./pod";
import { ringProxy } from "./wheels";
export {
  defaults as ig227Defaults,
  decode as decodeIg227,
  ig227Symbols,
  type Ig227Controls,
} from "./parameters";

/** @param m - Deck surface writer. Add the static, parked coarse contact
 * only on the sizing pass. A pair of independent annuli leaves each
 * centre open, unlike a single bounding box or two cylindrical solids.
 * The little openings in the web and the deck ornament are not colliders. */
function proxy(m: Rig) {
  if (m.contact.length) return;
  const { breadth: w, length: l, dome: d, track: t } = m.p;
  m.box([0, 2.12 + 0.355 * (d - 1), 0], [1.754 * w, 1.526 + 0.71 * (d - 1), 1.625 * l], null, true);
  for (const { sign: s } of sides) {
    ringProxy(m, (s * t) / 2);
    m.box([s * t * 0.5, 1.763, 0], [0.667, 0.88, 4.45], null, true);
    m.box([s * (t * 0.25 + 0.21), 1.84, 0], [t * 0.5 - 0.98, 0.547, 0.42], null, true);
    if (m.p.shoulders)
      m.box(
        [s * (1.06 + (w - 1) * 0.54), 3.23 + (d - 1) * 0.44, 0],
        [0.93, 0.91, 0.976],
        null,
        true,
      );
  }
}
/** @param patch - Partial recipe; unknown keys and off-step edits fail.
 * @param quality - Procedural material resolution. @param geometry - Device
 * budget. @returns Fresh optical geometry, parked proxy and live mounts. */
export async function buildIg227(
  patch: Partial<Ig227Controls> = {},
  quality: GalleryTextureQuality = "standard",
  geometry: GalleryGeometryQuality = "standard",
) {
  const p = decode(patch);
  const size: Vec3 = [p.track + 1.15, 2 * radius, 2 * radius];
  const spec = { ...p, padLength: 1, padWidth: 1, standHeight: 0, geometry };
  const bank = await fabricate(
    "ig227",
    [0, 0, 0],
    0,
    spec,
    vocabulary,
    { size, nominal: [7.09, 6.8, 6.8] },
    (m) => {
      proxy(m);
      pod(m);
      for (const s of sides) carrier(m, s);
    },
  );
  const meshes = bank.meshes.map(coat(bank.construction, p, quality));
  const mechanisms = motion(p, bank.construction, meshes);
  return {
    ...bank,
    meshes,
    ...mechanisms,
    stage: { profile: "deck" as const },
    facts: { ...bank.facts, "Ring radius (m)": radius * p.scale, "Yaw limit (°)": p.steer },
  };
}

/** @param name - Example name. @param description - What to inspect.
 * @param edits - Independent assignments. @returns Editable complete preset. */
function preset(name: string, description: string, edits: Partial<Ig227Controls> = {}) {
  return { name, description, values: decode(edits) };
}
/** Models-only adapter. No physics, hidden interior, or world simulation. */
export class Ig227Builder implements GalleryBuilder {
  readonly id = "ig-227";
  readonly name = "IG-227 · Hailfire droid";
  readonly description =
    "Open rings on independent steering carriers. Roll the bands, turn either bogie or dim the eye.";
  readonly tags = [
    "Star Wars",
    "IG-227",
    "IG227",
    "Hailfire",
    "vehicle",
    "droid",
    "wheel",
    "дроид",
    "колёса",
  ];
  readonly category = "Vehicles";
  readonly fields = fields;
  readonly geometryQuality = true;
  readonly presets = [
    preset("Dust bronze", "Weathered bronze arches and inset copper tread."),
    preset("Dune enamel", "Warm cast plates, high bows and bright optic.", {
      track: 6.22,
      arc: 0.4,
      sectors: 18,
      window: 0.28,
      band: 0.27,
      trimTint: 0xc28b42,
      shellTint: 0xeecf87,
      strutTint: 0xa58957,
      treadTint: 0xb9743b,
      lightTint: 0xffa31d,
      gloss: 0.47,
      wear: 0.16,
      glow: 1.75,
      seed: 71,
    }),
    preset("Slate patina", "Pale castings on a narrow, worn blue-grey carrier.", {
      track: 5.77,
      sectors: 14,
      depth: 0.56,
      knuckle: 0.37,
      arc: 0.21,
      window: 0.54,
      trimTint: 0x536c80,
      shellTint: 0x90989d,
      strutTint: 0x757473,
      treadTint: 0x493f3b,
      breadth: 0.94,
      wear: 0.91,
      seed: 1004,
    }),
    preset("Stripped survey", "Inspect the faceted pod, low crown and open kingpins.", {
      shoulders: 0,
      breadth: 1.09,
      length: 1.16,
      dome: 0.85,
      vents: 21,
      sectors: 12,
      ribs: 8,
      steer: 12,
      band: 0.2,
      lightTint: 0x76deff,
      seed: 191,
    }),
  ];
  /** @param v - Checked values. @returns Standard cost deck projection. */
  build(v: GalleryValues) {
    return buildIg227(v as Partial<Ig227Controls>);
  }
  /** @param v - Checked values. @param c - Device budget.
   * @returns Same physical projection with budget-specific sampling. */
  buildGeometry(v: GalleryValues, c: GalleryBuildContext) {
    return buildIg227(v as Partial<Ig227Controls>, "standard", c.geometryQuality);
  }
  /** @param v - Checked values. @param q - Surface resolution.
   * @param c - Device budget. @returns Inspectable and poseable stock. */
  buildInspection(v: GalleryValues, q: GalleryTextureQuality, c?: GalleryBuildContext) {
    return buildIg227(v as Partial<Ig227Controls>, q, c?.geometryQuality);
  }
}
export const ig227Gallery = new Ig227Builder();
