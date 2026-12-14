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
  buildHandProp,
  linkHandProps,
  handGallery,
  handKinds,
  handMount,
  handProvider,
  handType,
  placeHandProp,
  type HandProp,
} from "@scenurgy/star-wars-pack/props/invisible-hand";
import { axisHit, budget, draws, geometryDigest, witness } from "./starship-probes";

const levels = [0, 1, 2] as const,
  modes = ["near", "mid", "far"] as const;
const cards = handGallery(starWarsManifest);
/** @param kind - One independent installed operation.
 * @returns A new pinned registry; a room or World cannot supply hidden defaults. */
async function fixture(kind: HandProp) {
  const digest = await canonicalHash(starWarsManifest);
  const pin = { namespace: starWarsManifest.namespace, version: starWarsManifest.version, digest };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (p) => Promise.resolve(p.digest === digest ? bytes : undefined),
  });
  const registry = new AssetRegistry(catalog, linkHandProps(pin));
  const op = registry.open(handType(kind), handProvider(kind), { setting: starWarsSetting });
  const frame = parseDurableId("fixture:hand", "");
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
    feature: "fixture/hand",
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

it.each(handKinds)(
  "probes the actual %s optics and all landing shoes at every representation",
  async (kind) => {
    const { op, input, prepared, control } = await fixture(kind);
    const c = prepared.construction;
    expect(c.attachments).toEqual([handMount(kind)]);
    expect(c.attachments[0]?.contract).toBe("star-wars:hand.deckMount");
    expect(c.supports).toHaveLength(kind === "tactical-table" || kind === "beacon-stand" ? 3 : 1);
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
      switch (kind) {
        case "tactical-table":
          // Both seats survive simplification; their open knee spaces remain empty.
          for (const side of [-1, 1]) {
            const prefix = side < 0 ? "port" : "starboard";
            expect(axisHit(rows, side * 1.09, 0.005, 1, 1)?.part).toBe(
              kind + "." + prefix + ".seat.squab",
            );
            expect(axisHit(rows, side * 0.545, 0.303, 2, 1)).toBeUndefined();
          }
          break;
        case "observation-seat":
          expect(axisHit(rows, 0.002, 1.549, 2, 1)?.part).toBe(kind + ".head");
          expect(axisHit(rows, 0.002, 0.239, 1, 1)?.part).toBe(kind + ".squab");
          break;
        case "beacon-stand":
          for (const i of [-1, 0, 1]) {
            const y = i === 0 ? 4.353 : 3.991;
            const hit = axisHit(rows, 0.432 * i + 0.002, y, 2, 1);
            expect(hit?.part).toBe(
              kind + ".lamp" + String(i + 1) + ".head." + (level === 2 ? "face" : "centre"),
            );
          }
          expect(axisHit(rows, 0.214, 4.012, 2, 1)).toBeUndefined();
          break;
        case "wing-console":
          expect(axisHit(rows, 0.006, 1.207, 2, -1)?.part).toBe(kind + ".bank2.lamp");
          expect(axisHit(rows, 0.285, 0.66, 2, 1)?.part).not.toBeUndefined();
          expect(axisHit(rows, 0.639, 0.43, 2, 1)).toBeUndefined();
      }
    }
  },
  30000,
);

it.each(cards)(
  "matches $name presets, extreme values and held-out assignments at three LODs",
  async (card) => {
    const kind = handKinds.find((k) => card.id === "hand-" + k);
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
        const local = buildHandProp(kind, level, p);
        expect(local.bounds.min[1]).toBeCloseTo(0, 6);
        expect(local.mount).toEqual(handMount(kind));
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

it("drops the selected furniture, not just its seating label or visible back", () => {
  const both = buildHandProp("tactical-table", 0);
  const single = buildHandProp("tactical-table", 0, { leftSeat: false });
  expect(both.construction.supports).toHaveLength(3);
  expect(single.construction.supports).toHaveLength(2);
  expect(single.bounds.min[0]).toBeGreaterThan(-0.85);
  expect(single.bounds.max[0]).toBe(both.bounds.max[0]);
  const c = single.construction;
  expect(
    [...c.parts, ...c.slots, ...c.supports, ...c.colliders].some((r) => r.id.includes("port.seat")),
  ).toBe(false);
  expect(c.parts.some((r) => r.id.includes("starboard.seat"))).toBe(true);
  const lamps = buildHandProp("beacon-stand", 0, { lamps: 1, cages: false, tips: false });
  expect(
    lamps.construction.parts.filter((p) => p.type === "star-wars:hand.part.lens"),
  ).toHaveLength(1);
  expect(
    lamps.construction.parts.some((p) => p.id.includes(".guard") || p.id.includes(".centre")),
  ).toBe(false);
});

it("mounts unequally configured copies at distinct bearings without aliasing slots or applying translations twice", () => {
  const scene: GalleryMesh[] = [];
  const first = { id: "window.left", at: [-2.3, 0.58, 10.6] as const, yaw: Math.PI };
  const a = placeHandProp(scene, 0, "beacon-stand", first);
  const previous = signature(scene);
  const b = placeHandProp(
    scene,
    2,
    "beacon-stand",
    { ...first, id: "window.right", at: [2.3, 0.58, 10.6], yaw: Math.PI / 2 },
    { lamps: 5 },
  );
  expect(a.mount.id).toBe("window.left.deck");
  expect(b.deckPose.rotation[1]).toBeCloseTo(Math.SQRT1_2);
  expect(b.construction.attachments).toEqual([handMount("beacon-stand")]);
  expect(signature(scene)).not.toBe(previous);
  const slots = scene.flatMap((m) => m.surfaces?.map((s) => s.slot) ?? []);
  expect(new Set(slots).size).toBe(slots.length);
  expect(slots.every((s) => s.startsWith("window.left.") || s.startsWith("window.right."))).toBe(
    true,
  );
  const after = signature(scene);
  expect(() => placeHandProp(scene, 1, "beacon-stand", { ...first, yaw: NaN })).toThrow();
  expect(() => placeHandProp(scene, 1, "beacon-stand", first, { lamps: 2.5 })).toThrow();
  expect(signature(scene)).toBe(after);
  expect(placeHandProp([], 2, "beacon-stand", first).contact).toEqual(a.contact);
});

it("rejects a re-signed mount edit, stale work, unknown fields and missing geometry lease", async () => {
  const { op, input, control, prepared } = await fixture("wing-console");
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
  await expect(op.prepare({ ...input, params: { banks: 6.5 } }, control)).rejects.toThrow();
  expect(
    await op.build({ ...request, budget: { ...budget, triangles: 1 } }, control),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
}, 30000);
