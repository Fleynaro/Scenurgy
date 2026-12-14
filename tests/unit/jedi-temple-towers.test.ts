import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import {
  buildHighCouncilChamber,
  buildStarMapRotunda,
  buildCouncilSeat,
  jediTowerCards,
  jediTowerSymbols,
  towerBudget,
  planTower,
  councilDefaults,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/towers";

type Tower = Awaited<ReturnType<typeof buildHighCouncilChamber>>;
type Result = Tower | Awaited<ReturnType<typeof buildCouncilSeat>>;
const lods = [0, 1, 2] as const;
const names = new Set(jediTowerSymbols.map((d) => d.id));
const sha = (b: Float32Array) => createHash("sha256").update(b).digest("hex");

/** @param result - Unpeeled optical batches and the independent SDK proposal.
 * @returns Measured stream sizes after winding, surface and lifecycle checks. */
function audit(result: Result) {
  const digest = "a".repeat(64),
    c = result.construction;
  const report = validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:tower.fixture", ""),
      catalog: digest,
      digest,
      dependencyFingerprint: digest,
      packageDigest: digest,
      recipeVersion: 1,
      construction: c,
    },
    {
      recipe: digest,
      schemaVersion: 1,
      level: result.facts.LOD,
      geometry: result.complete.map((d, i) => {
        if (!d.normals || !d.surfaces) throw Error("Missing optical range");
        return {
          id: parseLocalId("draw." + String(i), ""),
          positions: d.positions,
          normals: d.normals,
          indices: d.indices,
          surfaces: d.surfaces,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
        };
      }),
    },
    towerBudget,
  );
  expect(c.parts.every((p) => names.has(p.type))).toBe(true);
  expect(c.slots.every((slot) => names.has(slot.substance) && names.has(slot.appearance))).toBe(
    true,
  );
  const owners = new Map(c.slots.map((slot) => [slot.id, slot.part]));
  for (const mesh of result.complete)
    expect(mesh.surfaces?.every((range) => owners.get(range.slot) === range.part)).toBe(true);
  expect(report.triangles).toBe(result.facts.Triangles);
  expect(report.bytes).toBe(result.facts["Resident bytes"]);
  expect(c.colliders[0]).toMatchObject({ shape: { kind: "mesh", digest: sha(result.contact) } });
  return report;
}

/** @param m - Real room. @param origin - Point in the room-side frame.
 * @param axis - Up, sideways or depth. @param sign - Signed travel direction.
 * @param solid - Probe collision instead of picking. @returns The closest
 * triangle, without using a floor, window or seat index from the planner. */
function ray(m: Tower, origin: Vec3, axis: 0 | 1 | 2, sign: number, solid = false) {
  const { at, yaw } = m.entry.socket;
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw),
    u = (axis + 1) % 3,
    v = (axis + 2) % 3;
  let depth = Infinity,
    part = "",
    slot = "";
  const draws = solid
    ? [{ positions: m.contact, indices: undefined, surfaces: undefined }]
    : m.complete;
  for (const { positions: a, indices, surfaces } of draws) {
    const point = (i: number) => {
      const j = 3 * (indices?.[i] ?? i),
        x = (a[j] ?? NaN) - at[0],
        z = (a[j + 2] ?? NaN) - at[2];
      return [
        sin * x - cos * z - origin[0],
        (a[j + 1] ?? NaN) - at[1] - origin[1],
        cos * x + sin * z - origin[2],
      ];
    };
    for (let i = 0; i < (indices?.length ?? a.length / 3); i += 3) {
      const A = point(i),
        B = point(i + 1),
        C = point(i + 2);
      const ax = A[u] ?? NaN,
        ay = A[v] ?? NaN,
        bx = (B[u] ?? NaN) - ax,
        by = (B[v] ?? NaN) - ay,
        cx = (C[u] ?? NaN) - ax,
        cy = (C[v] ?? NaN) - ay;
      const d = bx * cy - by * cx;
      if (Math.abs(d) < 1e-9) continue;
      const s = (ay * cx - ax * cy) / d,
        t = (ax * by - ay * bx) / d;
      if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
      const dist =
        sign * ((A[axis] ?? NaN) * (1 - s - t) + (B[axis] ?? NaN) * s + (C[axis] ?? NaN) * t);
      if (!(dist >= 0 && dist < depth)) continue;
      depth = dist;
      const hit = surfaces?.find((r) => r.firstIndex <= i && r.firstIndex + r.indexCount > i);
      part = hit?.part ?? "";
      slot = hit?.slot ?? "";
    }
  }
  return { part, depth, slot };
}

for (const [name, build] of [
  ["chamber", buildHighCouncilChamber],
  ["rotunda", buildStarMapRotunda],
] as const) {
  it(
    "keeps " + name + " thresholds, contact and child addresses across real LOD reduction",
    async () => {
      const near = await build(0);
      let before = Infinity;
      for (const lod of lods) {
        const room = await build(lod, { cutaway: false }),
          report = audit(room);
        expect(report.triangles).toBeLessThan(before);
        before = report.triangles;
        expect(room.meshes).toHaveLength(room.complete.length);
        expect(room.meshes.length).toBeGreaterThan(near.meshes.length);
        expect(sha(room.contact)).toBe(sha(near.contact));
        expect(room.construction.attachments).toEqual(near.construction.attachments);
        expect(room.entry.socket).toMatchObject({
          at: [0, 0, 0],
          profile: "square",
          width: 2.4,
          height: 2.8,
        });
        expect(room.construction.attachments[0]?.contract).toBe("levels:Passage");
        const hit = ray(room, [0, 1.4, -1.1], 2, -1);
        expect(hit.part).toMatch(/^tower\.bay\.4\.lower$/);
        expect(room.construction.slots.find((s) => s.id === hit.slot)?.optical.kind).toBe(
          "transmissive",
        );
        expect(ray(room, [0, 1.4, -1.1], 2, -1, true).depth).toBeCloseTo(hit.depth, 4);
      }
    },
  );
  it(
    "fits an unquantized " +
      name +
      " approach on a translated, elevated deck without capping either stream",
    async () => {
      const o: Socket = {
        via: "edge",
        width: 2.139,
        height: 2.763,
        yaw: -0.638,
        at: [-17.51, 4.3, 2.119],
        profile: "square",
      };
      const room = await build(1, { radius: 8.9, bays: 11, throat: 1.24, projection: 0 }, o);
      audit(room);
      expect(room.entry.socket).toEqual(o);
      for (const solid of [true, false]) {
        for (const x of [-1, 0, 1]) {
          for (const y of [0.11, 1.4, 2.72])
            expect(ray(room, [x, y, 0.04], 2, -1, solid).depth).toBeGreaterThan(2.1);
          for (const z of [-0.04, -0.7, -1.26])
            expect(ray(room, [x, 0.25, z], 1, -1, solid).depth).toBeCloseTo(0.25, 4);
        }
        expect(ray(room, [1.11, 1.4, 0.04], 2, -1, solid).depth).toBeCloseTo(0.04, 4);
      }
    },
  );
}

it("resolves separate chair sockets and real independently selectable surfaces", async () => {
  const room = await buildHighCouncilChamber(0);
  expect(room.mounts).toHaveLength(12);
  const loose = await buildCouncilSeat();
  expect(loose.construction.attachments[0]?.contract).toBe(room.mounts[0]?.contract);
  for (const [i, mount] of room.mounts.entries()) {
    expect(
      room.construction.parts.find((p) => p.id === "tower.seat." + String(i))?.pose.position,
    ).toEqual(mount.pose.position);
    const [x, , z] = mount.pose.position;
    const hit = ray(room, [x, 2, z], 1, -1);
    expect(hit.part).toMatch(new RegExp("^tower\\.seat\\." + String(i) + "\\."));
    expect(ray(room, [x, 2, z], 1, -1, true).depth).toBeLessThan(2);
  }
  const empty = await buildHighCouncilChamber(1, { seats: 0 });
  expect(empty.construction.parts.some((p) => p.id.includes(".seat."))).toBe(false);
  expect(empty.mounts).toHaveLength(0);
});

it("uses light-field slots, not solid particles or untracked backdrop meshes", async () => {
  const m = await buildStarMapRotunda(0, { projection: 39 }),
    n = await buildStarMapRotunda(0, { projection: 0 });
  expect(m.construction.parts.filter((p) => p.id.startsWith("tower.field.point."))).toHaveLength(
    39,
  );
  expect(m.construction.slots.filter((s) => s.optical.kind === "ignored")).toHaveLength(78);
  expect(sha(m.contact)).toEqual(sha(n.contact));
  expect(n.construction.parts.some((p) => p.id === "tower.field")).toBe(false);
  expect(m.complete.some((d) => d.background)).toBe(false);
});

it("accepts a previously unseen recombination and verifies the real far and near room stock", async () => {
  const edits = {
    height: 9.74,
    radius: 11.73,
    bays: 13,
    flutes: 18,
    projection: 420,
    seats: 24,
    breakAngle: 58,
    lowEvery: 7,
    wideEvery: 5,
    arms: 7,
    beams: 13,
    petals: 23,
    sprigs: 48,
    seed: 44,
    clerestory: true,
    cutaway: false,
  };
  const room = await buildStarMapRotunda(0, edits);
  expect(audit(room).triangles).toBeGreaterThan(
    audit(await buildStarMapRotunda(2, edits)).triangles,
  );
  const other = await buildStarMapRotunda(0, edits);
  expect(room.complete.map((m) => sha(m.positions))).toEqual(
    other.complete.map((m) => sha(m.positions)),
  );
  expect(sha(room.contact)).toBe(sha(other.contact));
});

it("rejects cramped stock, contradictory profiles and malformed inputs before drawing", () => {
  expect(() => planTower(councilDefaults, { seats: 24, radius: 4 })).toThrow();
  expect(() => planTower(councilDefaults, { doorHeight: 4, height: 4.5 })).toThrow();
  expect(() => planTower(councilDefaults, { bays: 7.5 })).toThrow();
  const origin: Socket = {
    at: [0, 0, 0],
    via: "test",
    profile: "round",
    yaw: 0,
    width: 2.4,
    height: 2.8,
  };
  expect(() => planTower(councilDefaults, {}, origin)).toThrow(/adapter/);
  expect(() =>
    planTower(councilDefaults, { doorWidth: 3 }, { ...origin, profile: "square" }),
  ).toThrow(/adapter/);
});
for (const [i, b] of jediTowerCards.entries()) {
  it(
    "round-trips the actual " + b.id + " presets without changing the resident outputs",
    async () => {
      for (const preset of b.presets)
        for (const lod of lods) {
          const c = { ...preset.values, lod };
          const gallery = await b.build(c);
          const direct = await (
            i === 2 ? buildCouncilSeat : i === 1 ? buildStarMapRotunda : buildHighCouncilChamber
          )(lod, c);
          audit(direct);
          expect(gallery.meshes.filter((d) => !d.background).map((d) => sha(d.positions))).toEqual(
            direct.meshes.map((d) => sha(d.positions)),
          );
        }
    },
  );
}

it("keeps seating lofts valid at the smallest arm rise and a nearly retracted shield", async () => {
  const chair = { seatBack: 0.69, seatBase: 0.35, armRise: 0.01, seatCurve: 0 };
  for (const lod of lods) {
    audit(await buildCouncilSeat(lod, chair));
    audit(await buildHighCouncilChamber(lod, { ...chair, wideEvery: 1, shield: 0.01 }));
  }
  await expect(buildCouncilSeat(0, { ...chair, armRise: 0.35 })).rejects.toThrow(/armrest/);
});

it("closes the display sky seam without inserting a sky into the chamber or cutaway", async () => {
  const card = jediTowerCards[1];
  if (!card?.presets[0]) throw Error("Missing rotunda");
  const values = { ...card.presets[0].values, cutaway: false, lod: 2, seed: 468 };
  const getSky = async (changes: Readonly<Record<string, boolean | number>>) =>
    (await card.build({ ...values, ...changes })).meshes.find((d) => d.background)?.surfaceMap;
  const sky = await getSky({});
  if (!sky) throw Error("Expected gallery atmosphere");
  const { width, height, rgba } = sky;
  for (let y = 0; y < height; y++) {
    const x = y * width * 4;
    const last = x + (width - 1) * 4;
    expect(rgba.subarray(x, x + 4)).toEqual(rgba.subarray(last, last + 4));
  }
  expect(await getSky({ cutaway: true })).toBeUndefined();
  expect(await getSky({ starfield: false })).toBeUndefined();
  expect((await getSky({ horizon: -12 }))?.rgba.some((v, i) => v !== rgba[i])).toBe(true);
});

it("never lights masonry or upholstery via an imported fill, even in a rotated tower", async () => {
  for (const card of jediTowerCards)
    expect(card.fields.find((f) => f.key === "ambient")?.visibleWhen).toEqual([]);
  const source: Socket = {
    via: "dock",
    profile: "square",
    at: [14, 3.5, -6],
    width: 2.4,
    height: 2.8,
    yaw: -Math.PI / 4,
  };
  const emitter = /\.(light|sparkle|halo)$/u;
  const response = (m: Result) =>
    m.complete
      .filter((d) => !emitter.test(d.material))
      .map((d) => {
        expect(d.colors).toBeUndefined();
        expect(d.emission ?? 0).toBe(0);
        return [d.material, d.color, d.metallic, d.roughness, d.opacity, d.detail];
      });
  for (const lod of lods) {
    const seat = await buildCouncilSeat(lod, { ambient: 0.7 });
    expect(response(seat)).toHaveLength(seat.complete.length);
    for (const build of [buildHighCouncilChamber, buildStarMapRotunda]) {
      const a = await build(lod, { ambient: 0, glow: 0, light: 0xff0000 });
      const b = await build(lod, { ambient: 0.7, glow: 3, light: 0x0000ff }, source);
      expect(response(a)).toEqual(response(b));
      expect(a.complete.some((d) => d.material.endsWith(".light") && d.emission)).toBe(false);
      expect(b.complete.find((d) => d.material.endsWith(".light"))).toMatchObject({
        emission: 3,
        color: [0, 0, 1],
      });
    }
  }
  await expect(buildCouncilSeat(1, { ambient: 0.71 })).rejects.toThrow();
});
