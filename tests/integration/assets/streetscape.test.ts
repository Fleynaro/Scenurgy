import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  applyPose,
  validateBuiltAsset,
  validatePreparedAsset,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { curbMount, streetscape, streetscapeManifest } from "@scenurgy/streetscape-pack";
import cards from "@scenurgy/streetscape-pack/gallery";

/** @param model - Actual public gallery projection, after SDK validation.
 * @returns Independent geometry hash, measured allocations and hit ownership. */
function inspect(model: GalleryModel) {
  const digest = createHash("sha256"),
    owners = new Set<string>();
  let triangles = 0,
    bytes = 0;
  for (const mesh of model.meshes) {
    const { positions, normals, indices, part, surfaces } = mesh;
    if (!normals || normals.length !== positions.length) throw Error("Incomplete mesh");
    digest.update(positions).update(indices).update(normals);
    triangles += indices.length / 3;
    bytes += positions.byteLength + normals.byteLength + indices.byteLength;
    let first = 0;
    for (const item of surfaces ?? [
      { slot: part, part, firstIndex: 0, indexCount: indices.length },
    ]) {
      if (
        item.part !== item.slot ||
        owners.has(item.part) ||
        item.firstIndex !== first ||
        item.indexCount <= 0 ||
        item.indexCount % 3 !== 0
      )
        throw Error("Invalid street owner " + item.part);
      owners.add(item.part);
      first += item.indexCount;
    }
    if (first !== indices.length) throw Error("Uncovered indices");
  }
  return { hash: digest.digest("hex"), owners, triangles, bytes };
}
/** @param m - Visible mesh. @param x - Asset X. @param y - Asset height.
 * @returns Closest triangle owner along -Z, independent of proxy and labels.
 * Project each triangle in XY; barycentric depth excludes occluded geometry. */
function front(m: GalleryModel, x: number, y: number) {
  let depth = -Infinity,
    owner = "";
  for (const mesh of m.meshes) {
    const v = (i: number, j: number) => mesh.positions[3 * (mesh.indices[i] ?? NaN) + j] ?? NaN;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = v(i, 0),
        b = v(i, 1),
        u = v(i + 1, 0) - a,
        vv = v(i + 1, 1) - b,
        w = v(i + 2, 0) - a,
        t = v(i + 2, 1) - b;
      const area = u * t - vv * w;
      if (Math.abs(area) < 1e-11) continue;
      const l = ((x - a) * t - (y - b) * w) / area,
        r = ((y - b) * u - (x - a) * vv) / area;
      if (l < 0 || r < 0 || l + r > 1) continue;
      const z = v(i, 2) * (1 - l - r) + l * v(i + 1, 2) + r * v(i + 2, 2);
      if (z > depth) {
        depth = z;
        owner =
          mesh.surfaces?.find((s) => s.firstIndex <= i && i < s.firstIndex + s.indexCount)?.part ??
          mesh.part;
      }
    }
  }
  return owner;
}
/** @param id - Card key. @param changes - Independent field edits, never a preset name. */
function gallery(id: string, changes: GalleryValues = {}) {
  const c = cards.find((c) => c.id === id);
  if (!c || !c.presets[0]) throw Error("Unknown card " + id);
  return c.build({ ...c.presets[0].values, ...changes });
}
for (const card of cards) {
  it(
    card.id + " keeps semantic ranges, budgets and identity at three actual LODs",
    async () => {
      const first = card.presets[0];
      if (!first) throw Error("Missing reference");
      const shapes = new Set<string>();
      // Hold out two alternating domain boundaries in addition to the examples.
      const extremes = [0, 1].map((k) =>
        Object.fromEntries(
          card.fields.map((f, i) => [
            f.key,
            f.kind === "range"
              ? (i + k) % 2 === 0
                ? f.min
                : f.max
              : f.kind === "toggle"
                ? (i + k) % 2 === 0
                : (first.values[f.key] ?? ""),
          ]),
        ),
      );
      for (const [index, p] of [...card.presets.map((v) => v.values), ...extremes].entries()) {
        let previous: ReturnType<typeof inspect> | undefined, facts: GalleryModel["facts"];
        for (const lod of ["near", "mid", "far"]) {
          const model = await card.build({ ...p, lod }),
            r = inspect(model);
          expect(r.triangles).toBeGreaterThan(0);
          expect(r.triangles).toBeLessThanOrEqual(50000);
          expect(r.bytes).toBeLessThan(8 * 1024 * 1024);
          expect(model.meshes.length).toBeLessThanOrEqual(9);
          expect(new Set(model.meshes.map((k) => k.material)).size).toBe(model.meshes.length);
          if (previous) {
            expect(r.triangles).toBeLessThan(previous.triangles);
            expect(r.bytes).toBeLessThan(previous.bytes);
            for (const id of r.owners)
              if (!previous.owners.has(id)) throw Error("Invented coarse part " + id);
            for (const prop of ["Supports", "Attachments", "Colliders", "Parts"])
              expect(model.facts?.[prop]).toEqual(facts?.[prop]);
          } else {
            facts = model.facts;
            if (index < card.presets.length) shapes.add(r.hash);
            if (index === 0) expect(inspect(await card.build(first.values)).hash).toEqual(r.hash);
          }
          previous = r;
        }
      }
      expect(shapes.size).toBe(card.presets.length);
      for (const invalid of [
        { style: "royal" },
        { lod: "decorated" },
        { wear: Infinity },
        { polish: -1 },
      ])
        await expect(card.build({ ...first.values, ...invalid })).rejects.toThrow();
    },
    20000,
  );
}

it("casts through the opening of a reposed leaf, not through an opaque closed gate", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const p = {
      bays: 1,
      pitch: 2,
      gate: true,
      rails: 3,
      medallions: 0,
      pickets: 11,
      fill: 0.76,
      lod,
    };
    const closed = await gallery("fence", p),
      swung = await gallery("fence", { ...p, opening: 88 });
    expect(front(closed, 0.001, 0.82)).toBe("gate.0.picket.5");
    expect(front(swung, 0.001, 0.82)).toBe("");
    expect(front(swung, 1.013, 0.82)).toBe("pier.1.post.shaft");
    expect(inspect(swung).owners).toEqual(inspect(closed).owners);
  }
});
it("uses irregular heights, mixed stock and independent damage on a held-out contour", async () => {
  const p = {
    survey: "[[-4,0,1],[-2,0.51,1],[0.3,0,1],[0.8,-0.2,3]]",
    postStock: "metal",
    picketStock: "wood",
    corner: 88,
    bays: 5,
    pickets: 10,
    seed: 877,
  };
  const whole = await gallery("fence", p),
    damaged = await gallery("fence", { ...p, damage: 0.82 });
  expect(whole.facts?.Supports).toEqual(4);
  expect(inspect(damaged).owners.size).toBeLessThan(inspect(whole).owners.size);
  expect(inspect(whole).hash).toBe(
    inspect(await gallery("fence", { ...p, corner: 0, bays: 1 })).hash,
  );
  expect(inspect(damaged).hash).not.toBe(
    inspect(await gallery("fence", { ...p, damage: 0.82, seed: 878 })).hash,
  );
  for (const survey of [
    "[[0,0,0]]",
    "[[0,0,0],[0,1,0]]",
    "[[0,0,0],[2,3,0]]",
    "[[0,0,0],[2,0,0],[0,0,0]]",
    "[[0,0,0],[2,0,0,1]]",
  ])
    await expect(gallery("fence", { survey })).rejects.toThrow();
});
it("takes optional bank and lift without inclining the gravity axis", () => {
  const frame = {
    center: [1, 2, 3],
    forward: [0, 0, 1],
    right: [0.8, 0.6, 0],
    up: [-0.6, 0.8, 0],
  } as const;
  const q = curbMount(frame, 2, 0.5);
  expect(q.position).toEqual([2.3000000000000003, 3.6, 3]);
  expect(applyPose([0, 1, 0], q)[1]).toBeCloseTo(4.6);
  expect(applyPose([1, 0, 0], q)[2]).toBeCloseTo(4);
  expect(() => curbMount({ ...frame, up: [0, 0, 0] }, 1)).toThrow();
});
it("admits sparse SDK inputs, authenticates restore and respects cancellation and leases", async () => {
  const digest = await canonicalHash(streetscapeManifest);
  const provider = streetscape.current
    .link({ namespace: "streetscape", version: streetscapeManifest.version, digest })
    .find((p) => p.id === "streetscape:make.fence");
  if (!provider) throw Error("Not installed");
  const op = provider.open(),
    frame = parseDurableId("street:test", ""),
    branch = parseLocalId("station", ""),
    controller = new AbortController(),
    control = { signal: controller.signal };
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch,
    job: branch,
  };
  const budget = { work: 100, bytes: 8 * 1024 * 1024, triangles: 50000 };
  const p = await op.prepare(
    {
      frame,
      feature: "verge",
      reads: [],
      scope: { min: [-20, -20, -20], max: [20, 20, 20] },
      catalog: digest,
      dependencyFingerprint: digest,
      seed: parseWorldSeed(99),
      budget,
      token,
      params: {
        bays: 5,
        pickets: 18,
        plinth: 0.5,
        blocks: 7,
        courses: 7,
        medallions: 5,
        gate: true,
        opening: 90,
        rails: 5,
      },
    },
    control,
  );
  if (p.kind !== "Witness") throw Error("No street fixture");
  const prepared = validatePreparedAsset(p.value);
  const symbols = new Set(streetscapeManifest.symbols.map((s) => s.id));
  for (const part of prepared.construction.parts)
    if (!symbols.has(part.type)) throw Error("Unknown member type");
  for (const slot of prepared.construction.slots)
    if (!symbols.has(slot.appearance) || !symbols.has(slot.substance))
      throw Error("Unknown slot material");
  for (const level of [0, 1, 2]) {
    const built = await op.build(
      { prepared: structuredClone(prepared), level, token, budget },
      control,
    );
    if (built.kind !== "Witness") throw Error("No output");
    const report = validateBuiltAsset(prepared, built.value);
    expect(report.triangles).toEqual(prepared.construction.lods[level]?.maxTriangles);
  }
  const request = { prepared, level: 0, token, budget };
  expect(await op.build({ ...request, budget: { ...budget, triangles: 1 } }, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  await expect(
    op.build({ ...request, prepared: { ...prepared, digest: "0".repeat(64) } }, control),
  ).rejects.toThrow();
  controller.abort();
  await expect(op.build(request, control)).rejects.toThrow();
});

it("retains the published fence-only edition under its actual historical content digest", async () => {
  const old = streetscape.retained[0];
  if (!old) throw Error("No retained edition");
  const digest = await canonicalHash(old.manifest);
  expect(digest).toBe("9286c29a65c1279fbb1c7a7c8bb14d817c81b2b8df347bbe740d42b4a93accad");
  expect(old.link({ namespace: "streetscape", version: "1.0.0", digest }).map((p) => p.id)).toEqual(
    ["streetscape:make.fence"],
  );
});
it("uses real luminous geometry and keeps outboard heads independently pickable", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const p = { lod, arms: 3, central: false, pendant: true, round: true, spread: 39, emission: 0 };
    const dark = await gallery("street-light", p),
      lit = await gallery("street-light", { ...p, emission: 1.3 });
    const lenses = [...inspect(lit).owners].filter((k) => k.includes(".diffuser."));
    expect(lenses).toHaveLength(3);
    expect(inspect(dark).hash).toBe(inspect(lit).hash);
    expect(lit.meshes.find((m) => m.material === "streetscape:finish.light")?.emission).toBe(1.3);
    expect(dark.meshes.find((m) => m.material === "streetscape:finish.light")?.emission).toBe(0);
    expect(lit.facts?.Supports).toBe(1);
    expect(lit.facts?.Attachments).toBe(4);
  }
});
it("removes panes and their solid proxies, not just their tint; the entry remains open", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const common = {
      bays: 1,
      mullions: 0,
      markers: 0,
      leanRail: false,
      glazing: "glass",
      left: false,
      right: false,
      lod,
    };
    const bay = await gallery("shelter", common),
      opening = await gallery("shelter", { ...common, vacancy: 1 });
    expect(front(bay, 0.01, 1.4)).toBe("back.0.pane.0");
    expect(front(opening, 0.01, 1.4)).toBe("");
    expect(bay.meshes.find((m) => m.material === "streetscape:finish.glass")?.opacity).toBeCloseTo(
      0.24,
    );
    expect(Number(bay.facts?.Colliders) - Number(opening.facts?.Colliders)).toBe(1);
    expect(bay.facts?.Supports).toBe(4);
  }
});
it("preserves empty soil and separate flower discs without treating foliage as structural stock", async () => {
  const p = { height: 0.12, rim: 0.04, round: true, blades: 8, petals: 8, flowering: 1, seed: 638 };
  const full = await gallery("planter", { ...p, clumps: 36, ribs: 60, bands: 4 });
  const noPetals = await gallery("planter", { ...p, clumps: 11, flowering: 0 });
  const empty = await gallery("planter", { ...p, clumps: 0 });
  expect(inspect(full).triangles).toBeLessThan(27000);
  expect([...inspect(full).owners].filter((k) => k.includes(".blossom."))).toHaveLength(36);
  expect([...inspect(noPetals).owners].some((k) => k.includes(".blossom."))).toBe(false);
  expect([...inspect(empty).owners].some((k) => k.startsWith("plant."))).toBe(false);
  expect(full.facts?.Colliders).toBe(empty.facts?.Colliders);
  expect(inspect(empty).owners.has("bed.soil.loam")).toBe(true);
});
it("keeps sagged links on isolated post rows without phantom neighbours", async () => {
  const p = { posts: 5, rise: -0.12, ropes: 3, stock: "wood", slack: 0.22 };
  const row = await gallery("bollard", p),
    solo = await gallery("bollard", { ...p, posts: 1 });
  expect(row.facts?.Supports).toBe(5);
  expect([...inspect(row).owners].filter((k) => k.includes(".cable."))).toHaveLength(4 * 3 * 8);
  expect([...inspect(solo).owners].some((k) => k.includes(".cable."))).toBe(false);
  expect(solo.facts?.Supports).toEqual(1);
});
