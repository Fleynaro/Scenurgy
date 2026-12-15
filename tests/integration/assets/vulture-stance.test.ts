import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { compileRigidStroke } from "@scenurgy/asset-sdk/mechanisms";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import {
  buildVultureDroid,
  vultureDroidGallery as card,
} from "@scenurgy/star-wars-pack/spacecraft/vulture-droid";
import type { Vec3 } from "@scenurgy/contracts";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

/** @param model - Actual worker partition; every motion group may include
 * multiple semantic children. @returns Distinct vertices per source owner. */
function witnesses(model: GalleryModel) {
  const vertices = new Map<string, Vec3[]>();
  for (const m of model.meshes) {
    for (const f of m.surfaces ?? []) {
      const id = f.sourcePart ?? f.part;
      const points = vertices.get(id) ?? [];
      for (const i of new Set(m.indices.subarray(f.firstIndex, f.firstIndex + f.indexCount))) {
        points.push([
          Number(m.positions[3 * i]),
          Number(m.positions[3 * i + 1]),
          Number(m.positions[3 * i + 2]),
        ]);
      }
      vertices.set(id, points);
    }
  }
  return vertices;
}

/** For a closed head the top of the inner slide should finish between
 * its lower and upper skins. Use actual triangle intersections at the
 * mast centre; comparing the vertical envelopes would miss a tilted nose.
 * @param model - The plotted surface streams, including fracture aliases.
 * @param crown - Current head frame. @param ring - Actual upper mast ring. */
function fitted(model: GalleryModel, crown: Parameters<typeof applyPose>[1], ring: Vec3[]) {
  const x = ring.reduce((n, v) => n + v[0], 0) / ring.length;
  const z = ring.reduce((n, v) => n + v[2], 0) / ring.length;
  let low = Infinity,
    high = -Infinity;
  for (const m of model.meshes) {
    const at = (i: number) => {
      const j = 3 * Number(m.indices[i]);
      return applyPose(
        [Number(m.positions[j]), Number(m.positions[j + 1]), Number(m.positions[j + 2])],
        crown,
      );
    };
    for (const f of m.surfaces ?? []) {
      if ((f.sourcePart ?? f.part) !== "vulture.dome") continue;
      for (let i = f.firstIndex; i < f.firstIndex + f.indexCount; i += 3) {
        const [ax, ay, az] = at(i),
          [bx, by, bz] = at(i + 1),
          [cx, cy, cz] = at(i + 2);
        const d = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (Math.abs(d) < 1e-12) continue;
        const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / d;
        const v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / d;
        if (u < -1e-7 || v < -1e-7 || u + v > 1.0000001) continue;
        const y = ay + u * (by - ay) + v * (cy - ay);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
  }
  const top = ring[0]?.[1] ?? NaN;
  expect(top).toBeGreaterThan(low);
  expect(top).toBeLessThan(high);
}

/** @param model - A generated standalone projection.
 * Test the whole analytical sweep of the actual production vertices; four
 * endpoint samples alone miss the rear blade passing through vertical. */
function check(model: GalleryModel) {
  expect(model.rig).toBeUndefined();
  const manifest = model.mechanisms,
    c = manifest?.controls[0];
  if (!manifest || !c || manifest.controls.length !== 1)
    throw Error("Expected one standing actuator");
  expect(c).toMatchObject({ id: "stance", initial: 0, endpointLabels: ["Flight", "Standing"] });
  const points = witnesses(bindMechanisms(model));
  const state = createMechanismState(manifest);
  state.setTarget(c, 1, 0);
  const end = c.durationTicks;
  const poses = state.poses(end);
  const feet = new Set<string>();
  let min = Infinity,
    head = -Infinity,
    core = -Infinity;
  for (const [id, vertices] of points) {
    if (id.endsWith(".pad") && !id.includes(".lower.")) continue; // Optional fixed display post.
    const path = c.outputs.filter((o) => o.part === id);
    const sweep = compileRigidStroke(path, c.initial);
    const pose = poses.find((p) => p.part === id);
    if (!sweep || !pose) throw Error("Missing rigid travel for " + id);
    for (const v of vertices) {
      min = Math.min(min, sweep(v).min[1]);
      const [x, y, z] = applyPose(v, { position: pose.translation, rotation: pose.rotation });
      if (y < 0.00001) {
        feet.add(id);
        if (x < 0 !== id.includes(".port.") || z > 0 !== id.includes(".upper."))
          throw Error("Crossed or reversed foot: " + id);
      }
      if (id === "vulture.dome.port") head = Math.max(head, y);
      if (id === "vulture.body.band") core = Math.max(core, y);
    }
  }
  const inner = poses.find((p) => p.part === "vulture.mast.inner"),
    crown = poses.find((p) => p.part === "vulture.dome");
  if (!inner || !crown) throw Error("Incomplete head support");
  const mast = points.get(inner.part) ?? [];
  const top = Math.max(...mast.map((v) => v[1]));
  const ring = mast
    .filter((v) => v[1] === top)
    .map((v) => applyPose(v, { position: inner.translation, rotation: inner.rotation }));
  fitted(model, { position: crown.translation, rotation: crown.rotation }, ring);
  expect(min).toBeGreaterThan(-0.00001);
  expect(feet).toEqual(
    new Set(
      ["port", "starboard"].flatMap((side) =>
        ["upper", "lower"].map((k) => "vulture." + side + "." + k + ".toe"),
      ),
    ),
  );
  expect(head - core).toBeGreaterThan(0.1);
  state.setTarget(c, 0, end);
  expect(
    state.poses(end * 2).every((p) => p.translation.every((v) => v === 0) && p.rotation[3] === 1),
  ).toBe(true);
}

it.each([0, 1, 2])("folds smoothly to four deck contacts at LOD %i", async (lod) => {
  for (const patch of [
    {},
    {
      length: 8.6,
      span: 4.9,
      lobeWidth: 1.16,
      scale: 0.2,
      legSpread: 31,
      camber: 1.2,
      neckLift: 0.41,
      headNod: 24,
    },
    {
      length: 5.8,
      span: 7.6,
      height: 2.45,
      cleft: 0.45,
      taper: 0.87,
      scale: 2,
      legSpread: 16,
      neckLift: 0.59,
      headNod: 4,
    },
  ]) {
    const model = await card.build({ ...card.presets[0]?.values, lod, ...patch });
    check(model);
  }
});

it("keeps inspection brackets grounded, selects actual colourways and refines close curves", async () => {
  const buildGeometry = card.buildGeometry?.bind(card);
  if (!buildGeometry) throw Error("Missing independent geometry control");
  const p = card.presets[0]?.values;
  const counts: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const m = await buildGeometry({ ...p, standHeight: 1.38 }, { geometryQuality });
    expect(m.mechanisms?.controls[0]?.outputs.some((o) => o.part.includes(".pad"))).toBe(false);
    counts.push(Number(m.facts?.Triangles));
  }
  expect(counts.every((n, i) => n > (counts[i - 1] ?? 0) && n <= 36000)).toBe(true);
  const bronze = card.presets.find((p) => p.name === "Trade Federation");
  if (!bronze || !p) throw Error("Missing reference livery");
  const blue = await card.build(p),
    warm = await card.build(bronze.values);
  const decorated = (model: GalleryModel) =>
    Array.from(witnesses(model).keys()).some((k) => k.includes(".pennant"));
  expect(decorated(blue)).toBe(true);
  expect(decorated(warm)).toBe(false);
  expect(blue.meshes.map((m) => m.color)).not.toEqual(warm.meshes.map((m) => m.color));
  // The hangar uses the bare placement provider rather than the first Gallery
  // preset. Updating the standalone presentation must not repaint that scene.
  const legacy = card.presets.find((p) => p.name === "Invisible Hand");
  if (!legacy) throw Error("Missing hangar livery");
  const parked = await buildVultureDroid(),
    gallery = await card.build(legacy.values);
  expect(parked.meshes.map((m) => m.color)).toEqual(gallery.meshes.map((m) => m.color));
  expect(decorated(parked)).toBe(false);
});

it("keeps an autonomous flight start, fitted optical circuit and real damage stock", async () => {
  const { model, pilot, groups } = await buildFlight("vulture-droid", { damage: true });
  expect(pilot).toBeUndefined();
  expect(groups[0]?.anchors.length).toBe(4);
  expect(model.emissionControls?.some((c) => c.label === "Optical lenses")).toBe(true);
  expect(createGalleryDamageSession(model).scale).toBeGreaterThan(0);
  check(model);
});
