import { checkedGalleryValues, type GalleryBuilder, type GalleryValues } from "@scenurgy/asset-sdk";
import { Skyline } from "./batches";
import {
  admitCircuit,
  admitSection,
  fields,
  sectionControls,
  circuitControls,
  switchedPower,
  skyFields,
  wiring,
  type Circuit,
  type Section,
  type Lod,
} from "./controls";
import { arcologies, spires, utilities, rotundas } from "./recipes";
import { emitTower } from "./structure";
import { stock } from "./stock";
import type { Mount } from "./loft";
export { arcologies, spires, utilities, rotundas } from "./recipes";
export { circuitControls, fields, skyFields, wiring, switchedPower } from "./controls";
export type { Lod, Section, Circuit } from "./controls";
export type { Mount } from "./loft";

export interface Occurrence extends Mount {
  readonly profile: Section;
  /** Detail floor for intentionally distant scenery; never a camera side effect. */
  readonly detail: Lod;
}
/** @param items - Independent mounted profiles in one horizontal frame.
 * @param circuit - Shared material factory controls.
 * @param phase - Daylight fraction to night [0,1].
 * @param lod - Requested global level. Every tower is emitted exactly once.
 * @param out - Optional open batches for same-material site furnishings.
 * @returns Compact transferable material batches. Reject oversized plans
 * before writing the first face rather than quietly dropping architecture. */
export function buildSkyline(
  items: readonly Occurrence[],
  circuit: Circuit,
  phase: number,
  lod: Lod,
  out = new Skyline(),
) {
  admitCircuit(circuit);
  const power = switchedPower(phase, circuit.network);
  if (![0, 1, 2].includes(lod) || !items.length || items.length > 384)
    throw new RangeError("Invalid skyline request");
  const ids = new Set<string>();
  let budget = 0;
  for (const item of items) {
    admitSection(item.profile);
    if (
      !/^[a-zA-Z][a-zA-Z0-9.-]{0,47}$/u.test(item.id) ||
      ids.has(item.id) ||
      ![0, 1, 2].includes(item.detail) ||
      ![item.x, item.y, item.z, item.yaw].every((n) => Number.isFinite(n) && Math.abs(n) < 50000)
    )
      throw new RangeError("Invalid or duplicate mount: " + item.id);
    ids.add(item.id);
    const tier = Math.max(item.detail, lod);
    const p = item.profile;
    const scale = p.lip > 0 ? 2.5 : 1;
    // Conservative surface count weighted for decorative complexity. The
    // caller chooses how many hero models to bring into a finite survey.
    budget +=
      (tier === 0 ? 48 : tier === 1 ? 24 : 16) *
        scale *
        (7 +
          p.tiers * (tier === 2 ? 2 : 3) +
          (p.courses + 1) * (tier === 2 ? 2 : tier === 1 ? 4 : p.lip > 0 ? 7 : 5)) +
      p.fins * (tier === 0 ? 100 : tier === 1 ? 60 : 32) +
      (tier < 2 ? (p.ribs + p.lug) * 40 : 0) +
      p.needles * 48;
    // Charge the inlaid ribbon and radial fittings to the same envelope
    // as the shaft: a high-detail workshop recipe must not be multicast
    // to 384 sites without a bounded admission check.
    if (tier < 2) {
      budget +=
        (tier === 0
          ? p.fins * ((p.channels > 0 ? 12 + p.channels * 32 : 0) + (p.boss > 0 ? 116 : 0))
          : 0) +
        p.rails * (tier === 0 ? 488 : 248) +
        p.pilasters * 36 +
        p.posts * (p.knuckle > 0 ? 164 : 80) +
        (p.apronBay > 0 ? 640 : 0) +
        p.stairs * 76 +
        p.clips * (p.courses + 1) * 18 +
        (p.lanternRise > 0 ? 360 : 0);
    }
  }
  if (budget > 650000) throw new RangeError("Skyline exceeds profile budget");
  for (const item of items)
    emitTower(out, item.profile, item, item.detail > lod ? item.detail : lod);
  return out.meshes(stock(circuit, power, lod === 0 ? 512 : lod === 1 ? 256 : 128));
}

/** @param profile - Independent geometry controls.
 * @param circuit - Independent power and factory controls.
 * @param phase - Dynamic exterior lighting, not a material tint.
 * @param lod - Geometry detail. @returns The same building at the origin. */
export function buildCityBuilding(
  profile: Section,
  circuit: Circuit = wiring,
  phase = 0,
  lod: Lod = 0,
) {
  return buildSkyline(
    [{ id: "building", x: 0, y: 0, z: 0, yaw: 0, detail: 0, profile }],
    circuit,
    phase,
    lod,
  );
}
/** @param source - Complete SDK-admitted record. @param template - Keys to extract. */
export function take<K extends string>(
  source: GalleryValues,
  template: Readonly<Record<K, number>>,
): Record<K, number> {
  return Object.fromEntries(Object.keys(template).map((k) => [k, Number(source[k])])) as Record<
    K,
    number
  >;
}
const presets = [
  ["Arcology · vaulted exchange", arcologies.arcade],
  ["Spire · rounded lantern", spires.lantern],
  ["Spire · square forks", spires.split],
  ["Spire · repeater", spires.flare],
  ["Spire · pointed lancet", spires.lancet],
  ["Arcology · layered offices", arcologies.ledge],
  ["Arcology · radial terraces", arcologies.citadel],
  ["Arcology · narrow slab", arcologies.oblong],
  ["Services · relay drums", utilities.stack],
  ["Services · interchange", utilities.exchange],
  ["Civic · elevated rotunda", rotundas.senate],
  ["Civic · terraced forum", rotundas.forum],
] as const;
const buildingFields = [...skyFields, ...fields(sectionControls), ...fields(circuitControls)];
export const cityBuildingGallery: GalleryBuilder = {
  id: "city-building",
  name: "Coruscant · building workshop",
  category: "City / Buildings",
  description:
    "One editable section grammar: flared spires, clustered towers, broad galleries, ribbed arcologies and civic rotundas.",
  tags: [
    "Star Wars",
    "Coruscant",
    "architecture",
    "skyscraper",
    "небоскрёб",
    "Корусант",
    "Корускант",
    "здание",
  ],
  fields: buildingFields,
  presets: presets.map(([name, s]) => ({
    name,
    description: "Edit dimensions, sashes, tiers, outriggers and roof independently.",
    values: { ...wiring, ...s, phase: 0, lod: 0, visibility: 9400 },
  })),
  build(input) {
    const values = checkedGalleryValues({ fields: buildingFields }, input);
    const profile = take(values, spires.lantern),
      circuit = take(values, wiring),
      phase = Number(values.phase) / 100;
    const lod = values.lod === 0 ? 0 : values.lod === 1 ? 1 : 2;
    return {
      meshes: buildCityBuilding(profile, circuit, phase, lod),
      stage: {
        profile: "landscape",
        floor: "panel",
        elevation: 0.29,
        atmosphere: { phase, visibility: Number(values.visibility) },
      },
    };
  },
};
