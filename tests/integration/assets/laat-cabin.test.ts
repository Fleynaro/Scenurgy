import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  type PreparedAsset,
  type ProviderData,
  type GalleryBuilder,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeInspection,
  inspectionManifest,
  linkInspection,
} from "@scenurgy/star-wars-pack/spacecraft/laat-cabin";
import { composePoses } from "@scenurgy/asset-sdk";
import {
  axisHit,
  budget,
  draws,
  geometryDigest,
  triangleCount,
  witness,
  fixture,
} from "./starship-probes";
/** Pin the opt-in inspection edition; never mutate the live save lock. */
async function setup() {
  const manifest = await inspectionManifest();
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const scope = { setting: starWarsSetting };
  const operation = new AssetRegistry(catalog, [linkInspection(pin)]).open(
    "star-wars:Gunship",
    "star-wars:laatGunship",
    scope,
  );
  const frame = parseDurableId("fixture:flight", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    writerEpoch: 1,
    revision: 0,
    branch: parseLocalId("root", ""),
    job: parseLocalId("laat", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "fleet/escort",
    seed: parseWorldSeed(1729),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, -16, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}
/** Resolve a real attachment through its owner. The two parent assemblies
 * have their origins at the ship datum, but the seats themselves do not. */
function port(recipe: PreparedAsset, name: string) {
  const c = recipe.construction;
  const a = c.attachments.find((t) => t.id === name);
  if (!a) throw Error("Missing frame: " + name);
  const seat = c.parts.find((q) => q.id === a.part);
  if (!seat) throw Error("Missing seat: " + name);
  expect(a.part).toBe(name.slice(0, name.indexOf(".")) + ".seat");
  const owner = c.parts.find((q) => q.id === seat.parent);
  if (!owner) throw Error("Missing station parent: " + name);
  return composePoses(owner.pose, composePoses(seat.pose, a.pose));
}

it("cuts a real cockpit tub and retains a direct view from all four empty seats through the corresponding window", async () => {
  const { prepare, build } = await setup();
  for (const p of [
    { length: 17.69 },
    { length: 14, forwardSlide: -5, upperSlide: 5, podSlide: 4, panelArc: 48, bolsterWidth: 56 },
    { length: 22, forwardSlide: 5, upperSlide: -5, podSlide: -4, panelArc: 16, bolsterWidth: 46 },
  ]) {
    const recipe = await prepare(p),
      k = p.length / 17.69;
    expect(recipe.construction.attachments).toHaveLength(9);
    const upper = port(recipe, "upper.seat").position,
      forward = port(recipe, "forward.seat").position;
    expect(upper[1] - forward[1]).toBeGreaterThan(0.6 * k);
    expect(forward[2] - upper[2]).toBeGreaterThan(2 * k);
    for (const level of [0, 1, 2] as const) {
      const built = await build(recipe, level),
        all = draws(recipe, built);
      expect(validateBuiltAsset(recipe, built).bytes).toBeLessThan(3900000);
      expect(triangleCount(built)).toBeLessThan(([50000, 22000, 6500] as const)[level]);
      expect(new Set(all.map((q) => q.part))).toEqual(
        new Set(recipe.construction.lods[level]?.exactParts),
      );
      for (const name of ["forward", "upper", "port", "starboard"]) {
        const frame = port(recipe, name + ".eye"),
          seat = port(recipe, name + ".seat");
        const [x, y, z] = frame.position;
        expect(frame.rotation).toEqual([0, 0, 0, 1]);
        const bottom = axisHit(all, x + 0.012 * k, z, 1, 1, y);
        expect(bottom?.part).toBe(name + ".seat");
        expect(bottom?.height).toBeCloseTo(seat.position[1], 5);
        // The pod has a real structural hoop above the centreline. Probe
        // clear of that crown and its gold cap, rather than through it.
        const top = axisHit(
          all,
          x + 0.012 * k,
          z + (name === "port" || name === "starboard" ? 0.23 * k : 0),
          1,
          -1,
          y,
        );
        expect(top?.part).toBe(name + ".pane");
        const sight = axisHit(all, x + 0.012 * k, y, 2, -1, z);
        expect(sight?.part).toBe(name + ".pane");
        expect((sight?.height ?? 0) - z).toBeGreaterThan(0.52 * k);
        const optical = recipe.construction.slots.find((s) => s.part === name + ".pane")?.optical;
        expect(optical?.kind).toBe("transmissive");
        const prefix = name + ".";
        if (level < 2)
          for (const role of ["crown", "readout", "leftGrip", "rightGrip", "frame"])
            expect(all.some((q) => q.part === prefix + role)).toBe(true);
        // An invisible solid can spoil a geometrically empty cabin just
        // as surely as an old strip of plating through the seat cushion.
        const cp = recipe.construction;
        for (const c of cp.colliders) {
          if (c.response === "none") continue;
          const node = cp.parts.find((t) => t.id === c.part);
          if (!node) throw Error("Missing collider owner " + c.id);
          const v = composePoses(node.pose, c.pose).position;
          if (c.shape.kind !== "box" || c.pose.rotation[2] !== 0) continue;
          const half = c.shape.size;
          const outside = ([0, 1, 2] as const).some(
            (axis) => Math.abs(frame.position[axis] - v[axis]) > half[axis] / 2,
          );
          expect(outside, c.id).toBe(true);
        }
      }
    }
  }
});

it("does not install the new drawing over a World or temple provider and reproduces a cold inspection build", async () => {
  const historical = await fixture("laat"),
    old = await historical.prepare();
  expect(old.construction.attachments.map((p) => p.id)).toEqual(["boarding"]);
  expect(old.construction.colliders.some((c) => c.id === "canopy.front")).toBe(true);
  expect(starWarsManifest.symbols.some((d) => d.id.startsWith("star-wars:laatCabin."))).toBe(false);
  const { prepare, build } = await setup();
  const recipe = await prepare(),
    oldMesh = await historical.build(old, 0),
    drawing = await build(recipe, 0);
  expect(recipe.digest).not.toBe(old.digest);
  // Rendered independently with the pre-refit v1 writer (415c3ed):
  // hash ownership, indices, positions and normals, not the pack digest.
  expect(geometryDigest(oldMesh)).toBe(
    "edcfacbc1bcb1a09f410b27739a834e93d5b7022ee07b7fb29defe0c03532664",
  );
  for (const part of ["cabin", "portWing", "starboardWing"]) {
    const only = (b: typeof drawing) =>
      geometryDigest({ ...b, geometry: b.geometry.filter((g) => g.id.startsWith(part + ".")) });
    expect(only(drawing)).toBe(only(oldMesh));
  }
  // The refit now groups each moving side panel and rear lens into a
  // dedicated surface range. Compare every oriented triangle (including
  // original draw, mapping and normals) independent of that range order.
  // The unchanged historical copy above must still match its exact digest.
  const stock = (mesh: typeof drawing) =>
    mesh.geometry
      .filter((g) => g.id.startsWith("doors.") || g.id.startsWith("nacelles."))
      .flatMap((g) =>
        Array.from({ length: g.indices.length / 3 }, (_, i) => {
          const corners = Array.from(g.indices.subarray(3 * i, 3 * i + 3), (j) => [
            ...g.positions.subarray(j * 3, j * 3 + 3),
            ...g.normals.subarray(j * 3, j * 3 + 3),
            ...(g.mapping.kind === "uv0"
              ? g.mapping.uv.subarray(j * 2, j * 2 + 2)
              : [g.mapping.metresPerUnit]),
          ]);
          return JSON.stringify([g.id, g.mapping.kind, corners]);
        }),
      )
      .sort();
  expect(stock(drawing)).toEqual(stock(oldMesh));
  expect(geometryDigest(await build(structuredClone(recipe), 0))).toBe(geometryDigest(drawing));
  expect(
    recipe.construction.colliders.some((c) =>
      ["canopy.front", "canopy.rear", "pods.left", "pods.right"].includes(c.id),
    ),
  ).toBe(false);
  for (const bad of [
    { panelArc: NaN },
    { podSlide: 5 },
    { forwardSlide: undefined },
    { upperSlide: -5.001 },
    { glasing: 50 },
    { sidePods: 1 },
  ])
    expect(() => decodeInspection(bad)).toThrow();
});

it("uses one Gallery card for all seat cameras and omits the complete side assembly when removed", async () => {
  const gunships = cards.filter((c) => c.id === "laat-gunship");
  expect(gunships).toHaveLength(1);
  const card: GalleryBuilder | undefined = gunships[0];
  if (!card) throw Error("Missing LAAT/i gallery card");
  const { prepare } = await setup();
  const tweaks = {
    length: 15.34,
    upperSlide: 4,
    forwardSlide: -2,
    podSlide: 3,
    podOpacity: 27,
    canopyOpacity: 13,
  };
  const recipe = await prepare(tweaks);
  const values = { ...card.presets[0]?.values, ...tweaks };
  for (const view of ["forward", "upper", "observer", "portObserver"]) {
    const model = await card.build(checkedGalleryValues(card, { ...values, view }));
    const eye = port(
      recipe,
      (view === "observer" ? "starboard" : view === "portObserver" ? "port" : view) + ".eye",
    );
    const camera = model.stage?.camera;
    if (!camera) throw Error("No on-board camera");
    for (const i of [0, 1, 2] as const) expect(camera[i]).toBeCloseTo(eye.position[i], 6);
    expect(camera[5]).toBeGreaterThan(camera[2]);
    expect(model.meshes.find((m) => m.material === "star-wars:laat-clear")?.opacity).toBeCloseTo(
      0.27,
    );
    expect(
      model.meshes.find((m) => m.material === "star-wars:laatCabin.glass")?.opacity,
    ).toBeCloseTo(0.13);
  }
  const bare = await prepare({ ...tweaks, sidePods: false });
  expect(bare.construction.attachments.map((t) => t.id)).toEqual([
    "boarding",
    "forward.seat",
    "forward.eye",
    "upper.seat",
    "upper.eye",
  ]);
  expect(bare.construction.parts.some((t) => t.id === "pods" || t.parent === "pods")).toBe(false);
  const noPod = await card.build(
    checkedGalleryValues(card, { ...values, view: "observer", sidePods: false, displayPower: 0 }),
  );
  expect(noPod.stage?.camera).toBeUndefined();
  expect(noPod.meshes.some((m) => m.material === "star-wars:laat-clear")).toBe(false);
  expect(
    noPod.meshes
      .filter((m) => m.material.startsWith("star-wars:laatCabin."))
      .some((m) => m.emission),
  ).toBe(false);
});

const installed: GalleryBuilder | undefined = cards.find((c) => c.id === "laat-gunship");
if (!installed) throw Error("Missing LAAT/i gallery card");
it.each(installed.presets)(
  "thins $name under all three geometry leases without losing the cockpit",
  async (row) => {
    let previous = 50000;
    for (const lod of ["near", "mid", "far"]) {
      const model = await installed.build(checkedGalleryValues(installed, { ...row.values, lod }));
      const triangles = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(triangles).toBeLessThan(previous);
      expect(model.meshes.length).toBeLessThan(100);
      expect(model.meshes.some((m) => m.material === "star-wars:laatCabin.glass")).toBe(true);
      expect(model.meshes.some((m) => m.material === "star-wars:laat-clear")).toBe(
        row.values.sidePods,
      );
      previous = triangles;
    }
  },
  16000,
);
