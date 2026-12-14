import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildStationModule,
  stationCards,
  stationFinish,
  planStationModule,
  stationKinds,
  stationSymbols,
  verifyStation,
} from "@scenurgy/star-wars-pack/levels/death-star/station";

const levels = [0, 1, 2] as const;
const digest = (v: Float32Array | Uint8Array) => createHash("sha256").update(v).digest("hex");

/** Project actual rendered or physical triangles onto a plane normal
 * to a world axis. Returning axial hit distances, not bounds, catches a
 * misplaced solid despite a correct-looking pair of socket metadata. */
function hits(
  axis: 0 | 1 | 2,
  u: number,
  v: number,
  geometry: Float32Array | readonly GalleryMesh[],
) {
  const result: number[] = [];
  const scan = (p: Float32Array, indices?: GalleryMesh["indices"]) => {
    const count = indices?.length ?? p.length / 3;
    for (let i = 0; i < count; i += 3) {
      const sample = (vertex: number, offset: number) =>
        p[3 * (indices?.[i + vertex] ?? i + vertex) + ((axis + offset) % 3)] ?? NaN;
      const x = sample(0, 1),
        y = sample(0, 2);
      const ux = sample(1, 1) - x,
        uy = sample(1, 2) - y,
        vx = sample(2, 1) - x,
        vy = sample(2, 2) - y;
      const det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-10) continue;
      const a = ((u - x) * vy - (v - y) * vx) / det,
        b = ((v - y) * ux - (u - x) * uy) / det;
      if (a >= -1e-7 && b >= -1e-7 && a + b <= 1 + 1e-7)
        result.push((1 - a - b) * sample(0, 0) + a * sample(1, 0) + b * sample(2, 0));
    }
  };
  if (geometry instanceof Float32Array) scan(geometry);
  else for (const m of geometry) scan(m.positions, m.indices);
  return result;
}

describe("Death Star station kit", () => {
  it.each(stationKinds)(
    "validates the intact %s at all LODs and preserves physical datums",
    async (kind) => {
      let contact: string | undefined;
      let ports: unknown;
      let triangles = Infinity;
      for (const lod of levels) {
        const r = await buildStationModule(kind, lod, { cutaway: true });
        await verifyStation(r);
        expect(r.meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(r.triangles);
        expect(r.triangles).toBeLessThan(triangles);
        triangles = r.triangles;
        expect(r.complete.length).toBeLessThanOrEqual(12);
        expect(r.facts["Shared images"]).toBe(lod === 2 ? 0 : 1);
        expect(r.complete.every((m) => m.surfaces?.length)).toBe(true);
        expect(r.complete.some((m) => m.metallic === 0.8)).toBe(true);
        expect(r.complete.some((m) => m.emission)).toBe(true);
        if (!lod) {
          contact = digest(r.contact);
          ports = r.ports;
        }
        expect(digest(r.contact)).toBe(contact);
        expect(r.ports).toEqual(ports);
      }
    },
    15000,
  );
  it("keeps dense monochrome lamp sets within a 16-bit material draw", async () => {
    // The raw high boundary selects distant LOD. The more expensive case
    // instead pairs maximum emitters with minimum panel pitch at near LOD.
    const well = await buildStationModule("shaft", 0, {
      width: 36,
      depth: 36,
      height: 44,
      cells: 8,
      lamps: 5,
      warmth: 1,
      pitch: 1.5,
      channel: true,
    });
    await verifyStation(well);
    expect(well.complete.every((m) => m.positions.length / 3 <= 65535)).toBe(true);
    expect(well.triangles).toBeLessThan(35000);
    expect(well.bytes).toBeLessThan(3 * 1024 * 1024);
  }, 10000);
  it("keeps edited colour and light gain out of the same neutral tile", async () => {
    const a = await buildStationModule("corridor", 0, { warmth: 0, intensity: 0 });
    const b = await buildStationModule("spine", 0, {
      warmth: 1,
      intensity: 2.8,
      polish: 0.9,
      deck: 0x1843a2,
    });
    const tile = (m: typeof a) => m.complete.find((v) => v.surfaceMap)?.surfaceMap?.rgba;
    const x = tile(a),
      y = tile(b);
    if (!x || !y) throw Error("Missing neutral sheet");
    expect(x === y).toBe(false);
    expect(digest(x)).toBe(digest(y));
    expect(a.complete.some((m) => m.emission)).toBe(false);
    const shared = stationFinish(1);
    const maps = new Set<ArrayBufferLike>();
    for (const kind of ["shaft", "operations", "instrument"] as const) {
      const m = await buildStationModule(kind, 1, {}, shared);
      for (const v of m.complete) if (v.surfaceMap) maps.add(v.surfaceMap.rgba.buffer);
    }
    expect(maps.size).toBe(1);
  });
  it("binds two physically different monitors and every retained sight range to explicit owners", async () => {
    const m = await buildStationModule("operations", 0);
    const parts = new Map(m.construction.parts.map((p) => [p.id as string, p]));
    const slots = new Map(m.construction.slots.map((s) => [s.id as string, s]));
    const visible = new Set<string>();
    for (const g of m.complete) {
      for (const r of g.surfaces ?? []) {
        const part = parts.get(r.part),
          slot = slots.get(r.slot);
        if (!part || !slot || part.id !== slot.part) throw Error("Orphan range: " + r.slot);
        visible.add(part.id);
      }
    }
    const a = "station.podium.monitor.0.readout",
      b = "station.podium.monitor.2.readout";
    for (const id of [a, b]) {
      expect(visible.has(id)).toBe(true);
      expect(parts.get(id)?.type).toBe("star-wars:station.part.screen");
      expect(parts.get(id)?.parent).toBe(id.slice(0, id.lastIndexOf(".")));
      expect(slots.get(id + ".frame")?.optical.kind).toBe("opaque");
    }
    expect(parts.get("station.podium.monitor.0")?.pose.position).not.toEqual(
      parts.get("station.podium.monitor.2")?.pose.position,
    );
  });
  it("offers a complete independent editor for every pedestrian role", async () => {
    expect(new Set(stationSymbols.map((s) => s.id)).size).toBe(stationSymbols.length);
    expect(new Set(stationCards.map((c) => c.id)).size).toBe(9);
    for (const card of stationCards) {
      expect(card.fields.length).toBeGreaterThan(14);
      const printed = new Set<string>();
      for (const preset of card.presets) {
        const result = await card.build(preset.values);
        const h = createHash("sha256");
        for (const m of result.meshes) {
          h.update(m.positions);
          h.update(m.indices);
        }
        printed.add(h.digest("hex"));
      }
      expect(printed.size).toBe(card.presets.length);
      for (const high of [false, true]) {
        const assignment = Object.fromEntries(
          card.fields.map((f) => [f.key, f.kind === "range" ? (high ? f.max : f.min) : high]),
        );
        expect((await card.build(assignment)).meshes.length).toBeGreaterThan(0);
      }
    }
  }, 20000);
  it("exercises held-out cross passages for every decorated room and keeps the whole clear section free", async () => {
    for (const kind of stationKinds) {
      if (kind === "stair" || kind === "shaft") continue;
      const m = await buildStationModule(kind, 0, {
        left: true,
        right: true,
        forward: true,
        consoles: 6,
        pipes: 5,
        radius: 2.3,
        reveal: 0.32,
      });
      expect(m.plan.ports.map((s) => s.via)).toEqual(["front", "back", "west", "east"]);
      for (const geometry of [m.contact, m.complete]) {
        for (const lateral of [-2.091, 0.032, 2.091])
          for (const y of [0.078, 1.29, 3.787]) {
            expect(hits(0, y, lateral, geometry), kind + " across X").toEqual([]);
            expect(hits(2, lateral, y, geometry), kind + " along Z").toEqual([]);
          }
      }
    }
  }, 15000);
  it("mates the native straight and cool elbow, refusing a phantom fourth opening", async () => {
    const a = await buildStationModule("corridor", 0, { depth: 16.321 });
    const b = await buildStationModule("spine", 2, { depth: 8, right: true, forward: false });
    const rear = a.plan.ports[1],
      front = b.plan.ports[0];
    if (!rear || !front) throw Error("Missing room mouths");
    expect(rear.profile).toBe(front.profile);
    expect(rear.width).toBe(front.width);
    expect(rear.height).toBe(front.height);
    expect(Math.cos(rear.yaw - front.yaw)).toBeCloseTo(-1);
    const dz = rear.at[2] - front.at[2];
    for (const [r, sign] of [
      [a, 1],
      [b, -1],
    ] as const) {
      for (const g of [r.contact, r.complete])
        expect(hits(2, 0.257, 1.41, g).filter((d) => sign * d > 0)).toEqual([]);
      const threshold = r.plan.z * sign - sign * 0.001;
      expect(hits(1, threshold, 0.28, r.contact).some((y) => Math.abs(y) < 1e-6)).toBe(true);
      expect((sign > 0 ? 0 : dz) + r.plan.z * sign).toBeCloseTo(rear.at[2]);
    }
    expect(b.plan.ports.map((t) => t.via)).toEqual(["front", "east"]);
    expect(hits(0, 1.8, 0.15, b.contact)).toEqual([-b.plan.x]);
    expect(hits(2, 0.15, 1.8, b.contact)).toEqual([b.plan.z]);
  });
  it("verifies actual stair step heights and refuses a flight too steep for the admitted run", async () => {
    for (const [rise, depth] of [
      [7.2, 18],
      [4.5, 12],
      [2.88, 6],
    ] as const) {
      const m = await buildStationModule("stair", 1, { rise, depth });
      const { z, landing, steps, ports } = m.plan;
      expect(ports[1]?.at[1]).toEqual(rise);
      for (let j = 0; j < steps; j++) {
        const v = -z + landing + ((depth - 2 * landing) * (j + 0.5)) / steps;
        const floor = Math.min(...hits(1, v, 0.46, m.contact));
        expect(floor).toBeCloseTo((rise * (j + 1)) / steps, 5);
      }
    }
    expect(() => planStationModule("stair", { depth: 6, rise: 2.89 })).toThrow(/280 mm/);
    expect(() => planStationModule("stair", { left: true })).toThrow(/landing/);
  });
  it("opens only the dedicated lower seats, with a solid transparent walking pane above", async () => {
    for (const lod of levels) {
      const m = await buildStationModule("shaft", lod, { channel: true });
      expect(m.plan.ports.map((s) => s.via)).toEqual(["west", "east"]);
      expect(
        m.ports.filter((p) => p.contract === "star-wars:station.beam").map((p) => p.pose.position),
      ).toEqual([
        [-14, -10, 0],
        [14, -10, 0],
      ]);
      for (const g of [m.complete, m.contact]) {
        for (const y of [-12.91, -10, -7.09])
          for (const z of [-2.91, 0.13, 2.91]) expect(hits(0, y, z, g)).toEqual([]);
        expect(hits(0, -6.91, 0.12, g)).toEqual(expect.arrayContaining([-14, 14]));
        expect(hits(1, 0.16, 0.29, g)).toEqual(expect.arrayContaining([0]));
      }
      const glass = m.construction.slots.find((s) => s.part === "station.cross");
      expect(glass?.optical.kind).toEqual("transmissive");
      const blind = await buildStationModule("shaft", lod);
      expect(blind.ports.length).toBe(2);
      for (const g of [blind.contact, blind.complete])
        expect(hits(0, -10, 0.04, g)).toEqual(expect.arrayContaining([-14, 14]));
    }
    expect(() => planStationModule("corridor", { channel: true })).toThrow(/optical/);
    expect(() => planStationModule("shaft", { left: false })).toThrow(/opposing/);
  });
  it("refuses invalid count, non-finite dimension, unknown switch and fractional LOD", () => {
    for (const edits of [
      { width: NaN },
      { cells: 2.4 },
      { depth: Infinity },
      { lod: 0.5 },
      { seed: -1 },
      { width: 7, missing: true },
    ]) {
      expect(() => planStationModule("spine", edits)).toThrow(RangeError);
    }
  });
});
