import { bindMechanisms } from "../../../gallery/interactions/partition";
import type { GalleryMesh, GalleryEmissionControl } from "@scenurgy/asset-sdk";
import type { FlightExhaust, FlightFixture } from "@scenurgy/star-wars-pack/spacecraft/flight";

/** One optical circuit of one station. Its wire owner can be a fine
 * child on one LOD and the rigid root on another. */
export interface StationLight {
  readonly root: string;
  readonly circuit: GalleryEmissionControl;
}

type DisplayLabel = Pick<FlightFixture, "id" | "kind" | "indicators">;

/** @param meshes - Original or retained indexed stock.
 * @param labels - Artist-owned election of independent indicators.
 * @returns Binding to existing material only. A destroyed strip is never
 * invented by the root's continued presence or by a neighboring light. */
function stationCircuits(
  meshes: readonly GalleryMesh[],
  labels: readonly DisplayLabel[] | undefined,
): StationLight[] {
  const owners = new Map<string, string>();
  for (const f of labels ?? []) {
    if (f.kind !== "station") continue;
    for (const part of f.indicators ?? []) owners.set(part, f.id);
  }
  if (!owners.size) return [];
  const present = new Map<string, Set<string>>();
  for (const mesh of meshes) {
    if (mesh.background || mesh.skin || mesh.unlit || !(mesh.emission && mesh.emission > 0)) continue;
    const visit = (part: string, count: number) => {
      if (count < 3 || !owners.has(part)) return;
      const materials = present.get(part) ?? new Set<string>();
      materials.add(mesh.material);
      present.set(part, materials);
    };
    if (mesh.surfaces?.length)
      for (const range of mesh.surfaces) visit(range.sourcePart ?? range.part, range.indexCount);
    else visit(mesh.part, mesh.indices.length);
  }
  return [...owners].flatMap(([part, root]) => {
    const materials = present.get(part);
    if (!materials) return [];
    return [{
      root,
      circuit: {
        id: "indicator",
        path: ["fixtureIndicators", root, part],
        kind: "emission" as const,
        label: root + " status",
        parts: [part],
        materials: [...materials],
        initial: 1,
        durationTicks: 1,
        coldReflectance: 0.16,
      },
    }];
  });
}

/** @param circuits - Only the surviving rated lighting circuits of this drawing.
 * @param labels - Original asset bindings. Missing parts are never recreated.
 * @returns Independent material domains for opt-in engine owners. Keep the
 * original contract for other drawings and the Models inspector. Partition
 * before binding, or a shared swatch would dim every drive at once. */
export function driveCircuits(
  circuits: readonly GalleryEmissionControl[],
  labels: readonly Pick<FlightFixture, "id" | "kind">[] | undefined,
): readonly GalleryEmissionControl[] {
  if (!labels?.length) return circuits;
  const owners = new Set(labels.filter((f) => f.kind === "drive").map((f) => f.id));
  if (!owners.size) return circuits;
  return circuits.flatMap((c) => {
    const separate: GalleryEmissionControl[] = [];
    const rest: string[] = [];
    for (const id of c.parts) {
      if (owners.has(id)) separate.push({ ...c, path: [...(c.path ?? []), id], parts: [id] });
      else rest.push(id);
    }
    if (rest.length) separate.push({ ...c, parts: rest });
    return separate;
  });
}

/** @param outlets - The actual outlets of this LOD or surviving mesh.
 * @param disabled - Immutable list for this occurrence. Missing means pristine.
 * @returns Visible short plumes only. Preserve the source array when unchanged;
 * call on a new mount or changed outage list, not per particle. */
export function litOutlets(
  outlets: readonly FlightExhaust[],
  disabled?: readonly string[],
): readonly FlightExhaust[] {
  if (!disabled?.length) return outlets;
  return outlets.filter((e) => e.owner === undefined || !disabled.includes(e.owner));
}

/** @param source - Original indexed drawing, or current surviving stock.
 * @param controls - Rated circuits belonging to precisely that revision.
 * @param labels - Present only for a named, participating game occurrence.
 * @returns The same compact material partition for initial, refreshed
 * and cut meshes. Paint and geometry shapes are never rebuilt here. */
export function lightDrawing(
  source: readonly GalleryMesh[],
  controls: readonly GalleryEmissionControl[],
  labels?: readonly DisplayLabel[],
) {
  const engines = driveCircuits(controls, labels);
  const stationLights = stationCircuits(source, labels);
  const emissionControls = stationLights.length
    ? [...engines, ...stationLights.map((s) => s.circuit)]
    : engines;
  const meshes = emissionControls.length
    ? bindMechanisms({ meshes: source, emissionControls }).meshes
    : source;
  return { meshes, engines, stationLights };
}

/** One display revision of one occurrence. Rebinding after an LOD change
 * reads the same immutable outage list; a fresh round restores original light. */
export class FixtureLights {
  private disabled: readonly string[] | undefined;
  outlets: readonly FlightExhaust[];

  /** @param original - Surviving local optical samples, never mutated. */
  constructor(private readonly original: readonly FlightExhaust[]) {
    this.outlets = original;
  }

  /** @param disabled - Current occurrence snapshot from the fixed clock.
   * @returns True on a new snapshot, including Reset at unchanged throttle. */
  update(disabled: readonly string[] | undefined): boolean {
    if (disabled === this.disabled) return false;
    this.disabled = disabled;
    this.outlets = litOutlets(this.original, disabled);
    return true;
  }

  /** @param station - Its color is independent of the ship's propulsion.
   * @returns One existing indicator's rated level or zero when it is dark. */
  indicator({ root, circuit }: StationLight): number {
    return this.disabled?.includes(root) ? 0 : circuit.initial;
  }

  /** @param circuit - A pre-partitioned rated domain. Never shut down a group.
   * @param level - Existing visual power in [0,1].
   * @returns Unchanged level unless this exact singleton is retired. */
  brightness(circuit: GalleryEmissionControl, level: number): number {
    const id = circuit.parts[0];
    return circuit.parts.length === 1 && id && this.disabled?.includes(id) ? 0 : level;
  }
}
