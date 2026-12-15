import { expect, it } from "vitest";
import { GallerySurfaceMapBudget, type GalleryMesh } from "@scenurgy/asset-sdk";
import { pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { buildUrban } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";

/** Inject an arbitrary public stock supplier into genuine frontage projection.
 * The only internal behaviour asserted here is the transfer identity that a
 * worker and the receiving page can both see in the final meshes. */
async function share(meshes: GalleryMesh[]) {
  const map: VectorMap = {
    mode: "exterior",
    version: 1,
    seed: 851,
    context: { era: "modern", density: 0.86, urbanSpread: 1, warmth: 0.8 },
    features: [
      {
        kind: "area",
        role: "city",
        id: "resident",
        points: [
          { x: -384, z: -384 },
          { x: 384, z: -384 },
          { x: 384, z: 384 },
          { x: -384, z: 384 },
        ],
      },
    ],
  };
  const page = { x: -4, z: 0 };
  const { instances } = await buildUrban(
    {
      map,
      page,
      bounds: pageBounds(page),
      lod: 0,
      reservations: [],
      contextAt: () => map.context ?? {},
      resolve: ({ classId }) =>
        Promise.resolve({
          asset: {
            classId,
            providerId: "tiny",
            params: {},
            meshes,
            min: { x: 0, y: 0, z: 0 },
            max: { x: 1, y: 1, z: 1 },
          },
        }),
    },
    surfaceFor(map),
  );
  const house = instances.find((i) => i.classId === "house");
  if (!house) throw Error("Missing frontage");
  return house.meshes;
}

function source(): GalleryMesh {
  return {
    part: "fence",
    material: "stone",
    color: [0.3, 0.35, 0.4],
    positions: new Float32Array(24),
    normals: new Float32Array(24),
    indices: new Uint16Array(36),
    surfaceMap: { width: 8, height: 4, rgba: new Uint8Array(128), uv: new Float32Array(16) },
    surfaces: [
      {
        firstIndex: 0,
        indexCount: 36,
        part: "post",
        slot: "stone" as NonNullable<GalleryMesh["surfaces"]>[number]["slot"],
      },
    ],
  };
}

it("shares only identical static stock, preserving deformed positions and per-part bindings", async () => {
  const a = source(),
    b = source(),
    c = source();
  b.positions[9] = 1;
  if (!a.surfaceMap || !c.normals || !c.surfaceMap || !c.surfaces?.[0])
    throw Error("Missing fixture");
  c.normals[16] = 1;
  c.surfaceMap.rgba[87] = 12;
  const [x, y, z, entry] = await share([
    a,
    b,
    c,
    { ...c, surfaces: [{ ...c.surfaces[0], windowRoom: 7 }] },
  ]);
  expect(y?.positions).toBe(b.positions);
  expect(y?.normals).toBe(x?.normals);
  expect(y?.indices).toBe(x?.indices);
  expect(y?.surfaces?.[0]).toBe(x?.surfaces?.[0]);
  expect(y?.surfaceMap?.rgba).toBe(x?.surfaceMap?.rgba);
  expect(z?.normals).not.toBe(x?.normals);
  expect(z?.surfaceMap?.rgba).not.toBe(x?.surfaceMap?.rgba);
  expect(entry?.surfaces?.[0]?.windowRoom).toBe(7);
  expect((await share([b]))[0]?.indices).not.toBe(x?.indices);
});

it("never interns identical pixels with incompatible layouts", async () => {
  const budget = new GallerySurfaceMapBudget();
  const request = [{}, { width: 4, height: 8 }, { alpha: true }, { repeatV: true as const }].map(
    (patch) => {
      const m = source();
      if (!m.surfaceMap) throw Error("Missing pixels");
      return { ...m, surfaceMap: { ...m.surfaceMap, ...patch } };
    },
  );
  for (const copy of await share(request))
    expect(budget.bytes(copy.surfaceMap, 8)).toBeGreaterThan(0);
});
