import { describe, expect, it } from "vitest";
import { discover, readSettings } from "../../../apps/client/gallery/catalog";
import { buildRoadway } from "@scenurgy/routes-pack/roadway";
import { checkJoin, routePort } from "@scenurgy/routes-pack/core";
import {
  buildPedestrian,
  pedestrianGallery,
  planPedestrian,
} from "@scenurgy/routes-pack/pedestrian";

describe("Metric pedestrian corridor", () => {
  it("uses a sidewalk datum, not the road centre; preserves width and tangent through two joins", () => {
    const sidewalk = routePort(
      { origin: [-1.7, 4.2, -8], length: 8 },
      "end",
      1.65,
      "walk",
      "sidewalk",
    );
    const a = planPedestrian(
      { length: 7.5, bend: -31, endWidth: 2.9, rise: 0.25, crown: 28, rut: 12 },
      { from: sidewalk },
    );
    expect(checkJoin(sidewalk, a.ports[0])).toEqual({ ok: true });
    expect(a.rows[0]?.a.deck[0]).toEqual([-1.7 - 1.65 / 2, 4.2, 0]);
    const b = planPedestrian(
      { steps: 15, flight: 6, length: 13, rise: -2.7, bend: 39 },
      { from: a.ports[1] },
    );
    expect(checkJoin(a.ports[1], b.ports[0])).toEqual({ ok: true });
    expect(b.rows.at(-1)?.b.deck[0]?.[1]).toBeCloseTo(1.75);
    expect(() => planPedestrian({ width: 2.95 }, { from: a.ports[1] })).toThrow(/width/iu);
    expect(() => planPedestrian({}, { from: { ...sidewalk, surface: "road" } })).toThrow(
      /surface/iu,
    );
    expect(() => planPedestrian({}, { from: sidewalk, origin: [-1.7, 4.21, 0] })).toThrow(/gap/iu);
  });
  it("conserves arc length, elevations and real landings on 120 held-out ramps and stair runs", () => {
    for (let i = 0; i < 120; i++) {
      const steps = i % 3 === 0 ? 0 : 2 + (i % 21);
      const rise = (i % 2 === 0 ? 1 : -1) * (steps || 4) * 0.17;
      const length = 16 + (i % 7),
        bend = ((i * 37) % 165) - 82;
      const { rows, ports } = planPedestrian(
        {
          steps,
          rise,
          length,
          bend,
          width: 1 + (i % 10) * 0.1,
          endWidth: 2.5,
          flight: 7,
          landing: 1.3,
        },
        { origin: [i, -2, 4], heading: i * 19 - 90 },
      );
      expect(ports[1].center[1]).toBeCloseTo(-2 + rise);
      let jumps = 0,
        rests = 0;
      for (const [j, row] of rows.entries()) {
        const previous = rows[j - 1];
        if (steps && row.a.deck[0]?.[1] !== row.b.deck[0]?.[1]) throw new Error("Pitched tread");
        if (!previous) continue;
        if (row.a.t !== previous.b.t || row.a.underside !== previous.b.underside)
          throw new Error("Longitudinal crack");
        if (row.level === previous.level) continue;
        jumps++;
        if (row.part.startsWith("landing.") && row.level < steps) rests++;
        const y = (row.a.deck[0]?.[1] ?? NaN) - (previous.b.deck[0]?.[1] ?? NaN);
        if (!(Math.abs(y - rise / steps) < 1e-9)) throw new Error("Unequal riser heights");
      }
      expect(jumps).toBe(steps);
      expect(rests).toBe(steps ? Math.floor((steps - 1) / 7) : 0);
      expect(rows.reduce((sum, row) => sum + (row.b.t - row.a.t) * length, 0)).toBeCloseTo(length);
    }
  });
  it("keeps the two surveyed toes independent; never displaces the clear passage", () => {
    const { rows } = planPedestrian(
      {
        length: 6,
        width: 2,
        endWidth: 3,
        bend: 0,
        course: 0.5,
        leftShoulder: 0.7,
        rightShoulder: 0.4,
      },
      { leftGround: [-0.1, 0.3, -0.2], rightGround: [-0.3, -0.1] },
    );
    expect(rows[5]?.b.left.toe[1]).toBeCloseTo(0.3);
    expect(rows[5]?.b.right.toe[1]).toBeCloseTo(-0.2);
    expect(rows[5]?.b.width).toBeCloseTo(2.5);
  });
  it("rejects unresolved geometry and unsupported resource demands instead of dropping controls", () => {
    expect(() => planPedestrian({ steps: 10, rise: 0.13 })).toThrow(/riser/iu);
    expect(() => planPedestrian({ steps: 10, rise: 2, flight: 3, length: 5 })).toThrow(
      /landings/iu,
    );
    expect(() =>
      planPedestrian({ steps: 10, rise: 2, flight: 12, length: 4.1, width: 2.4, bend: 73 }),
    ).toThrow(/inner tread/iu);
    expect(() => planPedestrian({ steps: 0, rise: -8 })).toThrow(/grade/iu);
    expect(() => planPedestrian({ length: 3, bend: -160, rightShoulder: 1 })).toThrow(/radius/iu);
    expect(() =>
      planPedestrian({ length: 50, course: 0.15, width: 8, endWidth: 8, block: 0.2 }),
    ).toThrow(/budget/iu);
    expect(() => planPedestrian({}, { leftGround: [0] })).toThrow(/shoulder/iu);
    expect(() => planPedestrian({}, { origin: [100000, 0, 0] })).toThrow(/rebase/iu);
    expect(() => planPedestrian({ steps: 2.5 })).toThrow(/step/iu);
    expect(() => planPedestrian({ width: NaN })).toThrow();
  });
});

/** @param xyz - Unindexed CCW triangles in metres. @param x - Test point.
 * @param z - Test point. @returns Height of the highest intersection from
 * above. Solve in XZ only; vertical faces cannot carry an upward ray hit. */
function height(xyz: Float32Array, x: number, z: number) {
  let hit = -Infinity;
  for (let i = 0; i < xyz.length; i += 9) {
    const ax = xyz[i] ?? NaN,
      ay = xyz[i + 1] ?? NaN,
      az = xyz[i + 2] ?? NaN;
    const bx = (xyz[i + 3] ?? NaN) - ax,
      bz = (xyz[i + 5] ?? NaN) - az;
    const cx = (xyz[i + 6] ?? NaN) - ax,
      cz = (xyz[i + 8] ?? NaN) - az;
    const det = bz * cx - bx * cz;
    if (det <= 1e-11) continue;
    const s = ((z - az) * cx - (x - ax) * cz) / det,
      t = ((x - ax) * bz - (z - az) * bx) / det;
    if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
    hit = Math.max(hit, ay * (1 - s - t) + s * (xyz[i + 4] ?? NaN) + t * (xyz[i + 7] ?? NaN));
  }
  return hit;
}
/** @param values - An actual public build. @param x - Sample X. @param z -
 * Sample Z. @returns Closest emitted optical part and height. No reliance on
 * the contact digest, nominal profile or the author's internal tile layout. */
function pick(
  values: Pick<Awaited<ReturnType<typeof buildPedestrian>>, "meshes">,
  x: number,
  z: number,
) {
  let y = -Infinity,
    part = "";
  for (const mesh of values.meshes) {
    for (const range of mesh.surfaces ?? []) {
      const xyz = new Float32Array(range.indexCount * 3);
      for (let j = 0; j < range.indexCount; j++) {
        const i = mesh.indices[range.firstIndex + j] ?? NaN;
        xyz.set(mesh.positions.subarray(3 * i, 3 * i + 3), 3 * j);
      }
      const hit = height(xyz, x, z);
      if (hit > y) {
        y = hit;
        part = range.part;
      }
    }
  }
  return { y, part };
}
describe("Pedestrian physical & optical evidence", () => {
  for (const preset of pedestrianGallery.presets) {
    it("pins collision, ports and budget through all LODs: " + preset.name, async () => {
      let triangles = Infinity,
        bytes = Infinity,
        digest = "";
      for (const lod of [0, 1, 2]) {
        const result = await buildPedestrian({ ...preset.values, lod });
        const { meshes, stats, construction, contact } = result;
        const parts = new Set(construction.parts.map((p) => String(p.id)));
        const owners = new Map<string, string>(construction.slots.map((s) => [s.id, s.part]));
        let total = 0,
          size = 0;
        for (const m of meshes) {
          let first = 0;
          for (const range of m.surfaces ?? []) {
            if (
              range.firstIndex !== first ||
              owners.get(range.slot) !== range.part ||
              !parts.has(range.part)
            )
              throw new Error("Unowned surface " + range.part);
            first += range.indexCount;
          }
          expect(first).toBe(m.indices.length);
          total += m.indices.length / 3;
          size += m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength;
        }
        expect(total).toBe(stats.triangles);
        expect(size).toBe(stats.bytes);
        expect(total).toBeLessThan(triangles);
        expect(size).toBeLessThan(bytes);
        expect(size).toBeLessThan(2 * 1024 * 1024);
        triangles = total;
        bytes = size;
        expect(construction.attachments).toHaveLength(2);
        expect(construction.lods.map((l) => l.ports.length)).toEqual([2, 2, 2]);
        expect(construction.colliders[0]).toMatchObject({
          response: "solid",
          shape: { kind: "mesh", digest: result.digest },
        });
        if (digest) expect(result.digest).toBe(digest);
        digest = result.digest;
        expect(contact.length % 9).toBe(0);
        if (lod === 2)
          expect([...parts].some((p) => p.includes(".unit.") || p.includes(".pebble."))).toBe(
            false,
          );
      }
    });
  }
  it("actually supports every step, both intermediate rests and both endpoints in either direction", async () => {
    // 2 m aprons + 2 m rests + six 0.5 m treads → 7 m, nine risers.
    for (const sign of [-1, 1]) {
      const { contact, construction } = await buildPedestrian({
        length: 7,
        bend: 0,
        steps: 9,
        flight: 3,
        rise: 1.62 * sign,
        landing: 1,
        apron: 1,
        tiled: false,
        nose: 55,
      });
      const probes = [0, 1.25, 1.75, 2.5, 3.25, 3.75, 4.5, 5.25, 5.75, 7];
      for (const [i, z] of probes.entries()) {
        for (const x of [-1.18, 0, 1.18])
          expect(height(contact, x, z)).toBeCloseTo(sign * i * 0.18, 5);
      }
      for (const part of ["nosing.1", "nosing.9", "landing.3", "landing.6", "tread.7", "riser.3"]) {
        expect(construction.parts.some((p) => p.id === "pedestrian." + part)).toBe(true);
      }
    }
  });
  it("picks two individual blocks, joint, inlay and curb; broken masonry reveals a continuous lower bed", async () => {
    const p = {
      length: 4,
      bend: 0,
      width: 2,
      endWidth: 2,
      course: 0.5,
      block: 0.5,
      bond: 0,
      irregularity: 0,
      wear: 0,
      guide: 0.5,
      leftCurb: 0.2,
    };
    const a = await buildPedestrian(p),
      b = await buildPedestrian({ ...p, missing: 1 });
    expect(pick(a, -0.75, 0.25).part).toBe("pedestrian.pavement.unit.0.0");
    expect(pick(a, -0.25, 0.25).part).toBe("pedestrian.pavement.unit.0.1");
    expect(pick(a, -0.5, 0.25).part).toBe("pedestrian.pavement");
    expect(pick(a, -1.1, 0.25).part).toBe("pedestrian.left.inlay");
    expect(pick(a, -1.17, 0.25).part).toBe("pedestrian.left.curb");
    expect(pick(b, -0.75, 0.25).part).toBe("pedestrian.pavement");
    expect(pick(a, -0.75, 0.25).y - pick(b, -0.75, 0.25).y).toBeCloseTo(0.007, 5);
    expect(a.digest).toBe(b.digest);
    expect(b.facts["Visible units"]).toBe(0);
  });
  it("partitions the surface without coplanar overlay, gaps or a hidden second floor", async () => {
    for (const lod of [0, 1, 2]) {
      const m = await buildPedestrian({
        lod,
        width: 2,
        endWidth: 2,
        length: 4,
        bend: 0,
        course: 0.37,
        block: 0.39,
        crown: 26,
        rut: 40,
        irregularity: 0.8,
        leftCurb: 0,
        rightCurb: 0,
        missing: 0.17,
      });
      // Sum projected optical triangle areas; the exact top footprint
      // is the same 8 m² irrespective of relief and the block pattern.
      let projected = 0;
      for (const mesh of m.meshes) {
        for (const r of mesh.surfaces ?? []) {
          if (!r.part.startsWith("pedestrian.pavement")) continue;
          const at = (i: number, k: number) =>
            mesh.positions[3 * (mesh.indices[i] ?? NaN) + k] ?? NaN;
          for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
            const x = at(i, 0),
              z = at(i, 2);
            const area =
              (at(i + 1, 2) - z) * (at(i + 2, 0) - x) - (at(i + 2, 2) - z) * (at(i + 1, 0) - x);
            if (area < -1e-7) throw new Error("Inverted pavement patch");
            projected += area / 2;
          }
        }
      }
      expect(projected).toBeCloseTo(8, 4);
      expect(height(m.contact, 0, 2)).toBeCloseTo(0.026, 5);
      expect(height(m.contact, 0.5, 2)).toBeCloseTo(0.026 * 0.75 - 0.04, 5);
    }
  });
  it("replays direct and Gallery recipes exactly; rejects unknown fields, impossible trim and cancelled jobs", async () => {
    const p = {
      ...pedestrianGallery.presets[2]?.values,
      seed: 941,
      steps: 0,
      lod: 1,
      course: 0.48,
      block: 0.39,
      stock: "timber" as const,
    };
    const a = await pedestrianGallery.build(p),
      b = await buildPedestrian(p);
    expect(a.facts).toEqual(b.facts);
    expect(a.meshes.map((m) => m.positions)).toEqual(b.meshes.map((m) => m.positions));
    await expect(pedestrianGallery.build({ ...p, style: "royal" })).rejects.toThrow();
    await expect(buildPedestrian({ steps: 4, rise: 0.18, nose: 55 })).rejects.toThrow(/nosing/iu);
    const controller = new AbortController();
    controller.abort();
    await expect(buildPedestrian({}, {}, controller.signal)).rejects.toThrow();
  });
});

describe("Actual roadway to pedestrian seams", () => {
  it("attaches to either asymmetric raised sidewalk, then measures both contact and optical sides", async () => {
    const road = await buildRoadway(
      { origin: [3.6, 4, 12], length: 22, bend: -47, rise: 0.76, easing: 1, heading: 83 },
      {
        lanes: 3,
        laneWidth: 3.2,
        walkLeft: 2.35,
        walkRight: 1.85,
        curb: 0.18,
        holes: 0.3,
        seed: 317,
      },
    );
    for (const id of ["start.left", "end.right"]) {
      const from = road.ports.find((p) => p.id === id);
      if (!from) throw new Error("Missing sidewalk " + id);
      const walk = await buildPedestrian(
        {
          length: 9.3,
          bend: 31,
          endWidth: 2.7,
          rise: 0.38,
          block: 0.34,
          course: 0.24,
          leftCurb: 0,
          rightCurb: 0,
          stock: "ceramic",
          seed: 826,
        },
        { from },
      );
      expect(checkJoin(from, walk.ports[0])).toEqual({ ok: true });
      expect(walk.ports[1].width).toBe(2.7);
      expect(from.center[1]).toBeCloseTo(id === "start.left" ? 4.18 : 4.94, 6);
      // Read the two actual single-precision solids. At ±0.2 mm along
      // travel a ray must still find the expected raised top, not the
      // contiguous traffic lane or a backing slab. Sample across 96% of it.
      for (const f of [-0.48, -0.25, 0, 0.25, 0.48]) {
        const x = from.center[0] + from.right[0] * from.width * f,
          z = from.center[2] + from.right[2] * from.width * f;
        const dx = from.forward[0] * 0.0002,
          dz = from.forward[2] * 0.0002;
        expect(height(road.contact, x - dx, z - dz)).toBeCloseTo(from.center[1], 4);
        expect(height(walk.contact, x + dx, z + dz)).toBeCloseTo(from.center[1], 4);
        if (Math.abs(f) < 0.4) {
          const before = pick(road, x - dx, z - dz),
            after = pick(walk, x + dx, z + dz);
          expect(before.part).toMatch(/\.sidewalk$/u);
          expect(after.part).toBe("pedestrian.pavement");
          expect(after.y).toBeCloseTo(before.y, 4);
        }
      }
      const [x, y, z] = from.center;
      expect(() => planPedestrian({}, { from, origin: [x, y + 0.02, z] })).toThrow(/gap/iu);
      expect(() => planPedestrian({}, { from, origin: [x + 6, y, z] })).toThrow(/gap/iu);
    }
  });
  it("requires a real matching grade; a rolled or non-walkable road port does not silently flatten", async () => {
    const road = await buildRoadway({ length: 20, rise: 1, easing: 0 }, { walkRight: 2.15 });
    const from = road.ports.find((p) => p.id === "end.right"),
      cars = road.ports.find((p) => p.id === "end");
    if (!from || !cars) throw new Error("Missing section");
    const walk = await buildPedestrian(
      { length: 8, rise: 0.4, easing: 0, bend: 0, tiled: false },
      { from },
    );
    expect(checkJoin(from, walk.ports[0]).ok).toBe(true);
    const [x, y, z] = from.center;
    expect(height(walk.contact, x, z + 0.5)).toBeCloseTo(y + 0.025, 5);
    expect(height(road.contact, x, z - 0.5)).toBeCloseTo(y - 0.025, 5);
    expect(() => planPedestrian({ steps: 4, rise: 0.68 }, { from })).toThrow(/grade/iu);
    expect(() => planPedestrian({}, { from: cars })).toThrow(/surface/iu);
    const banked = await buildRoadway({ length: 9, bank: -5 }, { walkLeft: 1.55 });
    const bank = banked.ports.find((p) => p.id === "end.left");
    if (!bank) throw new Error("Missing banked sidewalk");
    expect(() => planPedestrian({}, { from: bank })).toThrow(/bank/iu);
  });
});

describe("Crossfall transitions", () => {
  it("preserves earlier flat Gallery files but never guesses the missing half of a new transition", async () => {
    const { catalog } = await discover({
      "routes/gallery.ts": () => Promise.resolve({ default: [pedestrianGallery] }),
    });
    expect(catalog.warnings).toEqual([]);
    const item = catalog.items[0],
      preset = item?.presets[0];
    if (!item || !preset) throw new Error("Missing pedestrian editor");
    const { bank, endBank, ...original } = preset.values;
    expect([bank, endBank]).toEqual([0, 0]);
    const file = { builder: "routes/pedestrian", version: 1, values: original };
    expect(readSettings(item, file)).toEqual(preset.values);
    expect(() => readSettings(item, { ...file, values: { ...original, bank: -4 } })).toThrow();
    const result = await pedestrianGallery.build({
      ...preset.values,
      steps: 0,
      rise: 0.33,
      bank: 6,
      endBank: -2.5,
    });
    expect(result.facts["Walk ports"]).toBe(2);
  });
  it("rolls both raised road approaches into a level stair landing, independent of LOD", async () => {
    const road = await buildRoadway(
      {
        origin: [-6.5, 2, 11],
        length: 24,
        heading: -47,
        bend: 41,
        rise: 0.54,
        easing: 1,
        bank: 8.5,
      },
      { walkLeft: 2.05, walkRight: 1.7, curb: 0.21, lanes: 3 },
    );
    for (const [id, bank] of [
      ["end.left", 8.5],
      ["start.right", -8.5],
    ] as const) {
      const from = road.ports.find((p) => p.id === id);
      if (!from) throw new Error("No sidewalk to fit");
      let digest = "";
      for (const lod of [2, 1, 0]) {
        const adapter = await buildPedestrian(
          {
            bank,
            endBank: 0,
            length: 8.5,
            bend: 33,
            rise: 0.2,
            course: 0.45,
            block: 0.46,
            crown: 17,
            endWidth: 2.6,
            lod,
          },
          { from },
        );
        expect(checkJoin(from, adapter.ports[0]).ok).toBe(true);
        if (digest) expect(adapter.digest).toBe(digest);
        digest = adapter.digest;
        const steps = await buildPedestrian(
          { bend: -18, length: 7, steps: 11, rise: 1.87, flight: 6, tiled: false, lod },
          { from: adapter.ports[1] },
        );
        expect(checkJoin(adapter.ports[1], steps.ports[0]).ok).toBe(true);
        // Both joins, measured at three positions in each clear strip.
        // End heights differ across the tilted entry, but are exactly
        // horizontal at the remote end where a flat stair must start.
        for (const [joint, previous, next] of [
          [from, road, adapter],
          [adapter.ports[1], adapter, steps],
        ] as const) {
          for (const f of [-0.34, 0, 0.34]) {
            const x = joint.center[0] + joint.right[0] * joint.width * f;
            const z = joint.center[2] + joint.right[2] * joint.width * f;
            const y = joint.center[1] + joint.right[1] * joint.width * f;
            const dx = joint.forward[0] * 0.00016,
              dz = joint.forward[2] * 0.00016;
            expect(height(previous.contact, x - dx, z - dz)).toBeCloseTo(y, 4);
            expect(height(next.contact, x + dx, z + dz)).toBeCloseTo(y, 4);
            expect(pick(previous, x - dx, z - dz).y).toBeCloseTo(y, 4);
            expect(pick(next, x + dx, z + dz).y).toBeCloseTo(y, 4);
          }
        }
      }
    }
  });
  it("follows a pitched roll in all three axes, with independent nonzero exit bank", async () => {
    const road = await buildRoadway(
      { length: 20, heading: 19, rise: 1, bank: -7 },
      { walkRight: 2.2, curb: 0.19 },
    );
    const from = road.ports.find((p) => p.id === "end.right");
    if (!from) throw new Error("Missing sidewalk");
    const adapter = await buildPedestrian(
      { bank: -7, endBank: 4.5, length: 10, rise: 0.5, easing: 0, bend: 38, endWidth: 3.1 },
      { from },
    );
    expect(checkJoin(from, adapter.ports[0]).ok).toBe(true);
    expect(adapter.ports[1].right[1]).toBeCloseTo(
      Math.sin((4.5 * Math.PI) / 180) / Math.hypot(1, 0.05),
      6,
    );
    // Every extreme *packing* vertex of the actual two solids must coincide.
    for (const f of [-0.5, 0.5]) {
      const target = from.center.map((c, i) => c + (from.right[i] ?? NaN) * from.width * f);
      for (const mesh of [road.contact, adapter.contact]) {
        let nearest = Infinity;
        for (let i = 0; i < mesh.length; i += 3) {
          const dist = Math.hypot(...target.map((x, j) => (mesh[i + j] ?? NaN) - x));
          nearest = Math.min(nearest, dist);
        }
        expect(nearest).toBeLessThan(0.00001);
      }
    }
  });
  it("refuses banked treads, aggressive twist, incompatible roll and out-of-range values", () => {
    expect(() => planPedestrian({ steps: 4, rise: 0.64, bank: 1 })).toThrow(/crossfall/iu);
    expect(() =>
      planPedestrian({ length: 1, bend: 0, bank: -12, endBank: 12, width: 6, endWidth: 6 }),
    ).toThrow(/crossfall/iu);
    const from = routePort({ length: 8, bank: 4 }, "end", 1.4, "walk");
    expect(() => planPedestrian({ bank: -4 }, { from })).toThrow(/bank/iu);
    expect(() => planPedestrian({ bank: 12.1 })).toThrow(/crossfall/iu);
  });
});
