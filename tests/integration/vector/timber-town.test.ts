import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  validateMap,
  pageBounds,
  LIMITS,
  owner,
  type Instance,
  type Page,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { relative } from "@scenurgy/generation-pack/urban";
import { timberAccess } from "@scenurgy/generation-pack/providers";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { examples } from "../../../apps/client/generation/examples";
import { frameFor } from "../../../apps/client/generation/vectors";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";

function town(): VectorMap {
  const map = examples.find((e) => e.name === "Timber Merchant Town")?.map;
  if (!map) throw Error("Missing editor preset");
  return map;
}
/** @param items - Owner page including the public approach, eaves and native planting.
 * @returns Complete gardens at this observer. At a seam one component can be
 * supplied by another owner. No address can have both an inn and a second
 * faux yard. Check real mesh bounds, not just nominal trunk coordinates. */
function gardenPassages(items: readonly Instance[]) {
  const measured = new Set<string>();
  for (const plant of items.filter((i) => i.id.includes(":croft:"))) {
    const id = plant.id.slice(0, plant.id.lastIndexOf(":croft:"));
    const home = items.find((i) => i.id === id);
    const flags = items.find((i) => i.id === id + ":flags");
    if (!home || !flags) continue;
    expect(home.classId).toBe("merchant-house");
    expect(["tree", "shrub", "kitchen-garden"]).toContain(plant.classId);
    const house = relative(flags.at, flags.yaw, home.at);
    const half = Number(flags.params?.width) / 2;
    const side = Math.sign(house.x);
    expect(Math.abs(house.x)).toBeCloseTo(0.9, 4);
    const edge = -side * (half - 0.9);
    expect(Number(flags.params?.rise)).toBeCloseTo(0.12, 5);
    expect(Math.abs(edge - house.x) - Number(home.params?.width) * 0.5).toBeCloseTo(0.9, 4);
    const garden = relative(flags.at, flags.yaw, plant.at);
    const isFrame = plant.classId === "kitchen-garden";
    if (isFrame) {
      expect(plant.params?.side).toBe(side);
      expect(plant.meshes.map((m) => m.part)).toEqual(["split-rails", "furrows", "kitchen-herbs"]);
      expect(Number(plant.params?.beds)).toBeGreaterThanOrEqual(2);
    }
    expect(plant.at.y).toBeCloseTo(flags.at.y, 4);
    const c = Math.cos(plant.yaw - flags.yaw),
      s = Math.sin(plant.yaw - flags.yaw);
    for (const m of plant.meshes)
      for (let j = 0; j < m.positions.length; j += 3) {
        const x = Number(m.positions[j]),
          z = Number(m.positions[j + 2]);
        const right = garden.x + x * c + z * s;
        const forward = garden.z - x * s + z * c;
        if (
          Math.abs(right) > half + 0.0001 ||
          Math.abs(right - edge) < 0.89 ||
          forward > -0.5 * Number(flags.params?.depth) + 0.0001 - (isFrame ? 1.12 : 0)
        )
          throw Error("Garden covers entrance or neighbour: " + plant.id);
      }
    if (isFrame) measured.add(id);
  }
  return measured.size;
}

const period = (i: Instance) => i.classId === "merchant-house" || i.classId === "coaching-inn";
const stock = (items: readonly Instance[]) =>
  items.filter((i) => period(i) || i.classId === "market-stall");

/** The signed page owns a lamp through its wall host, not through a
 * second claim at the fixture pivot. Do not admit arbitrary lighting. */
function mountedTimberLight(lamp: Instance, host: Instance | undefined): boolean {
  if (
    !host ||
    host.providerId !== "buildings.merchant" ||
    host.context?.era !== "medieval" ||
    lamp.classId !== "wall-oil-lantern" ||
    lamp.providerId !== "indoor-props.period-light" ||
    lamp.context?.era !== "medieval" ||
    lamp.params?.lightMode !== "auto" ||
    lamp.source !== host.source
  )
    return false;
  const door = timberAccess(host.params ?? {})?.door;
  if (!door) return false;
  const site = relative(host.at, host.yaw, lamp.at);
  return (
    Math.abs(lamp.at.y - host.at.y) < 0.0001 &&
    Math.abs(lamp.yaw - host.yaw) < 0.0001 &&
    Math.abs(site.z - door.z) <= 0.0751 &&
    Math.abs(site.x - door.x) >= 1.1799 &&
    Math.abs(site.x - door.x) <= 2.1801
  );
}

/** @param items - Actual Near page, not a synthetic lot candidate.
 * @returns Count of doors on complete, locally retained stretches.
 * A road within ten metres behind the house must not satisfy this check:
 * the forward (+Z) sweep starts at the maker's threshold, lands on a
 * rendered kerb and is walkable past every booth and counter. */
function checkGuildRoutes(items: readonly Instance[]) {
  const doors = stock(items).map((item) => {
    const access = timberAccess(item.params ?? {});
    if (!access) throw Error(item.id);
    return { item, ...access };
  });
  let checked = 0;
  for (const front of doors) {
    const i = front.item;
    if (!period(i) || !i.id.includes('"guild-row"')) continue;
    const lane = items.find((o) => o.classId === "road" && i.id.includes(JSON.stringify(o.id)));
    const pad = items.find((o) => o.id === i.id + ":flags");
    if (!lane || !pad) continue; // boundary owner can legitimately be the next page
    const c = Math.cos(i.yaw),
      s = Math.sin(i.yaw);
    const door = {
      x: i.at.x + front.door.x * c + front.door.z * s,
      z: i.at.z - front.door.x * s + front.door.z * c,
    };
    const kerb = Number(lane.params?.width) * 0.5;
    const dx = lane.at.x - door.x,
      dz = lane.at.z - door.z;
    const metres = dx * s + dz * c - kerb;
    expect(metres).toBeGreaterThan(1);
    expect(metres).toBeLessThan(9);
    expect(Math.cos(lane.yaw - i.yaw)).toBeCloseTo(0, 6);
    const reach =
      (pad.at.x - door.x) * s + (pad.at.z - door.z) * c + Number(pad.params?.depth) * 0.5;
    expect(reach).toBeCloseTo(metres, 5);
    // Measure the finite mesh span rather than extending a short lane
    // infinitely through a junction or into the neighbouring block.
    const along =
      (door.x - lane.at.x) * Math.sin(lane.yaw) + (door.z - lane.at.z) * Math.cos(lane.yaw);
    let min = Infinity,
      max = -Infinity;
    for (const m of lane.meshes)
      for (let j = 2; j < m.positions.length; j += 3) {
        const z = Number(m.positions[j]);
        min = Math.min(min, z);
        max = Math.max(max, z);
      }
    expect(along).toBeGreaterThan(min + 0.4);
    expect(along).toBeLessThan(max - 0.4);
    for (let k = 0; k < metres; k += 0.24) {
      for (const other of doors) {
        const x = door.x + s * k - other.item.at.x,
          z = door.z + c * k - other.item.at.z;
        const a = Math.cos(other.item.yaw),
          b = Math.sin(other.item.yaw);
        if (
          other.blocks.some(
            (p) =>
              Math.abs(x * a - z * b - p.x) < p.width * 0.5 + 0.4 &&
              Math.abs(x * b + z * a - p.z) < p.depth * 0.5 + 0.02,
          )
        )
          throw Error(i.id + " blocked by " + other.item.id);
      }
    }
    checked++;
  }
  return checked;
}

/** @param items - Both sides of the signed east boundary.
 * The inn is an ordinary editable requirement, not an automatic parcel.
 * Its measured front and side passage must both open onto retained ground.
 * Walk the passage to the turning point, then turn into the actual yard. */
function innApproach(items: readonly Instance[]) {
  const inn = items.find((o) => o.source === "Carters-inn");
  if (!inn) throw Error("missing hostelry");
  const entrances = timberAccess(inn.params ?? {});
  if (!entrances?.lane) throw Error("missing yard lane");
  const lane = entrances.lane,
    court = entrances.court;
  const targets = items.filter((i) => i.classId === "road" && i.source === "Cloth-market");
  const street = targets.sort(
    (a, b) =>
      Math.hypot(a.at.x - inn.at.x, a.at.z - inn.at.z) -
      Math.hypot(b.at.x - inn.at.x, b.at.z - inn.at.z),
  )[0];
  if (!street) throw Error("missing access to market");
  const c = Math.cos(inn.yaw),
    s = Math.sin(inn.yaw);
  expect(Math.cos(inn.yaw - street.yaw)).toBeCloseTo(0, 6);
  const kerb =
    (street.at.x - inn.at.x) * s +
    (street.at.z - inn.at.z) * c -
    Number(street.params?.width) * 0.5;
  expect(kerb).toBeGreaterThan(lane.depth * 0.5);
  expect(kerb).toBeLessThan(lane.depth * 0.5 + 4);
  const solids = stock(items).map((i) => ({
    i,
    blocks: timberAccess(i.params ?? {})?.blocks ?? [],
  }));
  for (const entry of [entrances.door.x, lane.x]) {
    const along =
      (inn.at.x + entry * c - street.at.x) * Math.sin(street.yaw) +
      (inn.at.z - entry * s - street.at.z) * Math.cos(street.yaw);
    let min = Infinity,
      max = -Infinity;
    for (const m of street.meshes)
      for (let j = 2; j < m.positions.length; j += 3) {
        const z = Number(m.positions[j]);
        min = Math.min(min, z);
        max = Math.max(max, z);
      }
    expect(along).toBeGreaterThan(min + 0.45);
    expect(along).toBeLessThan(max - 0.45);
  }
  const walk = (x: number, z: number) => {
    const worldX = inn.at.x + x * c + z * s,
      worldZ = inn.at.z - x * s + z * c;
    for (const { i, blocks } of solids) {
      const a = Math.cos(i.yaw),
        b = Math.sin(i.yaw);
      const dx = worldX - i.at.x,
        dz = worldZ - i.at.z;
      if (
        blocks.some(
          (p) =>
            Math.abs(dx * a - dz * b - p.x) < p.width * 0.5 + 0.35 &&
            Math.abs(dx * b + dz * a - p.z) < p.depth * 0.5 + 0.21,
        )
      )
        throw Error(i.id + " blocks passage to court at " + JSON.stringify({ x, z }));
    }
  };
  for (let z = kerb; z >= entrances.door.z; z -= 0.18) walk(entrances.door.x, z);
  for (let z = kerb; z >= court.z; z -= 0.18) walk(lane.x, z);
  for (let x = lane.x; x >= court.x; x -= 0.18) walk(x, court.z);
  walk(court.x, court.z);
}
it("rejects an incompatible modern override at both representation levels with the real source", async () => {
  const map = town();
  const features = map.features.map((f) =>
    f.kind === "point" && f.id === "Guild-well"
      ? { ...f, need: { classId: "bench", context: { era: "modern" as const } } }
      : f,
  );
  const run = openVectorGeneration({ ...map, features });
  for (const job of [
    { page: { x: 0, z: 0 }, lod: 0 as const },
    { page: { x: 0, z: 0 }, lod: 2 as const, horizon: true as const },
  ]) {
    const bad = await run.page(job);
    expect(bad.instances).toHaveLength(0);
    expect(bad.issues[0]?.source).toBe("Guild-well");
    expect(bad.issues[0]?.message).toContain("medieval");
  }
}, 30000);

it("keeps architecture independently editable and refuses unsupported profiles", () => {
  const map = town();
  expect(owner(frameFor(map.features, map.mode))).toEqual({ x: 0, z: 0 });
  expect(validateMap(JSON.parse(JSON.stringify(map))).map?.context).toEqual(map.context);
  const local = { ...map.features[0], context: { tradition: "timber-merchant", urbanDetail: 0 } };
  expect(validateMap({ ...map, features: [local] }).map?.features[0]?.context).toEqual(
    local.context,
  );
  expect(
    validateMap({ ...map, context: { era: "modern", tradition: "timber-merchant" } }).map?.context
      ?.era,
  ).toBe("modern");
  expect(
    validateMap({ ...map, context: { tradition: "unsupported" } }).issues.length,
  ).toBeGreaterThan(0);
});

for (const seed of [1877, 4247])
  it(
    "checks the signed trade quarter, cropped seam and horizon in both orders, seed " +
      String(seed),
    async () => {
      const map = { ...town(), seed };
      const start = owner(frameFor(map.features, map.mode));
      const west = { x: start.x - 1, z: start.z };
      const direct = [start, west];
      const sky = await skyFor(seed, 15, 0);
      async function sample(order: Page[]) {
        const run = openVectorGeneration(map);
        const claims = new Set<string>();
        const output = [];
        for (const page of order) {
          const result = await run.page({ page, lod: 0 });
          expect(result.issues).toEqual([]);
          const leases = stock(result.instances);
          expect(leases.some((i) => i.classId === "merchant-house")).toBe(true);
          expect(leases.some((i) => i.classId === "coaching-inn")).toBe(true);
          expect(new Set(leases.filter(period).map((i) => i.params?.width)).size).toBeGreaterThan(
            6,
          );
          for (const row of leases) {
            expect(claims.has(row.id)).toBe(false);
            claims.add(row.id);
            expect(owner(row.at)).toEqual(page);
            expect(row.context?.era).toBe("medieval");
            const access = timberAccess(row.params ?? {});
            if (!access) throw Error("Missing native entrance: " + row.id);
            if (row.classId === "coaching-inn")
              expect(access.lane?.width).toBeGreaterThanOrEqual(2.8);
          }
          const legitimate = new Set([
            "terrain",
            "grass",
            "tree",
            "shrub",
            "kitchen-garden",
            "flower",
            "rock",
            "road",
            "junction",
            "bridge",
            "merchant-house",
            "coaching-inn",
            "market-stall",
            "draw-well",
            "stock-trough",
            "public-paving",
          ]);
          const mounts = new Map(
            leases.filter(period).map((host) => [JSON.stringify(["period-light", host.id]), host]),
          );
          const unexpected = [];
          for (const item of result.instances) {
            if (legitimate.has(item.classId)) continue;
            if (mountedTimberLight(item, mounts.get(item.id))) mounts.delete(item.id);
            else unexpected.push([item.classId, item.providerId, item.id]);
          }
          expect(unexpected).toEqual([]);
          if (page === start) {
            expect(gardenPassages(result.instances)).toBeGreaterThan(0);
            expect(checkGuildRoutes(result.instances)).toBeGreaterThanOrEqual(10);
            expect(leases.some((i) => i.classId === "market-stall")).toBe(true);
            expect(result.instances.find((i) => i.source === "Guild-well")?.providerId).toBe(
              "rural-stock.draw-well",
            );
            expect(result.instances.find((i) => i.source === "Carters-inn")?.classId).toBe(
              "coaching-inn",
            );
          }
          // A crop is conservative but must retain every lease whose pivot is
          // visible, with identical stable address, placement and stock.
          const seam = pageBounds(start);
          const crop = {
            min: { x: seam.min.x - 34, z: seam.min.z },
            max: { x: seam.min.x + 34, z: seam.max.z },
          };
          const clipped = await run.page({ page, lod: 0, crop });
          expect(clipped.issues).toEqual([]);
          const cropped = stock(clipped.instances);
          expect(cropped.length).toBeGreaterThan(0);
          for (const i of cropped) {
            const ref = leases.find((j) => j.id === i.id);
            expect(i.at).toEqual(ref?.at);
            expect(i.params).toEqual(ref?.params);
          }
          for (const i of leases)
            if (i.at.x >= crop.min.x && i.at.x < crop.max.x)
              expect(cropped.some((j) => i.id === j.id)).toBe(true);
          const sector = { x: Math.floor(page.x / 2) * 2 || 0, z: Math.floor(page.z / 2) * 2 || 0 };
          const survey = await run.page({ page: sector, lod: 2, horizon: true });
          expect(survey.issues).toEqual([]);
          const tile = survey.instances.find(
            (i) => owner(i.at).x === page.x && owner(i.at).z === page.z,
          );
          const mass = tile?.meshes.find((m) => m.part === "horizon");
          if (!tile || !mass) throw Error("Missing survey owner");
          for (const i of leases.filter(period)) {
            const range = mass.surfaces?.find((r) => r.part === i.id);
            if (!range) throw Error("Missing roof " + i.id);
            let high = -Infinity;
            for (const idx of mass.indices.subarray(
              range.firstIndex,
              range.firstIndex + range.indexCount,
            ))
              high = Math.max(high, Number(mass.positions[idx * 3 + 1]) + tile.at.y);
            const p = i.params ?? {};
            expect(high).toBeCloseTo(
              i.at.y + Number(p.floors) * Number(p.storeyHeight) + Number(p.ridge),
              3,
            );
          }
          const stamp = { page, lod: 0 as const, epoch: 1, revision: 1 };
          const distance = { ...stamp, page: sector, lod: 2 as const, horizon: true as const };
          const packets = [
            readPacket({ stamp, result, sky, elapsedMs: 0 }, stamp),
            readPacket({ stamp: distance, result: survey, elapsedMs: 0 }, distance),
          ];
          const record = packets.map((raw) => {
            const packet = structuredClone(raw);
            prepareChannels(packet);
            const bytes = packetBytes(packet);
            expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
            const hash = createHash("sha256");
            for (const buffer of buffers(packet)) hash.update(new Uint8Array(buffer));
            hash.update(
              JSON.stringify(packet.result.instances.map((i) => [i.id, i.at, i.yaw, i.params])),
            );
            return { bytes, sha256: hash.digest("hex") };
          });
          output.push({
            page,
            homes: leases.filter(period).length,
            gardens: gardenPassages(result.instances),
            fruitTrees: result.instances.filter(
              (i) => i.id.endsWith(":croft:fruit") && i.classId === "tree",
            ).length,
            stalls: leases.filter((i) => i.classId === "market-stall").length,
            record,
          });
        }
        return output;
      }
      const hostelry = openVectorGeneration(map);
      const full = [];
      for (const page of [start, { x: start.x + 1, z: start.z }]) {
        const r = await hostelry.page({ page, lod: 0 });
        expect(r.issues).toEqual([]);
        full.push(...r.instances);
      }
      innApproach(full);
      const first = await sample(direct);
      expect((await sample([...direct].reverse())).reverse()).toEqual(first);
      if (process.env.SCENURGY_URBAN_QA === "1")
        console.log("TRADE_PACKET " + JSON.stringify({ seed, first }));
    },
    90000,
  );

it("keeps access and authored points when dressing or automatic development is disabled", async () => {
  const initial = town();
  const inspect = async (change: { density?: number; urbanDetail?: number }) => {
    const run = openVectorGeneration({ ...initial, context: { ...initial.context, ...change } });
    const page = await run.page({ page: { x: 0, z: 0 }, lod: 0 });
    expect(page.issues).toEqual([]);
    expect(page.instances.some((i) => i.source === "Guild-well")).toBe(true);
    expect(page.instances.some((i) => i.source === "Carters-inn")).toBe(true);
    return page.instances;
  };
  const deeds = (items: readonly Instance[]) =>
    items.filter(period).map((i) => [i.id, i.at, i.yaw, i.params?.width, i.params?.depth]);
  const original = await inspect({});
  const bare = await inspect({ urbanDetail: 0 });
  expect(gardenPassages(original)).toBeGreaterThan(0);
  expect(bare.some((i) => i.id.includes(":croft:"))).toBe(false);
  expect(deeds(bare)).toEqual(deeds(original));
  expect(bare.some((i) => i.classId === "market-stall")).toBe(false);
  expect(checkGuildRoutes(bare)).toBeGreaterThanOrEqual(10);
  const quiet = await inspect({ density: 0 });
  expect(stock(quiet).map((i) => i.source)).toEqual(["Carters-inn"]);
}, 45000);
