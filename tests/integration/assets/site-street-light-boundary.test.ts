import { assert, expect, it } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { applyPose, sealAssetRecipe } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  nativeGroundFixture,
  siteRangeBehavior,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { fixtures, streetscape, streetscapeManifest } from "@scenurgy/streetscape-pack";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const signal = new AbortController().signal;
/** Separate horizontal and cap directions. This finite probe is not a cone or lux proof. */
const directions: readonly Vec3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, 1, 0],
  [0, -1, 0],
];

const project: SiteSketch = {
  size: 14,
  cellSize: 3,
  style: { period: 0.61, richness: 0.41, hue: 184 },
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  courses: [
    {
      id: "approach",
      layer: "road",
      vertices: [
        [2, 7],
        [11, 7],
      ],
    },
  ],
  items: [
    {
      id: "hanging",
      form: "street-fixtures:StreetLight",
      uses: ["light"],
      pin: [3, 5],
      style: { period: 0.15, richness: 0.28, hue: 43 },
    },
    {
      id: "upright",
      form: "street-fixtures:StreetLight",
      uses: ["light"],
      pin: [9, 9],
      style: { period: 0.82, richness: 0.72, hue: 215 },
    },
  ],
  links: [],
};

function moved(a: Vec3, direction: Vec3, metres: number): Vec3 {
  return [a[0] + direction[0] * metres, a[1] + direction[1] * metres, a[2] + direction[2] * metres];
}

/** Independent indexed exit probe. Nominal mount coordinates and bbox extents
 * alone cannot prove if the real displayed chamber obstructs the ray. */
function nearest(
  mesh: SiteGeometry,
  origin: Vec3,
  direction: Vec3,
  range: number,
  lens?: { owner: string; part: string },
) {
  const ray = new Ray(new Vector3(...origin), new Vector3(...direction), range),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let best: { part: string; owner: string | null; distance: number } | undefined;
  for (const batch of mesh.batches) {
    const vertex = (i: number, into: Vector3) => {
      const k = 3 * Number(batch.indices[i]);
      return into.set(
        Number(batch.positions[k]),
        Number(batch.positions[k + 1]),
        Number(batch.positions[k + 2]),
      );
    };
    for (const run of batch.parts) {
      if (
        (lens && (run.owner !== lens.owner || run.part !== lens.part)) ||
        !siteRangeBehavior(batch, run).opaque
      )
        continue;
      const end = 3 * (run.firstFace + run.faceCount);
      for (let i = 3 * run.firstFace; i < end; i += 3) {
        const hit = ray.intersectsTriangle(vertex(i, a), vertex(i + 1, b), vertex(i + 2, c));
        if (hit && hit.distance > 0.001 && hit.distance < (best?.distance ?? range))
          best = { owner: run.owner, part: run.part, distance: hit.distance };
      }
    }
  }
  return best;
}

it("bounds an exterior diffuser probe but never treats a retained lamp datum as a physical source", async () => {
  const kit = await bundledSite();
  const root = {
    world: parseDurableId("lamp:survey", ""),
    timeline: parseDurableId("lamp:local", ""),
    seed: parseWorldSeed(63901),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const writer = new WorldJournal(root);
  const host = await installedWorldGeneration();
  const result = await host.handle(writer, canonicalJson(siteDraft(root, project)), signal);
  assert(result.kind === "Committed", canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
  const before = cold.snapshot();
  for (const detail of ["near", "far"] as const) {
    const { request, plan, readback, decisions } = await restoreSite(
      cold,
      undefined,
      kit,
      undefined,
      {
        signal,
        detail,
        maxBytes: 3 * 1024 * 1024,
      },
    );
    expect(plan.placed).toHaveLength(2);
    expect(plan.tiles.filter(({ road }) => road)).toHaveLength(10);
    expect(decisions.every(({ uses }) => uses.includes("site:Light"))).toBe(true);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const receipt = readback?.open(request, plan, root.catalog, detail, signal);
    assert(receipt);
    receipt.accept(0, mesh);
    expect(receipt.finish(mesh)).toBeGreaterThan(0);
    const optics = detail === "near" ? await readSiteSurfaces(mesh, plan, signal) : undefined;
    if (detail === "near") assert(optics);
    const half = (plan.size * plan.cellSize) / 2;
    for (const item of plan.placed) {
      const fragment = cold.read().asset(parseDurableId("site:" + item.id, ""));
      const recipe = kit.stock.form(item.form);
      assert(fragment && recipe);
      expect(fragment.recipe.provider).toBe(recipe.provider);
      expect(Object.hasOwn(fragment.recipe.construction, "emitters")).toBe(false);
      const read = nativeGroundFixture(recipe);
      assert(read);
      // Finishes may depend on the stock subseed; lamp dimensions and datums
      // do not. Each native port must still match attributed cold geometry.
      const native = read(item.style, plan.seed, detail === "near" ? 1 : 2);
      const mounts = native.construction.attachments.filter(({ id }) => id !== "mount.shoulder");
      expect(mounts).toHaveLength(2);
      for (const mount of mounts) {
        expect(mount).toMatchObject({ contract: "streetscape:datum", required: false });
        const point = moved(applyPose(mount.pose.position, fragment.pose), [1, 0, 1], -half),
          part = mount.id.slice("mount.".length) + ".diffuser.lens",
          slot = native.construction.slots.find(({ id }) => id === part);
        expect(slot).toMatchObject({
          substance: "streetscape:substance.diffuser",
          optical: { kind: "opaque" },
        });
        const faces = mesh.batches.find(
          ({ material, parts }) =>
            material === "light" && parts.some((r) => r.owner === item.id && r.part === part),
        );
        const run = faces?.parts.find((r) => r.owner === item.id && r.part === part);
        assert(faces && run);
        expect(siteRangeBehavior(faces, run)).toMatchObject({ opaque: true, solid: true });
        let exterior = false;
        for (const direction of directions) {
          // The ordinary native (near) line-of-sight backend agrees with the
          // independent raw triangle probe: the nominal source is boxed in.
          const source = { owner: item.id, part },
            label = canonicalJson({ ...source, detail, direction }),
            first = nearest(mesh, point, direction, 0.65),
            shell = first?.part === part ? first : nearest(mesh, point, direction, 0.65, source);
          expect(first, label).toMatchObject({ owner: item.id });
          expect(shell, label).toMatchObject(source);
          assert(first && shell);
          // Guards and collars may enter the same ray before the closed lens;
          // demonstrate the lens exit independently before accepting any such
          // first blocker as evidence of obstruction inside the whole fixture.
          if (optics)
            expect(optics.inspect(point, direction, 0.65), label).toMatchObject({
              owner: item.id,
            });
          if (direction[1] || first.part !== part) continue;
          // Only a geometric possibility: find a real face with local free
          // space outside it. This doesn't award a lamp or a photometric beam.
          const outside = moved(point, direction, first.distance + 0.04);
          const inward = moved([0, 0, 0], direction, -1);
          const back = nearest(mesh, outside, inward, 0.08);
          if (
            back?.owner === item.id &&
            back.part === part &&
            !nearest(mesh, outside, direction, 0.28)
          ) {
            expect(back.distance).toBeCloseTo(0.04, 5);
            exterior = true;
          }
        }
        expect(exterior, item.id + "/" + part + "/" + detail).toBe(true);
      }
    }
  }
  expect(cold.snapshot()).toEqual(before);
}, 20_000);

it("refuses a photometric record added to an unchanged pinned Streetscape recipe", async () => {
  const digest = await canonicalHash(streetscapeManifest);
  const provider = streetscape.current
    .link({ namespace: "streetscape", version: streetscapeManifest.version, digest })
    .find(({ id }) => id === "streetscape:make.street-light");
  assert(provider);
  const entry = fixtures.find(({ id }) => id === "street-light");
  assert(entry);
  const frames = { height: 4.15, arms: 0, central: true, spread: 31, width: 0.45 };
  const dark = entry.native.buildNative({ ...frames, emission: 0 }, 1),
    lit = entry.native.buildNative({ ...frames, emission: 1.4 }, 1);
  expect(dark.palette["streetscape:finish.light"]?.emission).toBe(0);
  expect(lit.palette["streetscape:finish.light"]?.emission).toBe(1.4);
  expect(lit.construction).toEqual(dark.construction);
  expect(lit.geometry).toEqual(dark.geometry);
  const op = provider.open(),
    frame = parseDurableId("lamp:fixture", ""),
    job = parseLocalId("verify", ""),
    token = {
      world: frame,
      timeline: frame,
      session: frame,
      revision: 0,
      writerEpoch: 1,
      branch: job,
      job,
    },
    budget = { work: 24, bytes: 2 * 1024 * 1024, triangles: 32000 },
    control = { signal };
  const result = await op.prepare(
    {
      frame,
      feature: "axial",
      reads: [],
      scope: { min: [-5, 0, -5], max: [5, 12, 5] },
      catalog: digest,
      dependencyFingerprint: digest,
      seed: parseWorldSeed(793),
      budget,
      token,
      params: { ...frames, emission: 1.4 },
    },
    control,
  );
  assert(result.kind === "Witness");
  const { digest: original, ...recipe } = result.value;
  const built = await op.build({ prepared: result.value, level: 1, token, budget }, control);
  expect(built.kind).toBe("Witness");
  const copied = await sealAssetRecipe({
    ...recipe,
    construction: {
      ...recipe.construction,
      emitters: [{ part: "apex.diffuser.lens", aperture: "mount.apex", candela: 30 }],
    },
  });
  expect(copied.digest).not.toBe(original);
  // Even a legitimate new hash over the detached bytes cannot authorize
  // either an undeclared photometric capability or different optics.
  await expect(op.build({ prepared: copied, level: 1, token, budget }, control)).rejects.toThrow(
    "Street recipe changed",
  );
});
