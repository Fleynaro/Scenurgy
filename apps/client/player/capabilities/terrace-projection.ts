import type { Vec3 } from "@scenurgy/contracts";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import type { restoreCirculation } from "@scenurgy/settlement-pack/specialists/circulation";
import type { WorldJournal } from "@scenurgy/world";
import { packMaterialSurfaces } from "../../rendering/material-batches";
import { studySlots } from "../../rendering/static-surfaces/projection";
import type { StaticSurface, SurfaceCamera } from "../../rendering/static-surfaces";

type District = NonNullable<Awaited<ReturnType<typeof restoreCirculation>>>;
const palette = {
  stone: [0.62, 0.58, 0.5],
  timber: [0.52, 0.31, 0.16],
  plaster: [0.87, 0.79, 0.65],
  slate: [0.24, 0.33, 0.41],
  rock: [0.46, 0.43, 0.39],
} as const;
const above = ([x, y, z]: Vec3, height: number): Vec3 => [x / 1000, y / 1000 + height, z / 1000];

/** @param district - Accepted, independently recovered structures in one axis-aligned survey.
 * @returns Review viewpoints, not navigation edges. Interior angles follow measured
 * landings and openings; a level path never borrows another building's staircase. */
function angles(district: District) {
  const parts = district.parts.map((p) => p.physical);
  const x0 = Math.min(...parts.map((p) => p.footprint.minXmm)) / 1000,
    x1 = Math.max(...parts.map((p) => p.footprint.maxXmm)) / 1000,
    z0 = Math.min(...parts.map((p) => p.footprint.minZmm)) / 1000,
    z1 = Math.max(...parts.map((p) => p.footprint.maxZmm)) / 1000,
    y0 = Math.min(...parts.map((p) => p.bottom)) / 1000,
    y1 = Math.max(...parts.map((p) => p.top)) / 1000;
  const x = (x0 + x1) / 2,
    y = (y0 + y1) / 2,
    z = (z0 + z1) / 2,
    span = Math.max(4, x1 - x0, y1 - y0, z1 - z0);
  const overview: SurfaceCamera = {
    eye: [x + 0.73 * span, y + 0.57 * span, z - 0.95 * span],
    target: [x, y, z],
  };
  const views: { label: string; camera: SurfaceCamera }[] = [
    { label: "Overview", camera: overview },
  ];
  for (const t of district.transfers ?? []) {
    const [west, floor, centre] = above(t.thresholdMm, 0),
      landing = above(t.landingMm, 0);
    views.push(
      {
        label: "Entrance",
        camera: { eye: [west - 2, floor + 1.5, centre], target: [west + 4, floor + 1.35, centre] },
      },
      { label: "Stairs", camera: { eye: [west + 1, floor + 1.5, landing[2]], target: landing } },
      {
        label: "Upper landing",
        camera: { eye: above(t.turnMm, 1.4), target: above(t.departureMm, 1.15) },
      },
    );
  }
  for (const { run, floor } of parts) {
    if (!run?.cut) continue;
    const entrance: Vec3 = [run.start / 1000 + 0.25, floor / 1000 + 1.4, run.z / 1000];
    const inside: Vec3 = [run.end / 1000 - 0.25, floor / 1000 + 1.25, run.z / 1000];
    views.push(
      { label: "Rock entrance", camera: { eye: entrance, target: inside } },
      { label: "Inside passage", camera: { eye: inside, target: entrance } },
    );
  }
  return { views, overview };
}

/** @param journal - Verified recipient of the readback. @param district - All surviving
 * contributors in the retained frame, not an initial proposal or a geometry cache.
 * @param options - Opt into a display-only study over already measured slot ranges.
 * @returns A bounded static projection. Every visible layer is already in frame
 * metres. Applying the recorded asset translation again would move individual
 * doors away from the measured path. Swatches intentionally confer no SDK material,
 * optical, contact or runtime navigation authority. */
export function terraceProjection(
  journal: WorldJournal,
  district: District,
  options: { readonly finishStudy?: boolean } = {},
) {
  const frame = district.terrain.frame,
    read = journal.read();
  const inventory = read.occupancy(frame, 64).assets;
  if (journal.head().revision !== district.revision || inventory.length !== district.parts.length)
    throw Error("Incomplete terrace projection");
  const surfaces: StaticSurface[] = [
    { id: "ground", frame, geometry: district.terrain.geometry, tint: [0.51, 0.55, 0.35] },
    ...district.water.map((geometry, i) => ({
      id: "water." + String(i),
      frame,
      geometry,
      tint: [0.18, 0.49, 0.58] as const,
    })),
  ];
  const entities = district.parts.map(({ offer, physical }) => {
    const { owner, provider, role, type } = offer;
    const asset = owner && read.asset(owner);
    if (
      !owner ||
      !asset ||
      asset.frame !== frame ||
      asset.recipe.provider !== provider ||
      physical.frame !== frame
    )
      throw Error("Stale terrace owner");
    if (physical.mesh) {
      const source = physical.mesh.geometry,
        packed = packMaterialSurfaces(source, studySlots, 256);
      for (const { firstIndex, indexCount, slot } of packed.groups)
        surfaces.push({
          id: owner + "/" + slot,
          frame,
          tint: palette[slot],
          ...(options.finishStudy && { study: slot }),
          geometry: {
            positions: source.positions,
            normals: source.normals,
            indices: packed.indices.subarray(firstIndex, firstIndex + indexCount),
          },
        });
    } else if (!physical.parcel) throw Error("Missing terrace body");
    const transfer = district.transfers?.find((t) => t.shell === owner);
    const run = physical.run;
    return {
      owner,
      role,
      type,
      provider,
      description: offer.link.label,
      detail: {
        frame,
        pose: asset.pose,
        recipeDigest: asset.recipe.digest,
        floorM: physical.floor / 1000,
        outgoing: district.edges.filter((e) => e.from === role),
        ...(transfer && { transfer }),
        ...(run && {
          widthM: run.width / 1000,
          lengthM: (run.end - run.start) / 1000,
          covered: !!run.cut,
        }),
      },
    };
  });
  const evidence: GenerationEvidence = { entities, effects: [], partial: true };
  return { scene: { frame, surfaces }, evidence, ...angles(district) };
}
