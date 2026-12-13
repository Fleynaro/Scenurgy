import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { composePoses, sealAssetRecipe, type GalleryMesh } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import {
  buildDroid,
  linkDroids,
  droidGallery,
  droidKinds,
  droidMount,
  droidProvider,
  droidType,
  placeDroid,
  type DroidKind,
} from "@scenurgy/star-wars-pack/props/droids";
import { axisHit, budget, draws, geometryDigest, witness } from "./starship-probes";

const levels = [0, 1, 2] as const,
  modes = ["near", "mid", "far"] as const;
const cards = droidGallery(starWarsManifest);
/** @param kind - One independent installed operation.
 * @returns A new pinned registry; a room or World cannot supply hidden defaults. */
async function fixture(kind: DroidKind) {
  const digest = await canonicalHash(starWarsManifest);
  const pin = { namespace: starWarsManifest.namespace, version: starWarsManifest.version, digest };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (p) => Promise.resolve(p.digest === digest ? bytes : undefined),
  });
  const registry = new AssetRegistry(catalog, linkDroids(pin));
  const op = registry.open(droidType(kind), droidProvider(kind), { setting: starWarsSetting });
  const frame = parseDurableId("fixture:droids", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("prop", ""),
  };
  const input = {
    frame,
    budget,
    token,
    catalog: catalog.lock,
    params: {},
    seed: parseWorldSeed(192),
    scope: { min: [-5, -5, -5], max: [5, 5, 5] } as const,
    feature: "fixture/droids",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
  };
  const control = { signal: new AbortController().signal };
  return { op, input, control, prepared: witness(await op.prepare(input, control)) };
}

/** @param meshes - Actual render batches, not a recipe hash.
 * @returns Bytewise fingerprint in material order. */
function signature(meshes: readonly GalleryMesh[]) {
  const h = createHash("sha256");
  for (const m of meshes) {
    if (!m.normals) throw Error("Missing palette normals");
    h.update(m.positions).update(m.normals).update(m.indices);
  }
  return h.digest("hex");
}

it.each(droidKinds)(
  "probes the actual %s optics and all landing shoes at every representation",
  async (kind) => {
    const { op, input, prepared, control } = await fixture(kind);
    const c = prepared.construction;
    expect(c.attachments).toEqual([droidMount(kind)]);
    expect(c.attachments[0]?.contract).toBe("star-wars:hand.deckMount");
    expect(c.supports).toHaveLength(2);
    const poses = new Map(c.parts.map((p) => [p.id, p.pose]));
    for (const level of levels) {
      const request = { prepared, token: input.token, budget, level };
      const built = witness(await op.build(request, control));
      const second = witness(await op.build(structuredClone(request), control));
      expect(geometryDigest(second)).toBe(geometryDigest(built));
      const rows = draws(prepared, built),
        lod = c.lods[level];
      expect(new Set(rows.map((r) => r.part))).toEqual(new Set(lod?.exactParts));
      expect(new Set(lod?.ports)).toEqual(
        new Set([...c.attachments, ...c.supports].map((p) => p.id)),
      );
      expect(built.geometry.reduce((n, m) => n + m.indices.length / 3, 0)).toBe(lod?.maxTriangles);
      for (const foot of c.supports) {
        const parent = poses.get(foot.part);
        if (!parent) throw Error("Orphaned shoe");
        const [x, y, z] = composePoses(parent, foot.pose).position;
        // Probe the supporting piece itself, not a nearby piece whose collision
        // box might happen to cover the required contact. Offset off triangulation seams.
        const hit = axisHit(
          rows.filter((r) => r.part === foot.part),
          x + 0.002,
          z - 0.003,
          1,
          -1,
        );
        expect(y).toBeCloseTo(0, 6);
        expect(hit?.height).toBeCloseTo(0, 6);
      }

      if (kind === "astromech") {
        // The red status light sits below and right of the dark main optic.
        // Intersect every batch together: a thin cover accidentally occluding
        // the lens would pass a per-part ray but fail this one.
        const eye = axisHit(rows, -0.01, 0.991, 2, 1);
        expect(eye?.part).toBe("astromech.head.eye");
        expect(eye?.appearance).toBe("star-wars:droid.finish.optic");
        expect(axisHit(rows, 0.014, 0.899, 2, 1)?.part).toBe("astromech.head.light");
        expect(axisHit(rows, 0.001, 0.337, 2, 1)?.part).toBe(
          level === 2 ? "astromech.socket" : "astromech.socket.hub",
        );
        expect(axisHit(rows, 0.003, 0.086, 2, 1)).toBeUndefined();
      } else {
        expect(axisHit(rows, 1.835, 0.039, 0, 1)?.part).toBe("b1-battle-droid.head.right.eye0");
        expect(axisHit(rows, 0.001, 1.735, 2, 1)?.part).toBe(
          level === 2 ? "b1-battle-droid.head.jaw" : "b1-battle-droid.head.tip",
        );
        expect(axisHit(rows, 0.02, 1.546, 2, 1)?.part).toBe("b1-battle-droid.yoke");
        expect(axisHit(rows, 0, 0.359, 2, 1)).toBeUndefined();
        for (const [s, side] of [
          [-1, "left"],
          [1, "right"],
        ] as const) {
          expect(axisHit(rows, s * 0.315, 0.915, 2, 1)?.part).toBe(kind + "." + side + ".hand");
          expect(axisHit(rows, s * 0.112, 0.022, 2, 1)?.part).toBe(kind + "." + side + ".sole");
        }
      }
    }
  },
  30000,
);

it.each(cards)(
  "matches $name presets, extreme values and held-out assignments at three LODs",
  async (card) => {
    const kind = droidKinds.find((k) => card.id === "droid-" + k);
    if (!kind) throw Error("Missing installed model");
    const seen = new Set<string>();
    const raw: Record<string, number | boolean>[] = [];
    for (const preset of card.presets) {
      const row: Record<string, number | boolean> = {};
      for (const [key, value] of Object.entries(preset.values)) {
        if (key === "lod") continue;
        if (typeof value === "string") throw Error("Unexpected style switch");
        row[key] = value;
      }
      raw.push(row);
    }
    let seed = 17765;
    const tick = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
    for (let i = 0; i < 100; i++) {
      const row: Record<string, number | boolean> = {};
      for (const f of card.fields) {
        if (f.kind === "range") {
          const steps = Math.round((f.max - f.min) / f.step);
          row[f.key] =
            i === 0
              ? f.min
              : i === 1
                ? f.max
                : Number((f.min + f.step * (tick() % (steps + 1))).toFixed(6));
        } else if (f.kind === "toggle")
          row[f.key] = i === 0 ? false : i === 1 ? true : tick() >= 0x80000000;
      }
      raw.push(row);
    }
    // Default plus editing examples and extrema pass through the full SDK.
    // Rotate the cheaper uncorrelated assignments over the same three levels.
    for (const [index, p] of raw.entries()) {
      let previous = Infinity;
      for (const level of levels) {
        if (index >= 5 && index % 3 !== level) continue;
        const local = buildDroid(kind, level, p);
        expect(local.bounds.min[1]).toBeCloseTo(0, 6);
        expect(local.mount).toEqual(droidMount(kind));
        expect(local.bounds.max[1]).toBeCloseTo(Number(p.height), 5);
        const bytes = local.meshes.reduce(
          (n, m) =>
            n + m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength,
          0,
        );
        expect(bytes).toBeLessThan(previous);
        expect(bytes).toBeLessThanOrEqual(local.construction.lods[level]?.maxBytes ?? 0);
        previous = bytes;
        for (const m of local.meshes)
          if (!m.positions.every(Number.isFinite) || !m.normals?.every(Number.isFinite))
            throw Error("Degenerate " + kind + " sample " + String(index));
        if (index < 5) {
          const built = await card.build({ ...p, lod: modes[level] });
          const actual = signature(built.meshes);
          expect(actual).toBe(signature(local.meshes));
          if (index < 3 && level === 0) seen.add(actual);
        }
      }
    }
    expect(seen.size).toBe(3);
  },
  30000,
);

it("updates support and hierarchy only when a real part is present", async () => {
  const { op, input, control } = await fixture("astromech");
  const c = witness(
    await op.prepare(
      { ...input, params: { thirdFoot: true, headTurn: -32, leads: false, doors: 13 } },
      control,
    ),
  );
  expect(c.construction.supports).toHaveLength(3);
  expect(c.construction.parts.some((p) => p.id.includes(".lead"))).toBe(false);
  const centre = c.construction.supports.find((p) => p.part === "astromech.centre.sole");
  if (!centre) throw Error("Missing centre contact");
  const parent = c.construction.parts.find((p) => p.id === centre.part);
  if (!parent) throw Error("Missing centre foot");
  const [x, y, z] = composePoses(parent.pose, centre.pose).position;
  expect(y).toBeCloseTo(0, 6);
  for (const level of levels) {
    const built = witness(
      await op.build({ prepared: c, level, token: input.token, budget }, control),
    );
    const hit = axisHit(draws(c, built), x + 0.006, z + 0.024, 1, -1);
    expect(hit?.part).toBe(centre.part);
    expect(hit?.height).toBeCloseTo(0, 6);
  }
  const light = buildDroid("b1-battle-droid", 0, { pack: false, band: 0, aerials: 3, look: 48 });
  const heavy = buildDroid("b1-battle-droid", 0, { pack: true, aerials: 3, look: -51 });
  expect(
    heavy.construction.parts.filter((p) => p.type === "star-wars:droid.part.antenna"),
  ).toHaveLength(3);
  for (const list of [
    light.construction.parts,
    light.construction.slots,
    light.construction.colliders,
  ])
    expect(list.some((p) => p.id.includes(".pack") || p.id.includes(".yoke"))).toBe(false);
  expect(light.construction.supports).toEqual(heavy.construction.supports);
});

it("poses the dome without moving the body and keeps individual deck slots distinct", () => {
  const scene: GalleryMesh[] = [];
  const a = placeDroid(scene, 0, "astromech", { id: "bay.a", at: [2, 0.26, -3], yaw: Math.PI });
  const b = placeDroid(
    scene,
    0,
    "astromech",
    { id: "bay.b", at: [-2, 0.26, -3], yaw: 0 },
    { headTurn: 42 },
  );
  expect(a.mount.id).toBe("bay.a.deck");
  expect(b.mount.id).toBe("bay.b.deck");
  expect(a.construction.supports).toEqual(b.construction.supports);
  expect(a.construction.parts.filter((p) => !p.id.includes(".head."))).toEqual(
    b.construction.parts.filter((p) => !p.id.includes(".head.")),
  );
  const eye = (c: typeof a.construction) =>
    c.parts.find((p) => p.id === "astromech.head.eye")?.pose.position[0];
  expect(eye(a.construction)).toBeLessThan(0);
  expect(eye(b.construction)).toBeGreaterThan(0.1);
  const slots = scene.flatMap((m) => m.surfaces?.map((s) => s.slot) ?? []);
  expect(new Set(slots).size).toBe(slots.length);
  const before = signature(scene);
  expect(() =>
    placeDroid(scene, 2, "b1-battle-droid", { id: "bay.c", at: [-3, 0, 0], yaw: NaN }),
  ).toThrow();
  expect(signature(scene)).toBe(before);
  expect(
    placeDroid([], 2, "astromech", { id: "bay.a", at: [2, 0.26, -3], yaw: Math.PI }).contact,
  ).toEqual(a.contact);
});
it("rejects a re-signed mount edit, stale work, unknown fields and missing geometry lease", async () => {
  const { op, input, control, prepared } = await fixture("astromech");
  const { digest, ...recipe } = prepared;
  const forged = await sealAssetRecipe({
    ...recipe,
    construction: {
      ...recipe.construction,
      attachments: recipe.construction.attachments.map((a) => ({ ...a, tolerance: 0.015 })),
    },
  });
  expect(forged.digest).not.toBe(digest);
  const request = { prepared, level: 0, token: input.token, budget };
  await expect(op.build({ ...request, prepared: forged }, control)).rejects.toThrow();
  await expect(op.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
  await expect(op.prepare({ ...input, params: { theme: 4 } }, control)).rejects.toThrow();
  await expect(op.prepare({ ...input, params: { petals: 6.5 } }, control)).rejects.toThrow();
  expect(
    await op.build({ ...request, budget: { ...budget, triangles: 1 } }, control),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
}, 30000);
