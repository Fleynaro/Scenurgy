import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  composePoses,
  sealAssetRecipe,
  type GalleryMesh,
  type LocalPose,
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
import {
  buildPalaceProp,
  linkPalaceProps,
  palaceGallery,
  palaceKinds,
  palaceMount,
  palaceProvider,
  palaceType,
  placePalaceProp,
  type PalaceProp,
} from "@scenurgy/star-wars-pack/props/theed-palace";
import { axisHit, budget, draws, geometryDigest, witness } from "./starship-probes";

const levels = [0, 1, 2] as const,
  modes = ["near", "mid", "far"] as const;
const cards = palaceGallery(starWarsManifest);
/** @param kind - One independent installed operation.
 * @returns A new pinned registry; a room or World cannot supply hidden defaults. */
async function fixture(kind: PalaceProp) {
  const digest = await canonicalHash(starWarsManifest);
  const pin = { namespace: starWarsManifest.namespace, version: starWarsManifest.version, digest };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (p) => Promise.resolve(p.digest === digest ? bytes : undefined),
  });
  const registry = new AssetRegistry(catalog, linkPalaceProps(pin));
  const op = registry.open(palaceType(kind), palaceProvider(kind), { setting: starWarsSetting });
  const frame = parseDurableId("fixture:palace", "");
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
    feature: "fixture/palace",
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

it.each(palaceKinds)(
  "restores %s with permanent mounts, per-part optical ownership and physical support",
  async (kind) => {
    const { op, input, control, prepared } = await fixture(kind);
    const c = prepared.construction;
    expect(c.attachments).toEqual([palaceMount(kind)]);
    expect(c.supports).toHaveLength(kind === "sconce" ? 0 : kind === "high-back-chair" ? 4 : 1);
    expect(c.attachments[0]?.contract).toBe(
      kind === "sconce" ? "star-wars:palace.wallMount" : "star-wars:palace.floorMount",
    );
    const world = new Map<string, LocalPose>();
    for (const p of c.parts) {
      const parent = p.parent && world.get(p.parent);
      if (p.parent && !parent) throw Error("Missing parent");
      world.set(p.id, parent ? composePoses(parent, p.pose) : p.pose);
    }
    for (const level of levels) {
      const request = { prepared, token: input.token, budget, level };
      const value = witness(await op.build(request, control));
      const replay = witness(await op.build(structuredClone(request), control));
      expect(geometryDigest(replay)).toBe(geometryDigest(value));
      const rows = draws(prepared, value),
        cap = c.lods[level];
      expect(new Set(rows.map((r) => r.part))).toEqual(new Set(cap?.exactParts));
      expect(new Set(cap?.ports)).toEqual(
        new Set([...c.attachments, ...c.supports].map((p) => p.id)),
      );
      expect(value.geometry.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBe(
        cap?.maxTriangles,
      );
      for (const foot of c.supports) {
        const part = world.get(foot.part);
        if (!part) throw Error("Orphaned load point");
        const [x, y, z] = composePoses(part, foot.pose).position;
        expect(y).toBeCloseTo(0, 6);
        expect(axisHit(rows, x + 0.002, z - 0.003, 1, -1)?.height).toBeCloseTo(0, 6);
      }
      // Probe actual visible surfaces. These checks include negative space, not
      // just a declaration that two very different parts ought to be present.
      const fromFront = (x: number, y: number) => axisHit(rows, x, y, 2, 1)?.part;
      switch (kind) {
        case "throne":
          expect(fromFront(0.008, 1.2)).toBe("throne.roundel");
          expect(fromFront(0.008, 1.696)).toBe("throne.bow3");
          break;
        case "high-back-chair":
          expect(fromFront(0.003, 1.34)).toBe("high-back-chair.backPad");
          expect(fromFront(0.003, 0.06)).toBeUndefined();
          break;
        case "council-desk":
          expect(axisHit(rows, 0.011, -0.334, 1, 1)).toBeUndefined();
          expect(fromFront(0.011, 0.43)).toBe("council-desk.apron");
          // A broad box across the entire half ellipse would block the operator.
          for (const proxy of c.colliders) {
            const p = world.get(proxy.part);
            if (!p || proxy.response !== "solid" || proxy.shape.kind !== "box")
              throw Error("Unexpected desk proxy");
            const [x, , z] = composePoses(p, proxy.pose).position;
            expect(
              Math.abs(x) > proxy.shape.size[0] / 2 ||
                Math.abs(z + 0.334) > proxy.shape.size[2] / 2,
            ).toBe(true);
          }
          break;
        case "urn":
          expect(fromFront(0.01, 0.3)).toBe("urn.vessel");
          expect(fromFront(0.005, 0.105)).toBe("urn.socle");
          break;
        case "statue":
          expect(fromFront(0.002, 0.64)).toBe("statue.staff");
          expect(fromFront(0.058, 2.18)).toBe("statue.shadow");
          break;
        case "sconce":
          expect(fromFront(0.001, 0.356)).toBe("sconce.upper");
          expect(fromFront(0.001, 0.017)).toBe("sconce.cuff");
          expect(axisHit(rows, 0.007, 0.005, 2, -1)?.height).toBeCloseTo(0, 6);
      }
    }
  },
  30000,
);

it.each(cards)(
  "matches every editable $name Models recipe to direct assembly at all three LODs",
  async (card) => {
    const kind = palaceKinds.find((k) => card.id === "theed-" + k);
    if (!kind) throw Error("No corresponding standalone operation");
    const signatures = new Set<string>();
    expect(card.presets).toHaveLength(3);
    for (const preset of card.presets) {
      const { lod, ...raw } = preset.values;
      expect(lod).toBe("near");
      const controls: Record<string, number | boolean> = {};
      for (const [key, v] of Object.entries(raw)) {
        if (typeof v === "string") throw Error("No style enum should be present");
        controls[key] = v;
      }
      let previous = Infinity;
      for (const level of levels) {
        const model = await card.build({ ...controls, lod: modes[level] });
        const local = buildPalaceProp(kind, level, controls);
        expect(signature(model.meshes)).toBe(signature(local.meshes));
        const bytes = model.meshes.reduce(
          (n, m) =>
            n + m.indices.byteLength + m.positions.byteLength + (m.normals?.byteLength ?? 0),
          0,
        );
        expect(bytes).toBeLessThan(previous);
        expect(bytes).toBeLessThanOrEqual(local.construction.lods[level]?.maxBytes ?? 0);
        previous = bytes;
        if (!level) signatures.add(signature(model.meshes));
      }
    }
    expect(signatures.size).toBe(3);
  },
  30000,
);

it.each(palaceKinds)(
  "fits %s in a rotated socket and keeps stable anchors across 100 independent assignments",
  (kind) => {
    const card = cards.find((c) => c.id === "theed-" + kind);
    if (!card) throw Error("No editor card");
    const shared: GalleryMesh[] = [];
    const at = [2, 5, -1] as const;
    const placed = placePalaceProp(shared, 0, kind, { id: "upper", at, yaw: Math.PI / 2 });
    const first = signature(shared);
    expect(placed.mount.id).toBe("upper." + palaceMount(kind).id);
    expect(placed.deckPose.rotation[1]).toBeCloseTo(Math.SQRT1_2);
    expect(
      shared.every((m) =>
        m.surfaces?.every((s) => s.slot.startsWith("upper.") && s.part.startsWith("upper.")),
      ),
    ).toBe(true);
    for (const lod of levels)
      expect(placePalaceProp([], lod, kind, { id: "copy", at, yaw: Math.PI / 2 }).contact).toEqual(
        placed.contact,
      );
    expect(() => placePalaceProp(shared, 1, kind, { id: "broken", at, yaw: NaN })).toThrow();
    expect(() =>
      placePalaceProp(shared, 1, kind, { id: "broken", at, yaw: 0 }, { era: 1 }),
    ).toThrow();
    expect(signature(shared)).toBe(first);
    // Rotate levels through a deterministic mixed sample plus both endpoints.
    let seed = 831;
    const tick = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed;
    };
    for (let i = 0; i < 100; i++) {
      const raw: Record<string, number | boolean> = {};
      for (const f of card.fields) {
        if (f.kind === "range") {
          const steps = Math.round((f.max - f.min) / f.step);
          raw[f.key] =
            i === 0
              ? f.min
              : i === 1
                ? f.max
                : Number((f.min + (tick() % (steps + 1)) * f.step).toFixed(5));
        } else if (f.kind === "toggle")
          raw[f.key] = i === 0 ? false : i === 1 ? true : tick() >= 0x80000000;
      }
      const b = buildPalaceProp(kind, levels[i % 3], raw);
      expect(b.mount).toEqual(palaceMount(kind));
      expect(b.bounds.min[kind === "sconce" ? 2 : 1]).toBeCloseTo(0, 6);
      for (const mesh of b.meshes)
        if (!mesh.positions.every(Number.isFinite) || !mesh.normals?.every(Number.isFinite))
          throw Error("Non-finite " + kind + " " + String(i));
    }
  },
  30000,
);

it("rejects a re-signed mount edit, stale work, unknown fields and missing geometry lease", async () => {
  const { op, input, control, prepared } = await fixture("throne");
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
