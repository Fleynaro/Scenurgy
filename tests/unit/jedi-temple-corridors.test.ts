import { createHash } from "node:crypto";
import { it, expect, describe } from "vitest";
import {
  assetRecipeLimits,
  validateBuiltAsset,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { buildTempleCorridor } from "@scenurgy/star-wars-pack/levels/jedi-temple/corridors";
import {
  templeCorridorBuilders,
  templeCorridorBudget,
  windowGallery,
  processionalStair,
  gildedArcade,
  lanternPassage,
  corridorControls,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/corridors";
type Built = Awaited<ReturnType<typeof buildTempleCorridor>>;
const levels = [0, 1, 2] as const;

/** Independent SDK audit on intact geometry. This construction hash belongs
 * to the test fixture only: neither renderer nor scene data are persisted. */
async function check(b: Built) {
  const catalog = await canonicalHash(["jedi-temple:corridor-test"]);
  const data = {
    provider: parseSymbol("star-wars:templePassage.test", ""),
    outputType: parseSymbol("star-wars:templePassage.part.corridor", ""),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: catalog,
    recipeVersion: 1,
    construction: b.construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: templeCorridorBudget.maxRecords * 512,
    maxArrayItems: templeCorridorBudget.maxRecords,
    maxNodes: templeCorridorBudget.maxRecords * 32,
  });
  const geometry = b.complete.map(({ positions, normals, indices, surfaces }, i): GeometryBatch => {
    if (!surfaces || !normals) throw Error("Missing normals or pick data");
    return {
      id: parseLocalId("audit." + String(i), ""),
      positions,
      normals,
      indices,
      surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, level: b.plan.c.lod, recipe: digest, geometry },
    templeCorridorBudget,
  );
}

/** Expand one indexed optical slot at a time. Independently recomputing
 * hit depth verifies the as-built points rather than a plan or AABB. */
function faces(meshes: readonly GalleryMesh[], part?: string) {
  const xyz: number[] = [];
  for (const mesh of meshes)
    for (const r of mesh.surfaces ?? []) {
      if (part !== undefined && r.part !== part) continue;
      for (const j of mesh.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount))
        for (let k = 0; k < 3; k++) xyz.push(mesh.positions[j * 3 + k] ?? NaN);
    }
  return new Float32Array(xyz);
}

/** Intersect unbounded orthogonal lines using an area ratio in projection.
 * axis=0: inputs Y,Z; axis=1: Z,X; axis=2: X,Y. Accept shared edges. */
function crossings(xyz: Float32Array, axis: 0 | 1 | 2, u: number, v: number) {
  const a = (axis + 1) % 3,
    b = (axis + 2) % 3,
    out: number[] = [];
  for (let k = 0; k < xyz.length; k += 9) {
    const x = xyz[k + a] ?? NaN,
      y = xyz[k + b] ?? NaN;
    const dx = (xyz[k + 3 + a] ?? NaN) - x,
      dy = (xyz[k + 3 + b] ?? NaN) - y;
    const ex = (xyz[k + 6 + a] ?? NaN) - x,
      ey = (xyz[k + 6 + b] ?? NaN) - y;
    const area = dx * ey - dy * ex;
    if (Math.abs(area) < 1e-10) continue;
    const p = ((u - x) * ey - (v - y) * ex) / area,
      q = (dx * (v - y) - dy * (u - x)) / area;
    if (p >= -1e-6 && q >= -1e-6 && p + q <= 1.000001)
      out.push(
        (1 - p - q) * (xyz[k + axis] ?? NaN) +
          p * (xyz[k + 3 + axis] ?? NaN) +
          q * (xyz[k + 6 + axis] ?? NaN),
      );
  }
  return out;
}

/** Positive control: the same probe outside the mouth hits a real jamb. */
function checkThroat(b: Built) {
  for (const soup of [b.contact, faces(b.complete)]) {
    for (const { at, yaw, width, height } of b.sockets) {
      const side = Math.abs(Math.cos(yaw)) > 0.5;
      const hit = (lateral: number, up: number) => {
        const [x, y, z] = at;
        const planes = side
          ? crossings(soup, 0, y + up, z + lateral)
          : crossings(soup, 2, x + lateral, y + up);
        return planes.some((h) => Math.abs(h - (side ? x : z)) < 0.66);
      };
      for (const offset of [0, width / 2 - 0.011, -width / 2 + 0.011]) {
        for (const up of [0.019, 1.65, height - 0.013]) expect(hit(offset, up)).toBe(false);
      }
      expect(hit(width / 2 + 0.035, 1.65)).toBe(true);
      expect(hit(0, height + 0.053)).toBe(true);
    }
  }
}
describe("Coruscant · Jedi Temple · independent corridors", () => {
  for (const b of templeCorridorBuilders)
    for (const preset of b.card.presets)
      it(
        b.id + " / " + preset.name + " · construction and physical invariance",
        async () => {
          let triangles = Infinity,
            bytes = Infinity,
            stable: string | undefined;
          for (const level of levels) {
            const result = await b.build(level, preset.values);
            const audit = await check(result);
            expect(audit.triangles).toBe(result.triangles);
            expect(result.triangles).toBeLessThan(triangles);
            expect(result.bytes).toBeLessThan(bytes);
            expect(result.complete.length).toBeLessThanOrEqual(templeCorridorBudget.maxDraws);
            triangles = result.triangles;
            bytes = result.bytes;
            const digest = createHash("sha256").update(result.contact).digest("hex");
            const hash = JSON.stringify([result.sockets, result.ports, digest]);
            expect(hash).toBe(stable ?? hash);
            stable = hash;
            expect(result.construction.colliders[0]).toMatchObject({
              shape: { kind: "mesh", digest },
            });
            expect(result.ports).toHaveLength(result.sockets.length);
            const slots = new Map(result.construction.slots.map((s) => [String(s.id), s]));
            for (const m of result.complete) {
              expect(m.colors).toBeUndefined();
              // Regresses over-bright swatch entries wrapping into black pixels.
              if (m.surfaceMap) expect(m.surfaceMap.rgba.every((v) => v > 0)).toBe(true);
              expect(
                m.surfaces?.every(
                  (r) =>
                    slots.get(r.slot)?.part === r.part &&
                    slots.get(r.slot)?.appearance === m.material,
                ),
              ).toBe(true);
            }
            if (level === 0) checkThroat(result);
          }
        },
        15000,
      );
  it("keeps masonry intrinsic when fixtures move, multiply, dim or change colour", async () => {
    // A grain texture is shared by many draws but the lens has its own
    // material. Inspect bytes, not only the user-facing pigment settings.
    const finish = (b: Built) =>
      b.complete
        .filter((m) => !m.material.endsWith(".lamp"))
        .map((m) => [
          m.material,
          m.color,
          m.emission,
          m.opacity,
          m.roughness,
          m.metallic,
          m.clearFinish,
          m.detail,
          m.surfaceMap && createHash("sha256").update(m.surfaceMap.rgba).digest("hex"),
        ]);
    const geometry = (b: Built) =>
      b.complete.map((m) =>
        createHash("sha256")
          .update(m.positions)
          .update(m.indices)
          .update(m.normals ?? "")
          .update(m.surfaceMap?.uv ?? "")
          .digest("hex"),
      );
    for (const level of levels) {
      const a = await lanternPassage.build(level, { gain: 0, light: 0xff0000, wash: 0 });
      const b = await lanternPassage.build(level, { gain: 3, light: 0x0000ff, wash: 1 });
      const c = await lanternPassage.build(level, {
        gain: 2.5,
        light: 0x00ff00,
        wash: 0.72,
        lampHeight: 2.5,
        paired: true,
      });
      expect(finish(b)).toEqual(finish(a));
      expect(finish(c)).toEqual(finish(a));
      expect(geometry(b)).toEqual(geometry(a));
      expect(c.facts.Lamps).toBeGreaterThan(a.facts.Lamps);
      for (const result of [a, b, c]) {
        expect(result.complete.every((m) => !m.colors && !m.unlit)).toBe(true);
        expect(result.complete.some((m) => m.material.endsWith(".wall") && !!m.surfaceMap)).toBe(
          level !== 2,
        );
        expect(result.construction.colliders).toEqual(a.construction.colliders);
      }
      expect(a.complete.find((m) => m.material.endsWith(".lamp"))).toMatchObject({
        emission: 0,
        color: [1, 0, 0],
      });
      expect(b.complete.find((m) => m.material.endsWith(".lamp"))).toMatchObject({
        emission: 3,
        color: [0, 0, 1],
      });
      expect(c.complete.find((m) => m.material.endsWith(".lamp"))).toMatchObject({
        emission: 2.5,
        color: [0, 1, 0],
      });
    }
  });

  it("loads legacy contrast values without offering or applying baked light", async () => {
    for (const { card } of templeCorridorBuilders) {
      expect(card.fields.find((f) => f.key === "wash")?.visibleWhen).toEqual([]);
      const first = card.presets[0];
      if (!first) throw Error("Missing corridor preset");
      const result = await card.build({ ...first.values, wash: 1 });
      expect(result.meshes.some((m) => m.colors)).toBe(false);
      expect(result.meshes.some((m) => m.emission)).toBe(true);
    }
    for (const wash of [1.01, 0.333, NaN]) expect(() => corridorControls({ wash })).toThrow();
  });
  it("climbs exactly the risers emitted, with horizontal intermediate landings", async () => {
    const b = await processionalStair.build(2, {
      steps: 4,
      riser: 0.18,
      tread: 0.39,
      bays: 5,
      pitch: 4.3,
    });
    for (const soup of [b.contact, faces(b.complete)]) {
      let y = 0,
        z = 0;
      for (let i = 0; i < 4; i++) {
        expect(Math.min(...crossings(soup, 1, z + 2, 0.3))).toBeCloseTo(y, 5);
        z += 4.3;
        for (let j = 0; j < 4; j++) {
          y += 0.18;
          expect(Math.min(...crossings(soup, 1, z + 0.17, 0.3))).toBeCloseTo(y, 5);
          z += 0.39;
        }
      }
      expect(b.sockets.find((s) => s.via === "exit")?.at[1]).toBeCloseTo(y, 5);
    }
  });
  it("distinguishes glass, two separate lights and sealed leaf hits", async () => {
    const b = await windowGallery.build();
    const pane = "bay1.west.window.pane";
    const paneHits = crossings(faces(b.complete, pane), 0, 2.43, b.plan.c.pitch / 2);
    expect(paneHits[0]).toBeCloseTo(-b.plan.half, 5);
    expect(b.construction.slots.find((s) => s.part === pane)?.optical).toMatchObject({
      kind: "transmissive",
      transmittance: 1 - b.plan.c.glassOpacity,
    });
    for (const index of [1, 2]) {
      const part = "bay" + String(index) + ".east.b.lens";
      const mesh = faces(b.complete, part);
      const hits = crossings(
        mesh,
        0,
        b.plan.c.lampHeight + 0.06,
        b.plan.c.pitch * (index - 0.5 + (1 + b.plan.c.window) / 4),
      );
      expect(hits.some((x) => x > 0 && x < b.plan.half)).toBe(true);
    }
    const shut = await gildedArcade.build();
    expect(shut.sockets.map((s) => s.via)).toEqual(["entry", "west"]);
    for (const data of [shut.contact, faces(shut.complete, "exit.right.leaf")])
      expect(crossings(data, 2, 0.5, 1.2).some((z) => Math.abs(z - shut.plan.length) < 0.08)).toBe(
        true,
      );
    const reopened = await gildedArcade.build(0, { endDoor: false });
    expect(reopened.sockets.some((s) => s.via === "exit")).toBe(true);
    expect(faces(reopened.complete, "exit.right.leaf")).toHaveLength(0);
    checkThroat(reopened);
  });
  it("fits narrow returns without intruding into any of the four swept mouths", async () => {
    for (const level of levels) {
      const b = await lanternPassage.build(level, {
        bays: 2,
        width: 4.6,
        pitch: 3.8,
        height: 3.8,
        blindEnd: false,
        sideDoor: false,
        left: true,
        right: true,
        steps: 3,
        pillar: 0.36,
        crown: 1,
        paired: true,
        window: 0.68,
        lampSize: 0.23,
      });
      expect(b.sockets).toHaveLength(4);
      checkThroat(b);
    }
  });
  it("performs a real cutaway without deleting contact and retains seeded material identities", async () => {
    const a = await windowGallery.build(0, { bays: 3, steps: 0, seed: 27 }),
      b = await windowGallery.build(0, { bays: 3, steps: 0, cutaway: true, seed: 27 });
    expect(b.construction).toEqual(a.construction);
    expect(
      b.complete.map((m) =>
        createHash("sha256")
          .update(m.positions)
          .update(m.surfaceMap?.rgba ?? new Uint8Array())
          .digest("hex"),
      ),
    ).toEqual(
      a.complete.map((m) =>
        createHash("sha256")
          .update(m.positions)
          .update(m.surfaceMap?.rgba ?? new Uint8Array())
          .digest("hex"),
      ),
    );
    expect(faces(b.meshes).length).toBeLessThan(faces(b.complete).length);
    expect(faces(b.meshes, "bay1.east.window.pane")).toHaveLength(0);
    expect(faces(b.meshes, "bay1.west.window.pane").length).toBeGreaterThan(0);
  });
  it("refuses unadvertised styles, sub-grid dimensions and non-finite pigments", () => {
    for (const input of [
      { steps: 0.3 },
      { pitch: 3.81 },
      { riser: 0.09 },
      { wall: NaN },
      { ...corridorControls(), theme: "temple" },
    ])
      expect(() => corridorControls(input)).toThrow();
  });
});
