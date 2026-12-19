import { expect, it } from "vitest";
import {
  createResolver, openVectorGeneration, pageBounds,
  type Instance, type Resolve, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { readPacket, streetFrontFits } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- Native indexed support checks use the lot's exact frame.
import { address, corners, offset, relative } from "../../../asset-packs/generation/urban/metric";
// eslint-disable-next-line no-restricted-imports -- Fault injection retains the normally prepared city.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const sites = [
  { seed: 162, at: { x: 51.65577796721267, z: -212.54983661495206 },
    yaw: .25921583380322566, page: { x: 0, z: -2 },
    parcel: address("~auto:0:0:region", "parcel", 1, -2, "n", 0),
    crop: { min: { x: 27, z: -237 }, max: { x: 82, z: -185 } },
    purpose: "factory", roof: "monitor", bays: 3, levels: [0, 1, 2] },
  { seed: 194, at: { x: -36.72584459426331, z: -52.51009276065837 },
    yaw: .2463900898400198, page: { x: -1, z: -1 },
    parcel: address("~auto:0:0:region", "parcel", -1, -2, "n", 0),
    crop: { min: { x: -61, z: -77 }, max: { x: -13, z: -28 } },
    purpose: "fabrication", roof: "sawtooth", bays: 5, levels: [1] },
] as const;
type Site = (typeof sites)[number];

/** @param site - One authored test survey. @param industrial - Effective strength.
 * @param zone - Industrial sites may not consume a service, residential or mixed pin.
 * @returns A normal public vector map, without fixture names in the generator. */
function drawing(site: Site, industrial = 1, zone: "industrial" | "service" = "industrial"): VectorMap {
  return {
    version: 1, mode: "exterior", seed: site.seed,
    context: { era: "modern", region: "russia", density: .71, cost: .42, urbanDetail: .85, warmth: .46 },
    features: [{ kind: "area", role: "context", id: "Painted-Workshop-Belt", priority: 9,
      points: corners(site.at, site.yaw, 50, 52),
      context: { landUse: zone, industry: industrial } }],
  };
}

/** @param i - Actual native asset. @param mark - Semantic suffix.
 * @returns All local indexed vertices of the named physical component. */
function vertices(i: Instance, mark: string) {
  const points: [number, number, number][] = [];
  for (const m of i.meshes) for (const range of m.surfaces?.length ? m.surfaces
    : [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }]) {
    if (!range.part.endsWith(mark)) continue;
    for (let n = range.firstIndex; n < range.firstIndex + range.indexCount; ++n) {
      const k = 3 * Number(m.indices[n]);
      points.push([Number(m.positions[k]), Number(m.positions[k + 1]), Number(m.positions[k + 2])]);
    }
  }
  return points;
}

/** @param i - Installed native occurrence. @returns Actual nonempty parts.
 * The SDK legitimately emits certain single-slot draws without ranges. */
const parts = (i: Instance) => i.meshes.flatMap(m => m.surfaces?.length
  ? m.surfaces.filter(r => r.indexCount > 0).map(r => r.part) : m.indices.length ? [m.part] : []);

/** @param p - Original authored map. @param site - Its signed owner and crop.
 * @param lod - Independent geometry tier.
 * @returns An accepted packet through the same surface gate as the client. */
async function frame(p: VectorMap, site: Site, lod: 0 | 1 | 2) {
  const stamp = { page: site.page, lod, epoch: 1, revision: 1 };
  const body = (result: Awaited<ReturnType<ReturnType<typeof openVectorGeneration>["page"]>>) =>
    ({ stamp, result, elapsedMs: 0 });
  const raw = await openVectorGeneration(p).page({
    page: site.page, lod, crop: site.crop,
    admitStreetFront: (prior, next) => streetFrontFits(body(prior), body(next)),
  });
  const packet = readPacket(body(raw), stamp);
  expect(packet.result.issues).toEqual([]);
  return packet.result.instances;
}

/** @param i - Physical geometry, not generator plan labels.
 * @param site - Signed lot chapter. @param lod - Its representation tier.
 * @returns Scope proof for staff, receiving pavement, actual truck opening,
 * equipment support and clear approaches. */
function verify(i: readonly Instance[], site: Site, lod: 0 | 1 | 2) {
  const set = i.filter(p => p.id.startsWith(site.parcel + ":production-works:"));
  const hall = set.find(p => p.classId === "industrial");
  const pad = set.find(p => p.classId === "public-paving");
  if (!hall || !pad) throw Error("No complete works: " + String(site.seed) + "/" + String(lod));
  expect(hall.providerId).toBe("buildings.industrial");
  expect(hall.params?.purpose).toBe(site.purpose);
  expect(hall.params?.roof).toBe(site.roof);
  expect(hall.params?.roofBays).toBe(site.bays);
  expect(hall.at.y).toBeCloseTo(pad.at.y + .23, 5);
  const fence = set.filter(p => p.classId === "fence");
  for (const direction of [":west", ":east", ":back", "-head-"])
    expect(fence.some(p => p.id.includes(direction) && parts(p).some(n => n.startsWith("pier.")))).toBe(true);
  if (site.purpose === "factory") {
    const cast = fence.find(p => p.params?.panelPattern === "precast-rhombus");
    if (!cast) throw Error("No native fenced industrial profile");
    expect(parts(cast).some(p => p.endsWith(".panel.body"))).toBe(true);
    expect(parts(cast).some(p => p.includes(".relief.outside."))).toBe(lod < 2);
  }
  const road = i.filter(p => p.classId === "road" || p.classId === "junction");
  const tablet = new SurfaceGrid(pageBounds(site.page)), nativeStreet = new SurfaceGrid(pageBounds(site.page));
  for (const each of [pad, ...road]) for (const m of each.meshes) {
    for (const _ of tablet.add(each, m)) { /* indexed course */ }
    if (each !== pad) for (const _ of nativeStreet.add(each, m)) { /* constant street evidence */ }
  }
  const staff = Number(pad.params?.staffX), start = Number(pad.params?.staffStart);
  const end = Number(pad.params?.depth) * .5, reach = Number(pad.params?.apron);
  const pathBack = vertices(pad, "staff-walk");
  const staffLeft = vertices(hall, ".staff.entry.jambA"), staffRight = vertices(hall, ".staff.entry.jambB");
  if (!pathBack.length || !staffLeft.length || !staffRight.length) throw Error("Missing staff geometry");
  expect(Math.min(...staffRight.map(p => p[0])) - Math.max(...staffLeft.map(p => p[0]))).toBeCloseTo(1.61, 2);
  expect(Math.max(...pathBack.map(p => p[0])) - Math.min(...pathBack.map(p => p[0]))).toBeCloseTo(1.72, 3);
  for (const dx of [-.69, 0, .69]) for (let n = 1; n <= 48; ++n) {
    const p = offset(pad.at, pad.yaw, staff + dx, start + (end + .12 - start) * n / 48);
    const taken = tablet.sample(p.x, p.z, hall.at.y + .12);
    expect(taken?.kind).toBe("walk");
    expect(taken?.y).toBeCloseTo(hall.at.y, 4);
    if (n === 48) expect(nativeStreet.sample(p.x, p.z, hall.at.y + .12)?.kind).toBe("walk");
  }
  const truck = parts(hall).find(p => p.endsWith(".entry.jambA") && !p.includes(".staff."));
  if (!truck) throw Error("Missing primary freight portal");
  const a = vertices(hall, truck), b = vertices(hall, truck.slice(0, -1) + "B");
  const left = Math.max(...a.map(p => p[0])), right = Math.min(...b.map(p => p[0]));
  expect(right - left).toBeGreaterThan(4.4);
  const gate = relative(pad.at, pad.yaw, offset(hall.at, hall.yaw, (left + right) * .5,
    Math.max(...a.map(p => p[2]), ...b.map(p => p[2]))));
  const turn = Number(pad.params?.bankFront) - reach / 2 - 1.0;
  /** @param from - Segment start (local bottom metres). @param to - End.
   * @param wheel - Off-centre tyre trace in the same frame (m). */
  const drive = (from: XZ, to: XZ, wheel: number) => {
    let last: number | undefined;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .12) || 1;
    for (let n = 0; n <= steps; ++n) {
      const t = n / steps;
      const p = offset(pad.at, pad.yaw, from.x + (to.x - from.x) * t + wheel,
        from.z + (to.z - from.z) * t);
      const support = tablet.sample(p.x, p.z, hall.at.y + .12);
      if (!support || support.y < 5.06 || support.y > 5.25 ||
          (last !== undefined && Math.abs(last - support.y) > .055))
        throw Error("Discontinuous freight trace: " + JSON.stringify({ p, n, lod, support, last }));
      last = support.y;
    }
  };
  for (const x of [-.85, 0, .85]) {
    drive({x: 0, z: end + 2.8}, {x: 0, z: turn}, x);
    drive({x: 0, z: turn}, {x: gate.x, z: turn}, x);
    drive({x: gate.x, z: turn}, {x: gate.x, z: gate.z + .04}, x);
  }
  const fixtures = set.filter(p => p.id.includes(":stock:"));
  expect(fixtures.some(p => p.classId === "service-cabinet")).toBe(true);
  expect(fixtures.some(p => p.classId === "condenser")).toBe(true);
  expect(fixtures.filter(p => p.classId === "pipe-section").length)
    .toBe(site.purpose === "factory" ? 3 : 2);
  for (const one of fixtures) {
    const at = relative(pad.at, pad.yaw, one.at);
    expect(Math.abs(at.x)).toBeGreaterThan(9.25);
    const supported = tablet.sample(one.at.x, one.at.z, one.at.y + .12);
    expect(supported?.y).toBeCloseTo(one.at.y, 4);
    if (one.classId === "pipe-section") {
      expect(vertices(one, "span.duct.tube").length).toBeGreaterThan(40);
      for (const part of ["ahead.foot.block", "behind.foot.block"]) {
        const feet = vertices(one, part);
        expect(feet.length).toBeGreaterThan(0);
        expect(Math.min(...feet.map(p => p[1]))).toBeCloseTo(0, 5);
      }
    }
  }
}

for (const site of sites) it("fits production, loading access and native yard stock at seed " + String(site.seed), async () => {
  for (const lod of site.levels) verify(await frame(drawing(site), site, lod), site, lod);
}, 60_000);

it("preserves authored work, service zones and explicit production intensity zero", async () => {
  const [one, two] = sites;
  const zero = await frame(drawing(one, 0), one, 1);
  expect(zero.some(i => i.id === one.parcel + ":workyard:workshop")).toBe(true);
  const service = await frame(drawing(two, 1, "service"), two, 1);
  expect(service.some(i => i.id === two.parcel + ":fleet-service:maintenance")).toBe(true);
  const prior = drawing(one);
  const protectedMap: VectorMap = { ...prior, features: [...prior.features, {
    id: "Authored-Workshop", kind: "point", role: "object", at: one.at,
    need: { classId: "industrial", providerId: "buildings.industrial",
      params: { purpose: "workshop", width: 16, depth: 18, stacks: 0, pipes: 0 } },
  }] };
  const pinned = await frame(protectedMap, one, 1);
  expect(pinned.some(i => i.source === "Authored-Workshop" && i.providerId === "buildings.industrial")).toBe(true);
  for (const sample of [zero, service, pinned])
    expect(sample.filter(i => i.id.includes(":production-works:"))).toEqual([]);
}, 55_000);

it("restores ordinary fitted stock if the factory receiving set refuses one asset", async () => {
  const [site] = sites;
  const { prepared, issues } = prepareMap(drawing(site));
  if (!prepared || issues.length) throw Error("Invalid signed district");
  const map = prepared.forPage(site.page), surface = surfaceFor(map);
  const actual = createResolver(routeProviders);
  let refused = 0;
  const resolve: Resolve = async request => {
    if (request.id !== site.parcel + ":production-works:stock:distribution") return actual(request);
    ++refused;
    return { issue: { code: "unsupported", source: request.id, message: "Inject one missing fixture." } };
  };
  const result = await buildUrban({
    map, page: site.page, bounds: pageBounds(site.page), lod: 1, crop: site.crop,
    contextAt: prepared.contextAt, resolve, reservations: caveReservations(map, surface),
    ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
    ...(prepared.landUseOverlap && { landUseOverlap: prepared.landUseOverlap }),
  }, surface);
  expect(refused).toBe(1);
  expect(result.issues).toEqual([]);
  expect(result.instances.every(i => !i.id.includes(":production-works:"))).toBe(true);
  expect(result.instances.some(i => i.id === site.parcel + ":workyard:warehouse")).toBe(true);
  expect(result.instances.some(i => i.id === site.parcel + ":workyard:approach")).toBe(true);
}, 45_000);
