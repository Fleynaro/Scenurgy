import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type Instance,
  type Page,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
// eslint-disable-next-line no-restricted-imports -- read the actual signed mesh and wheel frame.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
import {
  bayLength,
  bayWidth,
  parkingRamp,
  parkingThroat,
  throatBackset,
} from "../../../asset-packs/generation/urban/yard-parking-paving";

const layout = (seed: number): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  features: [],
  context: {
    region: "russia",
    era: "modern",
    density: 0.71,
    cost: 0.42,
    urbanDetail: 0.85,
    warmth: 0.46,
  },
});
const court = (x: number, z: number, bank: string) =>
  address("~auto:0:0:region", "parcel", x, z, bank, 1) + ":inward-block:";
const examples = [
  { seed: 237, page: { x: 0, z: -2 }, id: court(-1, -2, "w"), side: -1, depth: 22.4, fence: true },
  { seed: 237, page: { x: 1, z: -2 }, id: court(1, -2, "n"), side: -1, depth: 24.4, fence: false },
  { seed: 273, page: { x: 0, z: -2 }, id: court(1, -2, "n"), side: 1, depth: 25.4, fence: false },
] as const;
function instance(rows: readonly Instance[], id: string) {
  const found = rows.find((i) => i.id === id);
  if (!found) throw Error("Missing " + id);
  return found;
}
function makeGrid(pages: readonly Page[], rows: readonly Instance[]) {
  const b = pages.map(pageBounds);
  const grid = new SurfaceGrid({
    min: { x: Math.min(...b.map((x) => x.min.x)), z: Math.min(...b.map((x) => x.min.z)) },
    max: { x: Math.max(...b.map((x) => x.max.x)), z: Math.max(...b.map((x) => x.max.z)) },
  });
  for (const i of rows) for (const m of i.meshes) Array.from(grid.add(i, m));
  return grid;
}

it.each(examples)(
  "retains native curb-to-bay support, open resident banks and the assigned fence for $seed $id",
  async (f) => {
    const world = openVectorGeneration(layout(f.seed));
    const { instances: rows, issues } = await world.page({ page: f.page, lod: 1 });
    expect(issues).toEqual([]);
    const name = (key: string) => instance(rows, f.id + key);
    const driveway = name("drive"),
      bay = name("parking"),
      across = name("cross"),
      rear = name("base0");
    const walk = [name("walk-1"), name("walk1")],
      stop = Number(driveway.params?.depth) / 2;
    const pitch = Number(bay.params?.feeder),
      opening = Number(driveway.params?.parkingOpening),
      gate = opening - throatBackset;
    const level = driveway.at.y + 0.23;
    expect(driveway.params?.depth).toBeCloseTo(f.depth);
    expect(driveway.params?.side).toBe(f.side);
    expect(bay.params?.side).toBe(f.side);
    expect(owner(bay.at)).toEqual(f.page);
    expect(Math.sign(relative(driveway.at, driveway.yaw, bay.at).x)).toBe(-f.side);
    const members = rows.filter((i) => i.id.startsWith(f.id));
    expect(members.filter((i) => i.classId === "apartment")).toHaveLength(3);
    expect(members.filter((i) => i.id.startsWith(f.id + "spur"))).toHaveLength(4);
    expect(members.filter((i) => i.id === f.id + "parking")).toHaveLength(1);
    expect(members.some((i) => ["vehicle", "automobile", "animal"].includes(i.classId))).toBe(
      false,
    );
    if (f.fence) expect(name("parking:mesh-edge").params?.layout).toBe("welded-parking-edge");
    else expect(members.some((i) => i.id === f.id + "parking:mesh-edge")).toBe(false);
    // The whole U retains its rear household crossing. The apparent void
    // on a top view does not even have the width of one perpendicular stall.
    const a = relative(driveway.at, driveway.yaw, across.at),
      b = relative(driveway.at, driveway.yaw, rear.at);
    const gap = a.z - Number(across.params?.depth) / 2 - (b.z + Number(rear.params?.depth) / 2);
    expect(gap).toBeGreaterThan(1.7);
    expect(gap).toBeLessThan(bayWidth);

    // The parking stock stays on its signed owner. The already-authored
    // receiving street may be one page over, so include its actual packet
    // rather than extending a synthetic adapter or clipping the approach.
    const mouth = owner(offset(driveway.at, driveway.yaw, 0, stop));
    const pages: Page[] = [f.page];
    const native = [...rows];
    if (mouth.x !== f.page.x || mouth.z !== f.page.z) {
      pages.push(mouth);
      const side = await world.page({ page: mouth, lod: 1 });
      expect(side.issues).toEqual([]);
      native.push(...side.instances);
    }
    const grid = makeGrid(pages, [driveway, bay, across, ...walk]);
    const cache = new WeakMap();
    const block = native
      .flatMap((i) => Array.from(obstacles(i, cache)))
      .filter((i) => i && i.yMax > level - 0.14 && i.yMin < level + 1.85);
    const point = (x: number, z: number) => offset(driveway.at, driveway.yaw, f.side * x, z);
    const clear = (p: { x: number; z: number }) =>
      block.every((i) => {
        if (!i) return true;
        const q = relative(i, i.yaw, p);
        return Math.abs(q.x) >= i.halfWidth + 0.032 || Math.abs(q.z) >= i.halfLength + 0.032;
      });
    const views = [0.64, 0.86]
      .map((xs) => {
        const radius = 4.29,
          turn = gate + radius,
          start = turn + 5.4;
        const final = -4.7 - parkingRamp - pitch - bayLength / 2 + 1.0155;
        let prev: number[] = [];
        let maximum = 0,
          flat = 0,
          turnCount = 0,
          stall = 0;
        const phases: Array<[number, number, number]> = [];
        // Begin on the genuine single mouth, then traverse the pedestrian
        // threshold. The test does not start with the car already in the head.
        for (let i = 0; i < 38; i++)
          phases.push([0, stop - 0.08 + ((start - stop + 0.08) * i) / 38, Math.PI]);
        for (let i = 0; i <= 36; i++) {
          const t = i / 36;
          phases.push([
            xs * t * t * (3 - 2 * t),
            turn + 5.4 * (1 - t),
            Math.atan2((xs * 6 * t * (1 - t)) / 5.4, -1),
          ]);
        }
        for (let i = 1; i <= 54; i++) {
          const t = (Math.PI * i) / 108;
          phases.push([
            xs - radius + radius * Math.cos(t),
            turn - radius * Math.sin(t),
            -Math.PI + t,
          ]);
        }
        const span = Math.ceil(Math.abs(final - xs + radius) / 0.12);
        for (let i = 1; i <= span; i++)
          phases.push([xs - radius + ((final - xs + radius) * i) / span, gate, -Math.PI / 2]);
        const going = [...phases, ...[...phases].reverse().slice(1)];
        for (const [x, z, angle] of going) {
          const heights: number[] = [];
          for (const a of [0, 2.424])
            for (const w of [-0.68742, 0.68742]) {
              const q = offset({ x, z }, angle, w, a),
                p = point(q.x, q.z),
                h = grid.sample(p.x, p.z, level);
              if (!h || (h.kind !== "road" && h.kind !== "walk") || !clear(p)) return undefined;
              if (q.x >= -2.8) flat++;
              else if (q.x >= -4.7) {
                turnCount++;
                if (Math.abs(h.y - level) > 0.016) return undefined;
              } else stall++;
              const prior = prev[heights.length];
              if (prior !== undefined) maximum = Math.max(maximum, Math.abs(h.y - prior));
              heights.push(h.y);
            }
          prev = heights;
        }
        return { flat, turnCount, stall, maximum };
      })
      .filter((x) => x !== undefined);
    expect(
      views.some((x) => x.flat > 460 && x.turnCount > 92 && x.stall > 400 && x.maximum < 0.035),
    ).toBe(true);
    for (const side of [-1, 1]) {
      const bank = walk[side < 0 ? 0 : 1]!,
        bo = relative(driveway.at, driveway.yaw, bank.at);
      const half = Number(bank.params?.depth) / 2;
      for (let z = bo.z - half + 0.08; z < bo.z + half - 0.08; z += 0.18) {
        const p = offset(driveway.at, driveway.yaw, bo.x, z),
          h = grid.sample(p.x, p.z, level);
        expect(h?.kind).toBe("walk");
        expect(h?.y).toBeCloseTo(level, 3);
      }
    }
    for (const s of [0.18, 0.5, 0.82])
      for (
        let q = opening - parkingThroat / 2 + 0.11;
        q < opening + parkingThroat / 2 - 0.11;
        q += 0.12
      ) {
        const p = point(-2.8 - 1.9 * s, q);
        expect(grid.sample(p.x, p.z, level)?.kind).toBe("walk");
      }
    console.log(
      "PARKING_NATIVE_BANK",
      JSON.stringify({
        seed: f.seed,
        page: f.page,
        side: f.side,
        fence: f.fence,
        rearGap: gap,
        bay: bay.at,
        views,
      }),
    );
  },
  25000,
);

it("does not use the reversing head or rear door gap when the compact court refuses parking", async () => {
  const id = court(-1, -2, "s"),
    page = { x: -1, z: -1 };
  const r = await openVectorGeneration(layout(194)).page({ page, lod: 1 });
  expect(r.issues).toEqual([]);
  const drive = instance(r.instances, id + "drive");
  const walk = instance(r.instances, id + "walk1");
  expect(drive.params?.depth).toBeCloseTo(25.4);
  expect(walk.params?.width).toBeLessThan(1.89);
  expect(drive.params?.parkingOpening).toBeUndefined();
  expect(r.instances.filter((i) => i.id.startsWith(id + "parking"))).toEqual([]);
  expect(r.instances.filter((i) => i.id.startsWith(id + "spur"))).toHaveLength(4);
}, 20000);
