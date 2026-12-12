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
  buildConsole,
  consoleDeckMount,
  consoleGallery,
  consoleProvider,
  consoleType,
  linkConsole,
  placeConsole,
} from "@scenurgy/star-wars-pack/props/console";
import { axisHit, budget, draws, geometryDigest, witness } from "./starship-probes";

const levels = [0, 1, 2] as const;
const modes = ["near", "mid", "far"] as const;

/** @returns A fresh public registration, not the direct helper used to decorate hall floors. */
async function fixture() {
  const digest = await canonicalHash(starWarsManifest);
  const pin = { namespace: starWarsManifest.namespace, version: starWarsManifest.version, digest };
  const catalog = await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(starWarsManifest))),
  });
  const registry = new AssetRegistry(catalog, [linkConsole(pin)]);
  const op = registry.open(consoleType, consoleProvider, { setting: starWarsSetting });
  const frame = parseDurableId("fixture:console", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("console", ""),
  };
  const input = {
    frame,
    token,
    budget,
    seed: parseWorldSeed(725),
    catalog: catalog.lock,
    params: {},
    scope: { min: [-4, -4, -4], max: [4, 4, 4] } as const,
    feature: "fixture/desk",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
  };
  const control = { signal: new AbortController().signal };
  const prepared = witness(await op.prepare(input, control));
  return { op, input, control, prepared, token };
}

/** @param meshes - Actual rendered buffers in material order.
 * @returns Hash over geometry bytes, independent of grouping labels. */
function signature(meshes: readonly GalleryMesh[]) {
  const hash = createHash("sha256");
  for (const m of meshes) {
    if (!m.normals) throw Error("Console lost its authored normals");
    hash.update(m.positions).update(m.normals).update(m.indices);
  }
  return hash.digest("hex");
}

it("binds the deck origin separately from load-bearing shoe planes and picks the actual switch surfaces", async () => {
  const { op, prepared, token, control } = await fixture();
  const c = prepared.construction;
  expect(c.attachments).toEqual([
    {
      id: "deck",
      part: "console",
      pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      contract: "star-wars:console.deckMount",
      version: 1,
      tolerance: 0.001,
      required: true,
    },
  ]);
  expect(c.attachments[0]).toEqual(consoleDeckMount());
  expect(c.supports).toHaveLength(4);
  expect(c.colliders).toHaveLength(16);
  expect(c.supports.reduce((n, s) => n + s.loadNewtons, 0)).toBeCloseTo(60 * 9.81);
  const poses = new Map<string, LocalPose>();
  for (const p of c.parts) {
    const parent = p.parent && poses.get(p.parent);
    if (p.parent && !parent) throw Error("Parent not bound");
    poses.set(p.id, parent ? composePoses(parent, p.pose) : p.pose);
  }
  for (const level of levels) {
    const result = witness(await op.build({ prepared, level, token, budget }, control));
    const rows = draws(prepared, result);
    expect(new Set(c.lods[level]?.ports)).toEqual(
      new Set(["deck", ...c.supports.map((s) => s.id)]),
    );
    expect(new Set(rows.map((r) => r.part))).toEqual(new Set(c.lods[level]?.exactParts));
    for (const foot of c.supports) {
      const pose = poses.get(foot.part);
      if (!pose) throw Error("Foot missing");
      const [x, y, z] = composePoses(pose, foot.pose).position;
      const first = axisHit(rows, x + 0.004, z - 0.008, 1, -1);
      expect(first?.part).toBe(foot.part);
      expect(first?.height).toBeCloseTo(y, 6);
      expect(y).toBeCloseTo(0, 6);
    }
    expect(axisHit(rows, 0.008, 0.33, 2, 1)).toBeUndefined();
    expect(axisHit(rows, 0.008, 1.11, 2, 1)?.part).toBe("centre.face.faceplate.bezel.display");
    if (level !== 2) {
      expect(axisHit(rows, 0.004, 0.928, 2, 1)?.part).toBe("centre.face.faceplate.rack0.k0.2");
      expect(axisHit(rows, 0.004, 0.98, 2, -1)?.part).toBe("centre.face.rear.vent2");
    }
    const restored = witness(
      await op.build({ prepared: structuredClone(prepared), level, token, budget }, control),
    );
    expect(geometryDigest(restored)).toBe(geometryDigest(result));
  }
});

it("rejects forged mount changes, bad controls, cancellation and insufficient work/triangle leases", async () => {
  const { op, prepared, token, control, input } = await fixture();
  const { digest, ...recipe } = prepared;
  const changed = await sealAssetRecipe({
    ...recipe,
    construction: {
      ...recipe.construction,
      attachments: recipe.construction.attachments.map((a) => ({ ...a, tolerance: 0.03 })),
    },
  });
  expect(changed.digest).not.toBe(digest);
  await expect(op.build({ prepared: changed, level: 0, budget, token }, control)).rejects.toThrow();
  const exhausted = { kind: "Unknown", reason: "BudgetExceeded" };
  expect(await op.prepare({ ...input, budget: { ...budget, work: 0 } }, control)).toMatchObject(
    exhausted,
  );
  expect(
    await op.build({ prepared, token, level: 0, budget: { ...budget, triangles: 20 } }, control),
  ).toMatchObject(exhausted);
  const signal = AbortSignal.abort(new Error("job withdrawn"));
  await expect(op.build({ prepared, token, level: 0, budget }, { signal })).rejects.toThrow();
  for (const params of [
    { sweep: -0.25 },
    { sweep: NaN },
    { rows: 1.2 },
    { wing: 1.57 },
    { style: "other" },
  ]) {
    await expect(op.prepare({ ...input, params }, control)).rejects.toThrow();
  }
});

const card = consoleGallery(starWarsManifest);
it.each(card.presets)(
  "builds $name from the public Models entry and reproduces its buffers through the in-pack path",
  async ({ values }) => {
    let previous = Infinity;
    const { lod, ...controls } = values;
    expect(lod).toBe("near");
    for (const level of levels) {
      const result = await card.build({ ...controls, lod: modes[level] });
      const local = buildConsole(level, controls);
      expect(signature(result.meshes)).toBe(signature(local.meshes));
      expect(result.meshes.length).toBeLessThanOrEqual(8);
      const count = result.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(count).toBeLessThan(previous);
      expect(count).toBe(local.construction.lods[level]?.maxTriangles);
      previous = count;
      if (!local.facts) throw Error("Missing assembly metadata");
      expect(result.facts).toMatchObject(local.facts);
    }
  },
);

it("places rotated twins without aliasing, moving the clearance or losing optical owners", () => {
  const at = [3.5, 6, -7] as const;
  const mesh: GalleryMesh[] = [];
  const a = placeConsole(mesh, 0, { id: "port", at, yaw: Math.PI / 2 });
  const hash = signature(mesh);
  expect(a.contact).toHaveLength(108);
  expect(a.mount).toMatchObject({ id: "port.deck", part: "port.console" });
  expect(a.deckPose.position).toEqual(at);
  expect(a.deckPose.rotation[1]).toBeCloseTo(Math.SQRT1_2);
  expect(a.construction.attachments).toEqual([consoleDeckMount()]);
  const source = buildConsole().meshes[0],
    target = mesh[0];
  if (!source || !target) throw Error("Empty desk");
  expect(target.positions[0]).toBeCloseTo((source.positions[2] ?? NaN) + 3.5, 5);
  expect(target.positions[2]).toBeCloseTo(-(source.positions[0] ?? NaN) - 7, 5);
  expect(target.normals?.[0]).toBeCloseTo(source.normals?.[2] ?? NaN, 6);
  for (const lod of levels) {
    const twin: GalleryMesh[] = [];
    const b = placeConsole(twin, lod, { id: "other", at, yaw: Math.PI / 2 });
    expect(b.contact).toEqual(a.contact);
    expect(
      twin.every((m) =>
        m.surfaces?.every((s) => s.part.startsWith("other.") && s.slot.startsWith("other.")),
      ),
    ).toBe(true);
  }
  const n = mesh.length;
  expect(() => placeConsole(mesh, 0, { id: "bad", at, yaw: NaN })).toThrow();
  expect(() => placeConsole(mesh, 0, { id: "bad id", at, yaw: 0 })).toThrow();
  expect(mesh).toHaveLength(n);
  expect(signature(mesh)).toBe(hash);
});

/** @param meshes - Indexed, material-batched output. @param owner - One solid part.
 * @returns Unique rendered corners, not a recomputation from section parameters. */
function corners(meshes: readonly GalleryMesh[], owner: string) {
  const vertices = new Set<string>();
  for (const m of meshes)
    for (const r of m.surfaces ?? []) {
      if (r.part !== owner) continue;
      for (const index of m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount)) {
        vertices.add(m.positions.subarray(index * 3, index * 3 + 3).join(","));
      }
    }
  return vertices;
}

it("shares all four physical corner positions at each adjacent bank seam across 100 non-preset mixed assignments", () => {
  for (let i = 0; i < 100; i++) {
    const narrow = i === 0;
    const model = buildConsole(levels[i % 3], {
      spine: narrow ? 0.52 : (52 + ((i * 13) % 59)) / 100,
      wing: (52 + ((i * 23) % 83)) / 100,
      tilt: narrow ? 58 : 15 + ((i * 19) % 44),
      sweep: narrow ? 42 : (i * 13) % 43,
      depth: narrow ? 0.22 : (9 + ((i * 3) % 14)) / 100,
      fascia: narrow ? 0.8 : (40 + ((i * 13) % 41)) / 100,
      ledge: narrow ? 0.28 : (9 + ((i * 13) % 20)) / 100,
      foot: narrow ? 0.52 : 0.2,
      rows: 1 + (i % 4),
      columns: 2 + (i % 6),
      panels: i % 3 !== 0,
      trim: i % 5 !== 2,
      seed: 1 + i,
      drum: i % 4 !== 1,
      keyScale: narrow ? 1 : 0.55,
    });
    for (const part of [".face.case", ".ledge"]) {
      const centre = corners(model.meshes, "centre" + part);
      expect(centre.size).toBe(8);
      for (const side of ["left", "right"]) {
        const wing = corners(model.meshes, side + part);
        expect(wing.size).toBe(8);
        expect(
          [...wing].filter((p) => centre.has(p)),
          side + part + " #" + String(i),
        ).toHaveLength(4);
      }
    }
  }
}, 20_000);

it("validates maximum density on a steep, narrow console and a sparse single-bank remake", async () => {
  const { op, token, input, control } = await fixture();
  for (const params of [
    {
      spine: 0.52,
      wing: 0.52,
      depth: 0.22,
      fascia: 0.8,
      bezel: 0.12,
      foot: 0.52,
      height: 0.82,
      ledge: 0.28,
      tilt: 58,
      sweep: 42,
      radius: 0.16,
      columns: 7,
      rows: 4,
      keyScale: 1,
      dials: 4,
      readouts: 5,
      toggles: 10,
      slots: 8,
    },
    {
      left: false,
      right: false,
      drum: false,
      panels: false,
      rivets: false,
      trim: false,
      columns: 2,
      rows: 1,
      keyScale: 0.55,
      slots: 0,
      spine: 0.52,
      height: 1.38,
      fascia: 0.4,
      foot: 0.2,
      depth: 0.09,
    },
  ]) {
    const prepared = witness(await op.prepare({ ...input, params }, control));
    const c = prepared.construction;
    expect(c.supports).toHaveLength(params.left === false ? 2 : 4);
    let previous = Infinity;
    for (const level of levels) {
      const meshes = witness(await op.build({ prepared, token, budget, level }, control)).geometry;
      const size = meshes.reduce(
        (n, m) => n + m.positions.byteLength + m.indices.byteLength + m.normals.byteLength,
        0,
      );
      expect(size).toBeLessThan(previous);
      expect(size).toBeLessThanOrEqual(c.lods[level]?.maxBytes ?? 0);
      previous = size;
    }
  }
}, 20_000);
