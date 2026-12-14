import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  checkedGalleryValues,
  hashAssetRecipe,
  validateBuiltAsset,
  type GalleryBuilder,
  type GalleryMesh,
  type ProviderInput,
  type ProviderData,
} from "@scenurgy/asset-sdk";
import { parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  appendWalkway,
  appendWalkwayOrbit,
  assertWalkwayJoin,
  attachWalkway,
  decodeWalkwayParameters,
  decodeWalkwayRecipe,
  linkWalkway,
  walkwayContact,
  type WalkwayOrbit,
} from "@scenurgy/star-wars-pack/levels/walkway";

const full = 2 * Math.PI,
  frame = parseDurableId("test:deck", ""),
  operation = parseLocalId("deck", "");
const job: ProviderInput<ProviderData> = {
  frame,
  params: {},
  feature: "an-independent-platform",
  scope: { min: [-90, -10, -90], max: [90, 10, 90] },
  seed: parseWorldSeed(704),
  reads: [],
  dependencyFingerprint: "c".repeat(64),
  catalog: "a".repeat(64),
  token: {
    world: frame,
    timeline: frame,
    session: frame,
    branch: operation,
    job: operation,
    revision: 0,
    writerEpoch: 0,
  },
  budget: { work: 16, bytes: 8 * 1024 * 1024, triangles: 50000 },
};
const lease = { signal: new AbortController().signal };
const builder = linkWalkway({
  namespace: "star-wars",
  version: "1.8.0",
  digest: "d".repeat(64),
}).open();

/** @param triangles - Walking-plane faces, independent of the ornament slots.
 * @param x - Metres. @param z - Metres. @returns Number of distinct intersections
 * at a non-boundary query. A doubled cap must not pass as one floor. */
function rays(triangles: Float32Array, x: number, z: number) {
  let n = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    const ax = triangles[i] ?? NaN,
      az = triangles[i + 2] ?? NaN,
      bx = triangles[i + 3] ?? NaN,
      bz = triangles[i + 5] ?? NaN,
      cx = triangles[i + 6] ?? NaN,
      cz = triangles[i + 8] ?? NaN;
    if (
      (bz - az) * (x - ax) > (bx - ax) * (z - az) &&
      (cz - bz) * (x - bx) > (cx - bx) * (z - bz) &&
      (az - cz) * (x - cx) > (ax - cx) * (z - cz)
    )
      n++;
  }
  return n;
}
/** @param meshes - Actual display geometry. @returns Expanded triangles of the physical tread
 * reconstructed from index picks, not an analytic copy of the deck builder. */
function displayFaces(meshes: readonly GalleryMesh[]) {
  const points: number[] = [];
  for (const m of meshes)
    for (const range of m.surfaces ?? []) {
      if (!range.part.endsWith(".tread")) continue;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
        const vertex = 3 * (m.indices[i] ?? NaN);
        points.push(
          m.positions[vertex] ?? NaN,
          m.positions[vertex + 1] ?? NaN,
          m.positions[vertex + 2] ?? NaN,
        );
      }
    }
  return new Float32Array(points);
}
/** @param soup - Interleaved triangles. @returns Order-independent triangle multiset preserving winding.
 * Facet batches merge owners out of order; many-to-one membership alone misses duplicate faces. */
function rows(soup: Float32Array) {
  const keys: string[] = [];
  for (let i = 0; i < soup.length; i += 9) keys.push(soup.subarray(i, i + 9).join(","));
  return keys.sort();
}
/** @param settings - Sparse provider controls. @returns Admitted, sealed plan ready for replay. */
async function prepare(settings: ProviderData) {
  const result = await builder.prepare({ ...job, params: settings }, lease);
  if (result.kind !== "Witness") throw Error("Expected one deck");
  return decodeWalkwayRecipe(result.value);
}
it("opens four editable card families through the normal Models provider at all levels", async () => {
  const card: GalleryBuilder | undefined = cards.find((c) => c.id === "walkway");
  if (!card) throw Error("Missing walkways");
  expect(card.presets).toHaveLength(4);
  for (const p of card.presets) {
    const values = checkedGalleryValues(card, p.values);
    let last = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build({ ...values, lod }),
        count = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(last);
      expect(model.meshes.length).toBeLessThanOrEqual(6);
      last = count;
    }
  }
}, 20_000);
it("keeps every commissioned lens address through replay and omits smaller lenses at distance", async () => {
  const prepared = await prepare({
    shape: "arc",
    radius: 3.61,
    width: 1.275,
    sweepDegrees: -121.37,
    bars: 5,
    lightColor: 0x73e6d2,
    pitch: 0.9,
    stroke: 0.031,
  });
  expect(prepared.construction.attachments).toHaveLength(2);
  const bytes = walkwayContact(prepared.parameters);
  expect(prepared.construction.colliders[0]).toMatchObject({
    response: "solid",
    shape: { kind: "mesh", digest: createHash("sha256").update(bytes).digest("hex") },
  });
  const first = prepared.construction.attachments[0],
    last = prepared.construction.attachments[1];
  expect(first?.pose.position).toEqual([3.61, 0, 0]);
  expect(last?.pose.position[2]).toBeCloseTo(3.61 * Math.sin((-121.37 * Math.PI) / 180), 7);
  for (const level of [0, 1, 2]) {
    const input = {
      level,
      token: job.token,
      budget: job.budget,
      prepared: structuredClone(prepared),
    };
    const built = await builder.build(input, lease);
    if (built.kind !== "Witness") throw Error("Missing output");
    const report = validateBuiltAsset(prepared, built.value);
    expect(report.triangles).toBeGreaterThan(0);
    const slots = new Set(
      built.value.geometry.flatMap((b) => b.surfaces.map((s) => String(s.slot))),
    );
    expect(slots.has("walk.0.bar.2.lamp")).toBe(true);
    expect(slots.has("walk.0.bar.0.lamp")).toBe(level < 2);
    expect(slots.has("walk.rib.0.trim")).toBe(level === 0);
    expect(await builder.build(input, lease)).toEqual(built);
  }
});
it("rejects impossible widths, invalid turns, new keys, stale evidence, exhausted work and cancellation", async () => {
  for (const p of [
    { width: 5, radius: 2.5 },
    { shape: "arc", sweepDegrees: 0 },
    { width: NaN },
    { era: "royal" },
    { pitch: 0 },
    { bars: 1.4 },
    { lightColor: "red" },
  ])
    expect(() => decodeWalkwayParameters(p)).toThrow();
  const prepared = await prepare({ shape: "span", width: 2.11, length: 14.8861 });
  const req = { level: 0, token: job.token, budget: job.budget, prepared };
  expect(await builder.build({ ...req, level: 3 }, lease)).toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  expect(
    await builder.build({ ...req, budget: { ...job.budget, triangles: 15 } }, lease),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  const aborted = new AbortController();
  aborted.abort();
  await expect(builder.build(req, { signal: aborted.signal })).rejects.toThrow();
  const { digest, ...base } = prepared;
  expect(digest).toHaveLength(64);
  const changed = {
    ...base,
    construction: {
      ...base.construction,
      attachments: [],
      lods: base.construction.lods.map((l) => ({ ...l, ports: [] })),
    },
  };
  await expect(
    builder.build(
      { ...req, prepared: { ...changed, digest: await hashAssetRecipe(changed) } },
      lease,
    ),
  ).rejects.toThrow(/construction/u);
});
it("preserves a real central opening and independent flush deck even without any lighting", () => {
  const models: GalleryMesh[] = [];
  const s = {
    x: -6,
    y: 4,
    z: 1,
    yaw: 0.21,
    id: "auxiliary",
    width: 1.2,
    radius: 3.4,
    stripePattern: "none",
  } as const;
  const ring = appendWalkway(models, 0, { ...s, shape: "ring" }).contact;
  expect(rays(ring, -5.95, 1.12)).toBe(0);
  expect(rays(ring, -6 + 3.4, 1.17)).toBe(1);
  expect(models.some((m) => m.emission)).toBe(false);
  expect(displayFaces(models)).toEqual(ring);
  const pad = appendWalkway([], 0, { ...s, shape: "pad" });
  expect(pad.parts.find((p) => p.id === "auxiliary.tread")?.pose.position).toEqual([-6, 4, 1]);
  expect(rays(pad.contact, -5.95, 1.12)).toBe(1);
});
const cycle: WalkwayOrbit = {
  id: "tier",
  x: -3.6,
  y: 4.4,
  z: 9.2,
  startYaw: 0.471,
  count: 7,
  orbitRadius: 13.8,
  ringRadius: 2.07,
  ringWidth: 1.24,
  linkWidth: 1.02,
};
/** @param o - Independent assembly frame. @param contact - Actual rendered platform hit surfaces.
 * The orbit rail and node circle intersect at two points. Sample on both sides of
 * their common chord at multiple widths so a hole or double floor becomes visible. */
function checkJoints(o: WalkwayOrbit, contact: Float32Array) {
  const R = o.orbitRadius,
    r = o.ringRadius + o.ringWidth / 2;
  for (let i = 0; i < o.count; i++) {
    const a = o.startYaw + (i * full) / o.count;
    expect(rays(contact, o.x + R * Math.cos(a), o.z + R * Math.sin(a))).toBe(0);
    for (const direction of [-1, 1]) {
      const rail = (width: number) => {
        const v = R + width,
          u = (v * v + R * R - r * r) / (2 * R),
          d = direction * Math.sqrt(v * v - u * u);
        return [
          o.x + u * Math.cos(a) - d * Math.sin(a),
          o.z + d * Math.cos(a) + u * Math.sin(a),
        ] as const;
      };
      const low = rail(-o.linkWidth / 2),
        high = rail(o.linkWidth / 2);
      for (const width of [0.09, 0.304, 0.605, 0.924])
        for (const eps of [-0.004, 0.004]) {
          const x = low[0] + width * (high[0] - low[0]) - eps * Math.sin(a);
          const z = low[1] + width * (high[1] - low[1]) + eps * Math.cos(a);
          expect(rays(contact, x, z)).toBe(1);
        }
    }
  }
}
it("joins odd, even and offset annular tiers at real chords, not overlapping circular floors", () => {
  for (const count of [3, 7, 8, 11]) {
    const o = { ...cycle, count },
      meshes: GalleryMesh[] = [];
    const result = appendWalkwayOrbit(meshes, 0, o);
    const { contact, joins, parts, slots } = result;
    const owners = new Map(parts.map((p) => [String(p.id), p]));
    const bindings = new Map(slots.map((s) => [String(s.id), s]));
    expect(owners.size).toBe(parts.length);
    expect(bindings.size).toBe(slots.length);
    for (const mesh of meshes)
      for (const range of mesh.surfaces ?? []) {
        if (bindings.get(range.slot)?.part !== range.part || !owners.has(range.part))
          throw Error("Lost surface owner");
      }
    for (const { ring, link } of joins)
      for (const side of [ring, link]) expect(owners.has(side.part)).toBe(true);
    expect(joins).toHaveLength(2 * count);
    expect(new Set(joins.flatMap((j) => [j.link.id, j.ring.id])).size).toBe(4 * count);
    for (const { ring, link } of joins) assertWalkwayJoin(ring, link);
    checkJoints(o, contact);
    expect(rows(displayFaces(meshes))).toEqual(rows(contact));
    expect(appendWalkwayOrbit([], 2, o)).toEqual(result);
    expect(meshes.length).toBeLessThanOrEqual(Math.ceil(count / 4) * 6);
  }
  const sink: GalleryMesh[] = [];
  expect(() => appendWalkwayOrbit(sink, 0, { ...cycle, orbitRadius: 2 })).toThrow();
  expect(sink).toHaveLength(0);
});
it("checks 120 unshown combinations of bearing, bend sign, pitch, material, aperture and level", () => {
  for (let i = 0; i < 120; i++) {
    const meshes: GalleryMesh[] = [];
    const yaw = i * 0.873,
      sweep = (i % 2 ? 1 : -1) * (0.22 + (i % 44) * 0.127),
      radius = 1.45 + (i % 11) * 0.28;
    const x = (i % 13) - 6,
      z = (i % 7) - 3;
    const { contact } = appendWalkway(meshes, i % 3, {
      id: "local" + String(i),
      shape: "arc",
      x,
      y: -2.5,
      z,
      yaw,
      sweep,
      radius,
      width: 0.56 + (i % 17) * 0.071,
      pitch: 0.56 + (i % 5) * 0.4,
      deckColor: 0x233645 + 7 * i,
      bars: 1 + (i % 6),
      stripePattern: i % 4 === 0 ? "grid" : "bars",
      edgeDashes: i % 3 !== 1,
    });
    const phi = yaw + 0.41173 * sweep;
    expect(rays(contact, x + radius * Math.cos(phi), z + radius * Math.sin(phi))).toBe(1);
    expect(rays(contact, x, z)).toBe(0);
    expect(
      meshes.every((m) => m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite)),
    ).toBe(true);
  }
});

it("seats either end of a signed arc on a rotated bridge and rejects a different section", async () => {
  const base = {
    id: "target",
    x: 5.02,
    y: 2.29,
    z: -8.16,
    yaw: -1.671,
    shape: "span",
    length: 6.15,
    width: 1.87,
  } as const;
  const { ports } = appendWalkway([], 0, base),
    fixed = ports[1];
  if (!fixed) throw Error("Missing span port");
  const next = {
    id: "mate",
    shape: "arc",
    sweep: -1.123,
    radius: 5.85,
    width: base.width,
  } as const;
  for (const i of [0, 1] as const) {
    const placed = attachWalkway(fixed, next, i);
    const mate = appendWalkway([], 2, placed).ports[i];
    if (!mate) throw Error("Missing arc port");
    assertWalkwayJoin(fixed, mate);
    expect(() => {
      assertWalkwayJoin(fixed, fixed);
    }).toThrow();
    expect(() => {
      assertWalkwayJoin(fixed, { ...mate, pose: { ...mate.pose, position: [0, 0, 0] } });
    }).toThrow();
  }
  expect(() => attachWalkway(fixed, { ...next, width: 1.9 })).toThrow();
  expect(() => attachWalkway(fixed, { ...next, shape: "ring" })).toThrow();
  const prepared = await prepare({
    shape: "span",
    length: 6.15,
    width: base.width,
    yawDegrees: -101,
  });
  for (const level of prepared.construction.lods)
    expect(level.ports).toEqual(["walk.in", "walk.out"]);
});
