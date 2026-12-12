import { expect } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import {
  sitePose,
  siteRangeBehavior,
  siteSurfaceBehavior,
  type SiteBatch,
  type SiteGeometry,
  type SitePartRange,
  type SitePlan,
  type SitePoint,
} from "@scenurgy/settlement-pack";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { inspectResident } from "../../../apps/client/rendering/site/resident-sight";

const mirror = "truck.cab.left.mirror.glass.mirror";
const windscreen = "truck.cab.screen.pane0.glass";

/** Independently find a point on a large outward face. At a mirror the
 * reflective plate is only 8.5 mm proud of its opaque mechanical backing.
 * Stopping 1 mm behind the actual outer triangle excludes a backing hit.
 * @param batch - Actual combined Glass draw. @param part - Reference slot.
 * @param exterior - Known outward half-space, independent of worker normals.
 * @returns A bounded normal ray through the triangle's interior. */
function probe(batch: SiteBatch, part: SitePartRange, exterior: Vector3) {
  const read = (i: number) => Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
  let point: Vector3 | undefined;
  let best = 0;
  for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i += 3) {
    const a = read(i),
      b = read(i + 1),
      c = read(i + 2);
    const area = Vector3.Dot(Vector3.Cross(b.subtract(a), c.subtract(a)), exterior);
    if (area > best) {
      point = a
        .add(b)
        .add(c)
        .scale(1 / 3);
      best = area;
    }
  }
  if (!point) throw Error("No outward surface");
  const p = point.add(exterior.scale(0.04));
  const eye: SitePoint = [p.x, p.y, p.z];
  const aim: SitePoint = [-exterior.x, -exterior.y, -exterior.z];
  return [eye, aim, 0.041] as const;
}

/** @param source - Completed, joined and issued materialization.
 * @param plan - Independent frame authority. Return a check for a second,
 * deliberately unissued copy so the test can observe a failed terminal join. */
export async function inspectOptics(source: SiteGeometry, plan: SitePlan) {
  const legacy = structuredClone(source);
  // A reference to the range object is NOT the credential. Keep the actual
  // indexed stream, with detached records as when a draw view is adapted.
  const live = {
    ...source,
    batches: source.batches.map((b) => ({ ...b, parts: b.parts.map((r) => ({ ...r })) })),
  };
  const truck = plan.placed.find((p) => p.id === "delivery");
  if (truck?.form !== "move:Lorry") throw Error("Missing independently placed truck");
  const angle = (sitePose(truck, plan.cellSize).turn * Math.PI) / 2;
  const forward = new Vector3(Math.sin(angle), 0, Math.cos(angle));
  const glass = live.batches.find((b) =>
    b.parts.some((r) => r.owner === truck.id && r.part === mirror),
  );
  if (glass?.material !== "glass") throw Error("Missing shared native substrate");
  const plate = glass.parts.find((r) => r.part === mirror);
  const pane = glass.parts.find((r) => r.part === windscreen);
  if (!plate || !pane) throw Error("The pair did not share the actual draw");
  const lens = probe(glass, plate, forward.negate());
  const street = probe(glass, pane, forward);
  const signal = new AbortController().signal;
  const measured = await readSiteSurfaces(live, plan, signal);
  const original = await readSiteSurfaces(legacy, plan, signal);
  if (!measured || !original) throw Error("No stock contact");
  expect(original.inspect(...lens)).toBeNull();
  expect(measured.inspect(...lens)).toEqual(plate);
  expect(measured.inspect(...street)).toBeNull();
  expect(siteRangeBehavior(glass, plate)).toEqual({ solid: true, opaque: true });
  expect(siteRangeBehavior(glass, pane)).toEqual({ solid: true, opaque: false });
  expect(() => siteRangeBehavior(glass, { ...plate, part: pane.part })).toThrow(
    "Stale site optical",
  );
  // No substrate inference or new collider proxy. Compare complete real
  // position and index bytes, including the plate and the glass divider.
  expect(measured.contacts.map((c) => c.owner)).toEqual(original.contacts.map((c) => c.owner));
  for (const [i, body] of measured.contacts.entries()) {
    const old = original.contacts[i];
    if (!old) throw Error("Missing original body");
    for (const key of ["positions", "indices"] as const)
      expect(Buffer.from(body[key].buffer).equals(Buffer.from(old[key].buffer))).toBe(true);
  }
  let terrain = 0,
    plant = 0;
  for (const batch of live.batches)
    for (const run of batch.parts)
      if (run.owner !== truck.id) {
        const raw = siteSurfaceBehavior(batch.material, run.part);
        const now = siteRangeBehavior(batch, run);
        if (now.opaque !== raw.opaque || now.solid !== raw.solid) throw Error("Foreign override");
        if (run.owner === null) terrain++;
        if (run.owner === "artisan") plant++;
      }
  expect(terrain).toBeGreaterThan(0);
  expect(plant).toBeGreaterThan(0);

  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const finish = new PBRMaterial("dry optical test", scene);
    const visuals = new Map<Mesh, SiteBatch>();
    for (const b of live.batches) {
      const mesh = new Mesh("original", scene);
      upload(mesh, b, finish);
      visuals.set(mesh, b);
    }
    expect(inspectResident(visuals, ...lens)).toEqual(plate);
    expect(inspectResident(visuals, ...street)).toBeNull();
  } finally {
    engine.dispose();
  }
  return (page: SiteGeometry) => {
    const batch = page.batches.find((b) => b.parts.some((r) => r.part === mirror));
    if (!batch) throw Error("Missing control mirror");
    return siteRangeBehavior(batch, plate).opaque;
  };
}
