import { strict as check } from "node:assert";
import { it } from "vitest";
import {
  LIMITS, createResolver, openVectorGeneration, owner, pageBounds,
  type Bounds, type Instance, type Resolve, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- use the yard's actual oriented survey frame.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
// eslint-disable-next-line no-restricted-imports -- use the actual owner survey for a single missing batch.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- native survey, including all cave reservations.
import { caveReservations, prepareExcavations, surfaceFor } from "../../../asset-packs/generation/terrain";
// eslint-disable-next-line no-restricted-imports -- exercise real urban placement with one supplier withdrawn.
import { buildUrban, routeProviders } from "../../../asset-packs/generation/urban";
// eslint-disable-next-line no-restricted-imports -- preserve the rest of the real supplier graph.
import { interiorProviders } from "../../../asset-packs/generation/interiors";

function drawing(title: string) {
  const map = russiaWorldExamples.find(e => e.name.endsWith(title))?.map;
  check.ok(map);
  return map;
}
const estate = drawing("Seeded panel estates");
const page = { x: 1, z: -1 };
const lot = address("~auto:0:0:region", "parcel", 1, -2, "n", 0);
const prefix = lot + ":nursery:";
const first = { map: estate, page, prefix, center: { x: 170.485903, z: -73.180379 }, depth: 34 };
const wider = {
  map: { ...estate, seed: 237 }, page: { x: 0, z: -1 }, depth: 32,
  prefix: address("~auto:0:0:region", "parcel", -1, -1, "w", 1) + ":nursery:",
  center: { x: 26.728862, z: -82.304563 },
};

/** @param item - Installed native body. @param wing - Reference frame.
 * @returns Real indexed bounds, not a declared lease or unused vertices
 * retained by a segmented fence mesh. */
function envelope(item: Instance, wing: Instance) {
  let left = Infinity, right = -Infinity, rear = Infinity, front = -Infinity, foot = Infinity;
  for (const mesh of item.meshes) for (const i of mesh.indices) {
    const p = relative(wing.at, wing.yaw, offset(item.at, item.yaw,
      Number(mesh.positions[3 * i]), Number(mesh.positions[3 * i + 2])));
    left = Math.min(left, p.x); right = Math.max(right, p.x);
    rear = Math.min(rear, p.z); front = Math.max(front, p.z);
    foot = Math.min(foot, item.at.y + Number(mesh.positions[3 * i + 1]));
  }
  check.ok(left < right && rear < front, item.id);
  return { left, right, rear, front, foot };
}

async function inspect(lod: 0 | 1 | 2, site = first) {
  const { map, page, prefix, center, depth } = site;
  const result = await openVectorGeneration(map).page({ page, lod });
  check.deepEqual(result.issues, []);
  const stamp = { page, lod, revision: 1, epoch: 1 };
  check.ok(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp)) <= LIMITS.pageBytes);
  const yard = result.instances.filter(i => i.id.startsWith(prefix));
  const get = (name: string) => {
    const installed = yard.find(i => i.id === prefix + name);
    check.ok(installed, "missing native " + name);
    return installed;
  };
  const wing = get("wing");
  check.equal(wing.providerId, "russia.civic-commercial");
  check.equal(wing.params?.floors, 2);
  check.equal(wing.params?.upperUse, "civic");
  check.ok(wing.meshes.some(m => m.surfaces?.some(s => s.part.includes(".portal.stoop"))));
  check.ok(yard.some(i => i.classId === "tree") && yard.some(i => i.classId === "shrub"));
  const relativeToWing = (i: Instance) => relative(wing.at, wing.yaw, i.at);
  const grid = new SurfaceGrid(pageBounds(page));
  for (const i of result.instances) if (["road", "junction", "public-paving"].includes(i.classId))
    for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
  let visits = 0;
  const sample = (x: number, z: number) => {
    const p = offset(wing.at, wing.yaw, x, z);
    const hit = grid.sample(p.x, p.z, 5.23);
    check.ok(hit && hit.kind === "walk" && Math.abs(hit.y - 5.23) < .01, "broken walk " + x + "/" + z);
    visits++;
  };
  const path = get("walk"), top = relativeToWing(path).z + Number(path.params?.depth) / 2;
  // Signed contact lies on the actual 1.4 m sidewalk, not at the lot line.
  const siteAxis = offset(wing.at, wing.yaw, 0, depth / 2 - 8.5);
  check.ok(Math.hypot(siteAxis.x - center.x, siteAxis.z - center.z) < .002);
  if (site === first) {
    const mouth = offset(wing.at, wing.yaw, 0, top);
    check.ok(Math.hypot(mouth.x - 168.089062, mouth.z + 51.814397) < .002);
  }
  for (const x of [-1.16, 0, 1.16]) for (let j = 0; j <= 220; j++)
    sample(x, 5.52 + (top + .45 - 5.52) * j / 220);
  // Check both sides of the former bevel against the existing sidewalk;
  // a 0.1 m stride can miss the entire notch. Probe both turns as closely.
  for (const x of [-1.16, 0, 1.16]) for (const d of [-.011, -.00327, -.001, .001, .00327, .011])
    sample(x, top + d);
  for (const name of ["play-link", "shade-link", "arrival"]) {
    const branch = get(name);
    const { x, z } = relativeToWing(branch);
    for (const dx of [-.00327, .00327]) for (const dz of [-.86, 0, .86]) {
      sample(Math.sign(x) * (1.3 + dx), z + dz);
      if (name !== "arrival") sample(Math.sign(x) * (5 + dx), z + dz);
    }
    for (const dz of [-.86, 0, .86]) for (let j = 0; j <= 48; j++)
      sample((name === "arrival" ? 2.6 : 5.6) * Math.sign(x) * j / 48, z + dz);
  }
  for (const [padName, names] of [
    ["play", ["swing", "dome"]], ["waiting", ["seat", "trellis"]], ["arrival", ["cycles"]],
  ] as const) {
    const pad = envelope(get(padName), wing);
    for (const name of names) {
      const part = envelope(get(name), wing);
      check.ok(Math.abs(part.foot - 5.23) < .006, name + " has no support");
      check.ok(part.left >= pad.left && part.right <= pad.right && part.rear >= pad.rear && part.front <= pad.front, name);
      check.ok(part.right < -1.3 || part.left > 1.3, name + " blocks the main walk");
    }
  }
  const swing = envelope(get("swing"), wing), dome = envelope(get("dome"), wing);
  check.ok(swing.right < dome.left || dome.right < swing.left || swing.front < dome.rear || dome.front < swing.rear);
  const staff = get("staff");
  const service = relativeToWing(staff).x;
  const hand = Math.sign(service);
  check.ok(Math.abs(service) >= 12.99 && service * relativeToWing(get("play")).x < 0);
  check.ok(Math.abs(relativeToWing(staff).z + Number(staff.params?.depth) / 2 - top) < .001);
  for (const x of [service - .9, service, service + .9]) {
    for (let j = 0; j <= 220; j++) sample(x, 5.52 + (top + .45 - 5.52) * j / 220);
    for (const d of [-.011, -.00327, -.001, .001, .00327, .011]) sample(x, top + d);
  }
  const stoops = new Set<number>();
  for (const mesh of wing.meshes) for (const face of mesh.surfaces ?? []) {
    if (!face.part.includes(".portal.stoop")) continue;
    let left = Infinity, right = -Infinity;
    for (let k = face.firstIndex; k < face.firstIndex + face.indexCount; k++) {
      const x = Number(mesh.positions[3 * Number(mesh.indices[k])]);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    if (right - left > 1) {
      const center = (left + right) / 2;
      if (Math.abs(center) < .01) stoops.add(0);
      if (Math.abs(center - service) < .01) stoops.add(service);
    }
  }
  check.equal(stoops.size, 2, "both approaches must meet distinct built stoops");
  const screen = get("screen:0");
  const rail = JSON.parse(String(screen.params?.survey)) as [number, number, number][];
  const xOf = ([x,,z]: [number, number, number]) =>
    relative(wing.at, wing.yaw, offset(screen.at, screen.yaw, x, z)).x;
  check.ok(Math.abs(xOf(rail[0]!) - hand * 1.7) < .001);
  check.ok(Math.abs(xOf(rail.at(-1)!) - service + hand * 1.34) < .001);
  check.ok(Math.abs(envelope(screen, wing).foot - 5) < .005);
  const runs = yard.filter(i => i.id.startsWith(prefix + "fence:")).sort((a, b) =>
    Number(a.id.split(":").at(-1)) - Number(b.id.split(":").at(-1)));
  check.ok(runs.length >= 8);
  let last: { x: number; z: number } | undefined;
  for (const run of runs) {
    const feet = JSON.parse(String(run.params?.survey)) as [number, number, number][];
    const a = feet[0], b = feet.at(-1);
    check.ok(a && b);
    const xz = ([x, , z]: [number, number, number]) =>
      relative(wing.at, wing.yaw, offset(run.at, run.yaw, x, z));
    const start = xz(a);
    if (last) {
      check.ok(Math.hypot(start.x - last.x, start.z - last.z) < .001);
      check.ok(run.meshes.every(m => !m.surfaces?.some(s => s.part.startsWith("pier.0."))));
    } else check.ok(Math.abs(start.x - (service < 0 ? service - 1.34 : -1.7)) < .001);
    last = xz(b);
    check.ok(Math.abs(envelope(run, wing).foot - 5) < .005);
    for (const mesh of run.meshes) for (const v of mesh.indices) {
      const p = xz([Number(mesh.positions[3 * v]), 0, Number(mesh.positions[3 * v + 2])]);
      check.ok(p.z < 0 || (Math.abs(p.x) > 1.5 && Math.abs(p.x - service) > 1.05), "fence obstructs a gate");
    }
  }
  check.ok(last && Math.abs(last.x - (service > 0 ? service + 1.34 : 1.7)) < .001);
  check.equal(visits, 1833);
  return { wing: wing.at, path: path.at, runs: runs.length, play: get("play").at, lounge: get("waiting").at,
    staff: staff.at, seats: get("swing").params?.seats, direction: get("swing").yaw - wing.yaw };
}

it("serves the estate nursery through a real open gate with two independent activity bays on all LODs", async () => {
  const expected = await inspect(1);
  check.equal(expected.seats, 1);
  check.deepEqual(await inspect(0), expected);
  check.deepEqual(await inspect(2), expected);
}, 30_000);

it("restores the original civic office when a required native fence batch is unavailable", async () => {
  // The estate is wholly automatic. Setting includeDefaults:false for a
  // replacement catalogue disables automatic streets instead of exercising
  // rollback. Keep the actual exterior resolver and signed owner surveys.
  const { prepared, issues } = prepareMap(estate);
  check.deepEqual(issues, []);
  check.ok(prepared);
  const survey = prepareExcavations(prepared.map, prepared.featuresFor);
  const windowAt = (bounds: Bounds, map = prepared.featuresFor(bounds)) => {
    const surface = surfaceFor(map, survey);
    return {
      map, bounds, surface, reservations: caveReservations(map, surface),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      ...(prepared.landUseOverlap && { landUseOverlap: prepared.landUseOverlap }),
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
    };
  };
  const surveyAt = (point: XZ) => {
    const cell = owner(point);
    return windowAt(pageBounds(cell), prepared.forPage(cell));
  };
  const native = createResolver([...routeProviders, ...interiorProviders], { domain: "exterior" });
  let rejected = 0;
  const resolve: Resolve = async request => {
    const stock = await native(request);
    if (request.id !== prefix + "fence:1") return stock;
    check.equal(stock.asset?.providerId, "streetscape.fence");
    rejected++;
    return { issue: { code: "unsupported", source: request.id, message: "Missing fence batch." } };
  };
  const cell = windowAt(pageBounds(page), prepared.forPage(page));
  const result = await buildUrban({
    ...cell, page, lod: 1, resolve, contextAt: prepared.contextAt,
    surveyAt, transitAt: bounds => windowAt(bounds),
  }, cell.surface);
  check.deepEqual(result.issues, []);
  check.ok(rejected > 0, "required fence never requested");
  check.ok(!result.instances.some(i => i.id.startsWith(prefix)));
  const office = result.instances.find(i => i.id === lot);
  check.equal(office?.providerId, "russia.civic-commercial");
  check.equal(office?.params?.floors, 4);
  check.equal(office?.params?.upperUse, "office");
}, 30_000);

it("respects a narrow editor exclusion running between the site probes", async () => {
  const map: VectorMap = { ...estate, features: [...estate.features, {
    id: "Keep-corner", kind: "area", role: "context", priority: 4, context: { density: 0 },
    points: [{ x: 181, z: -67 }, { x: 181.22, z: -67 }, { x: 181.22, z: -66.7 }, { x: 181, z: -66.7 }],
  }] };
  const r = await openVectorGeneration(map).page({ page, lod: 1 });
  check.deepEqual(r.issues, []);
  check.ok(!r.instances.some(i => i.id.startsWith(prefix)));
}, 30_000);

it("leaves a linked play garden and the two shallow commercial addresses intact", async () => {
  for (const [name, x, z, i, j, side, k, sport] of [
    ["Seeded panel estates", -1, -1, -2, -2, "n", 0, true],
    ["Seeded market town", 0, 1, -2, 1, "e", 0, false],
    ["Seeded long avenue", 0, 0, -1, 0, "n", 1, false],
  ] as const) {
    const id = address("~auto:0:0:region", "parcel", i, j, side, k);
    const r = await openVectorGeneration(drawing(name)).page({ page: { x, z }, lod: 1 });
    check.deepEqual(r.issues, []);
    check.ok(!r.instances.some(item => item.id.startsWith(id + ":nursery:")));
    const original = r.instances.find(item => item.id === id);
    if (sport) check.equal(original?.params?.purpose, "sports");
    else check.equal(original?.providerId, "russia.civic-commercial");
  }
}, 30_000);

it("uses two transverse seats on a busier and wider estate with a stable plan independent of editor order", async () => {
  const expected = await inspect(1, wider);
  check.equal(expected.seats, 2);
  check.ok(Math.abs(Math.cos(expected.direction)) < .0001);
  const overlays: VectorMap["features"] = [
    { kind: "area", role: "context", priority: 2, id: "Planting-request",
      points: [{ x: 0, z: -120 }, { x: 70, z: -120 }, { x: 70, z: -40 }, { x: 0, z: -40 }],
      context: { plantCover: .7 } },
    { kind: "area", role: "context", priority: 3, id: "Neighbourhood-cost",
      points: [{ x: 0, z: -125 }, { x: 90, z: -125 }, { x: 90, z: -21 }, { x: 0, z: -21 }],
      context: { cost: .42 } },
  ];
  for (const features of [overlays, [...overlays].reverse()]) {
    check.deepEqual(await inspect(1, { ...wider, map: { ...wider.map, features } }), expected);
  }
}, 30_000);

it("keeps an equally deep lobby with only one residential flank as an office", async () => {
  const id = address("~auto:0:0:region", "parcel", -1, -1, "w", 1);
  const r = await openVectorGeneration({ ...estate, seed: 132 }).page({ page: { x: -1, z: -2 }, lod: 1 });
  check.deepEqual(r.issues, []);
  check.ok(!r.instances.some(i => i.id.startsWith(id + ":nursery:")));
  const office = r.instances.find(i => i.id === id);
  check.equal(office?.providerId, "russia.civic-commercial");
  check.equal(office?.params?.upperUse, "office");
}, 30_000);
