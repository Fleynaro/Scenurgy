import { describe, expect, it } from "vitest";
import type { GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import {
  MerchantStock,
  timberAccess,
  tradeProfile,
  TradeFault,
  type Trade,
  type TradeProfile,
} from "@scenurgy/buildings-pack/merchant";

const make = (kind: Trade, params: GalleryValues = {}, detail = 1) =>
  tradeProfile({
    kind,
    params,
    sample: () => 0.49,
    detail,
    warmth: 0.55,
    snow: 0.2,
    cost: 0.66,
  });
const tiers = [0, 1, 2] as const;

/** Per-owner extents measured from indexed triangles, never copied from
 * the declared lease. Catch a shed or a wall accidentally sealing an inn. */
function survey(meshes: readonly GalleryMesh[]) {
  const map = new Map<
    string,
    { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
  >();
  let triangles = 0,
    bytes = 0;
  for (const m of meshes) {
    let cursor = 0;
    if (
      (m.emission ?? 0) > 0 ||
      !m.normals?.every(Number.isFinite) ||
      !m.positions.every(Number.isFinite)
    )
      throw Error("Invalid physical mesh");
    for (const range of m.surfaces ?? []) {
      if (range.firstIndex !== cursor || range.indexCount % 3 !== 0 || !range.part)
        throw Error("Missing semantic range");
      const a = map.get(range.part) ?? {
        x0: Infinity,
        y0: Infinity,
        z0: Infinity,
        x1: -Infinity,
        y1: -Infinity,
        z1: -Infinity,
      };
      for (let i = 0; i < range.indexCount; i++) {
        const k = 3 * Number(m.indices[cursor++]);
        const x = Number(m.positions[k]),
          y = Number(m.positions[k + 1]),
          z = Number(m.positions[k + 2]);
        if (!Number.isFinite(x + y + z)) throw Error("Invalid index");
        a.x0 = Math.min(a.x0, x);
        a.x1 = Math.max(a.x1, x);
        a.y0 = Math.min(a.y0, y);
        a.y1 = Math.max(a.y1, y);
        a.z0 = Math.min(a.z0, z);
        a.z1 = Math.max(a.z1, z);
      }
      map.set(range.part, a);
    }
    expect(cursor).toBe(m.indices.length);
    triangles += cursor / 3;
    bytes += m.indices.byteLength + m.positions.byteLength + m.normals.byteLength;
  }
  return { map, triangles, bytes };
}

function all(p: TradeProfile) {
  const stock = new MerchantStock(p);
  const stats = tiers.map((lod) => survey(stock.build(lod).meshes));
  let prev = Infinity;
  for (const { map, triangles, bytes } of stats) {
    expect(triangles).toBeLessThan(prev);
    prev = triangles;
    expect(bytes).toBeLessThan(750000);
    for (const [name, b] of map) {
      if (
        Math.max(b.x1, -b.x0) > p.width / 2 + 0.0001 ||
        Math.max(b.z1, -b.z0) > p.depth / 2 + 0.0001 ||
        b.y0 < -0.0001
      )
        throw Error(name + " escaped its reserved site");
    }
  }
  return stats;
}

/** Independent street-to-wall ray. Project the indexed surfaces into XY,
 * interpolate z and pick the closest triangle, including occluding trim. */
function fromStreet(meshes: readonly GalleryMesh[], x: number, y: number) {
  let hit: string | undefined,
    best = -Infinity;
  for (const m of meshes) {
    const read = (i: number, k: number) => Number(m.positions[3 * Number(m.indices[i]) + k]);
    for (const r of m.surfaces ?? [])
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const ax = read(i, 0),
          ay = read(i, 1),
          dx = x - ax,
          dy = y - ay;
        const bx = read(i + 1, 0) - ax,
          by = read(i + 1, 1) - ay,
          cx = read(i + 2, 0) - ax,
          cy = read(i + 2, 1) - ay;
        const area = bx * cy - cx * by;
        if (Math.abs(area) < 1e-8) continue;
        const b = (dx * cy - dy * cx) / area,
          c = (dy * bx - dx * by) / area;
        if (b < 0 || c < 0 || b + c > 1) continue;
        const z = read(i, 2) * (1 - b - c) + read(i + 1, 2) * b + read(i + 2, 2) * c;
        if (z > best) {
          best = z;
          hit = r.part;
        }
      }
  }
  return hit;
}

describe("Period timber street stock", () => {
  it("keeps an unobstructed turn behind the inn in triangles and pedestrian proxies at every LOD", () => {
    for (const params of [
      {
        width: 10.4,
        depth: 13,
        laneWidth: 3.7,
        yardDepth: 4.2,
        doorRight: true,
        ridgeAlongZ: false,
      },
      { width: 17, depth: 22, laneWidth: 2.8, yardDepth: 10, doorRight: false, ridgeAlongZ: true },
    ]) {
      const p = make("coaching-inn", {
        ...params,
        jetty: 0.26,
        pitch: 1.45,
        floors: 3,
        display: true,
        awning: true,
        sign: true,
        lucarne: true,
      });
      const access = timberAccess(p);
      if (!access?.lane) throw Error("Lost inn lane");
      const { lane, court, door, blocks } = access;
      // Sweep a 0.74 m-wide pedestrian along both legs of the approach.
      const clear = (x0: number, z0: number, x1: number, z1: number) =>
        (x1 < lane.x - 0.37 || x0 > lane.x + 0.37 || z1 < court.z - 0.37) &&
        (x1 < court.x - 0.37 || x0 > lane.x + 0.37 || z1 < court.z - 0.37 || z0 > court.z + 0.37);
      for (const b of blocks)
        expect(
          clear(b.x - b.width / 2, b.z - b.depth / 2, b.x + b.width / 2, b.z + b.depth / 2),
        ).toBe(true);
      for (const { map } of all(p)) {
        for (const [part, b] of map) {
          if (b.y0 < 1.95 && !clear(b.x0, b.z0, b.x1, b.z1))
            throw Error(part + " blocks the access lane");
        }
        const leaf = map.get("entry.leaf"),
          sill = map.get("entry.sill");
        if (!leaf || !sill) throw Error("Lost doorway");
        expect((sill.x0 + sill.x1) / 2).toBeCloseTo(door.x, 5);
        expect(sill.z1 - door.z).toBeCloseTo(0.23, 5);
        expect(sill.y1).toBeCloseTo(leaf.y0, 5);
        expect(door.z - leaf.z1).toBeCloseTo(0.329, 5);
        const shed = map.get("yard.store"),
          cap = map.get("yard.cap"),
          roof = map.get("yard.roof");
        if (!shed || !cap || !roof) throw Error("Missing yard store courses");
        // Highest underside of the 152 mm thick sloping roof must lap
        // the back of the wall cap. The cap must lap the wall in turn.
        expect(cap.y1).toBeGreaterThan(roof.y1 - 0.152);
        expect(cap.y1 - 0.255).toBeLessThan(shed.y1);
        expect(cap.z0).toBeLessThan(shed.z0);
        expect(map.has("yard.wood.0.0") || map.has("yard.fuel")).toBe(true);
        expect(map.has("frame.side.0.level.1.bay.0.shutter.l")).toBe(p.shutters);
        expect(map.has("roof.lucarne.0.light")).toBe(true);
      }
    }
  });
  it("picks the recessed leaf, threshold, glazing or counter from the same local axes", () => {
    for (const doorRight of [false, true])
      for (const display of [false, true]) {
        const p = make("merchant-house", {
          width: 9,
          doorRight,
          display,
          sign: true,
          awning: true,
        });
        const door = timberAccess(p)?.door;
        if (!door) throw Error("Missing door");
        for (const lod of tiers) {
          const { meshes } = new MerchantStock(p).build(lod);
          expect(fromStreet(meshes, door.x + 0.083, 1.233)).toBe("entry.leaf");
          expect(fromStreet(meshes, door.x + 0.083, 0.031)).toBe("entry.sill");
          const centre = p.houseX + (doorRight ? -1 : 1) * 0.148 * p.houseWidth;
          expect(fromStreet(meshes, centre, 1.571)).toBe("shop.screen");
          expect(fromStreet(meshes, centre, 0.878)).toBe(
            display ? "trade.counter" : "wall." + (doorRight ? "1" : "2"),
          );
        }
      }
  });
  it("uses different storage bays, light proportions and braces, not just palettes", () => {
    const signatures = new Set<string>();
    for (const joinery of ["close", "plain", "saltire"]) {
      const p = make("merchant-house", {
        width: 10.4,
        depth: 10,
        bays: 4,
        joinery,
        display: false,
        awning: false,
        shutters: false,
        sign: false,
      });
      const rows = all(p).map(({ map }) =>
        [...map]
          .filter(([name]) => name.startsWith("frame.side.0.level.1") && name.endsWith(".pane"))
          .map(([, b]) => [b.x0, b.x1, b.y0, b.y1]),
      );
      expect(rows[0]).toEqual(rows[2]);
      signatures.add(JSON.stringify(rows[0]));
    }
    expect(signatures.size).toBe(3);
  });
  it("owns removable cloth, rooted footings, separate glazing and two-sided pictorial marks", () => {
    for (const [emblem, suffix] of Object.entries({
      key: "bow",
      leaf: "stem",
      tankard: "cup",
      loaf: "bun",
    })) {
      const p = make("merchant-house", {
        width: 6.6,
        depth: 8,
        sign: true,
        emblem,
        awning: true,
        display: false,
        storeyHeight: 2.9,
      });
      const stock = new MerchantStock(p);
      expect(stock.build(0).fracture).toBeUndefined();
      const { meshes, fracture } = stock.build(0, true);
      const { map } = survey(meshes);
      expect(map.has("trade.counter")).toBe(false);
      for (const side of ["left", "right"])
        expect(map.has("sign." + side + "." + suffix)).toBe(true);
      const get = (name: string) => fracture?.components.find((c) => c.part === name);
      expect(get("foot.0")).toMatchObject({ coreKind: "masonry", fixed: true });
      expect(get("shop.screen")).toMatchObject({ coreKind: "glass", breakaway: true });
      expect(get("trade.shade.0")).toMatchObject({ coreKind: "bundles", breakaway: true });
      expect(get("entry.leaf")).toMatchObject({ coreKind: "wood" });
    }
  });
  it("does not fill the sales approach with a bounding box when a stall has a canopy", () => {
    for (const wares of ["fruit", "pots", "cloth", "bread"])
      for (const awning of [false, true]) {
        const p = make("market-stall", { width: 2.6, depth: 2.2, awning, wares });
        const access = timberAccess(p);
        expect(access?.blocks).toHaveLength(awning ? 5 : 1);
        for (const { map } of all(p)) {
          expect(map.has("trade.counter")).toBe(true);
          expect(map.has("trade.post.0")).toBe(awning);
          expect(map.has("foot.0")).toBe(false);
          expect(map.has("trade.shade.0")).toBe(awning);
        }
      }
  });
  it("respects zero, rejects modern switches and refuses cramped leases rather than clipping", () => {
    const p = make("merchant-house", { canvasColour: 0, wear: 0 }, 0);
    expect(p).toMatchObject({
      awning: false,
      sign: false,
      display: false,
      canvasColour: 0,
      wear: 0,
    });
    expect(timberAccess({ kind: "coaching-inn" })).toBeUndefined();
    expect(() => make("merchant-house", { neon: true })).toThrow(TradeFault);
    expect(() => make("coaching-inn", { width: 9 })).toThrow(TradeFault);
    expect(() => make("market-stall", { floors: 2 })).toThrow(TradeFault);
    expect(() => make("merchant-house", { bays: 18 })).toThrow(TradeFault);
    expect(() => make("merchant-house", { joinery: "fireglass" })).toThrow(TradeFault);
  });
});

it("fits private stock above the shop or inn while keeping the open counter independent", () => {
  for (const kind of ["merchant-house", "coaching-inn"] as const)
    for (const doorRight of [false, true])
      for (const joinery of ["plain", "close", "saltire"]) {
        const inn = kind === "coaching-inn";
        const p = make(kind, {
          interior: true,
          doorRight,
          joinery,
          width: inn ? 10.4 : 6.6,
          depth: inn ? 13 : 8,
          jetty: doorRight ? 0.26 : 0,
          display: doorRight,
        });
        for (const tier of tiers) {
          const model = new MerchantStock(p).build(tier);
          survey(model.meshes);
          const stock = model.meshes.flatMap((m) => m.surfaces ?? []);
          expect(
            stock.some(
              (r) =>
                r.part === "entry.leaf" || r.part === "frame.infill" || r.part === "yard.store",
            ),
          ).toBe(false);
          expect(
            stock.some(
              (r) => r.partType === "buildings:WindowPane" && r.substance === "buildings:glass",
            ),
          ).toBe(true);
          expect(stock.some((r) => r.part === "yard.base")).toBe(inn);
        }
      }
  expect(() => make("market-stall", { interior: true })).toThrow(TradeFault);
  expect(() => make("coaching-inn", { interior: 0 })).toThrow(TradeFault);
});
