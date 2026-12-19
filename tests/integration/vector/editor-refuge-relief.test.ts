import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Instance, Lod, VectorMap, XZ } from "../../../asset-packs/generation/contracts";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { streetGrade } from "../../../asset-packs/generation/urban/street-lift";

const point = (x: number, z: number) => ({ x, z });
const ring = (left: number, near: number, right: number, far: number) =>
  [point(left, near), point(right, near), point(right, far), point(left, far)];
const seed110: VectorMap = {
  version: 1, mode: "exterior", seed: 110,
  context: { region: "russia", era: "modern", density: .76, urbanDetail: .86 }, features: [],
};
const separateDistrict: VectorMap = {
  ...seed110,
  features: [{
    id: "separate-editor-district",
    kind: "area",
    role: "district",
    points: ring(-398, -370, -308, -290),
    context: { density: .34, urbanRelief: .83 },
  }],
};
const hubId = '["streets","hub","-68150855:-219923211"]';
const area = (center: XZ, radius: number) => ({
  min: offset(center, 0, -radius, -radius),
  max: offset(center, 0, radius, radius),
});
const node = point(-68.15085529883524, -219.92321088091794);
function refugePage(map: VectorMap, lod: Lod) {
  return openVectorGeneration(map).page({ page: point(-1, -2), lod, crop: area(node, 82) });
}

const digest = (item: Instance) => createHash("sha256").update(JSON.stringify(item, (_, value: unknown) =>
  ArrayBuffer.isView(value) ? [
    value.constructor.name, value.byteLength,
    createHash("sha256").update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)).digest("hex"),
  ] : value,
)).digest("hex");
const indexed = (item: Instance) => item.meshes.flatMap((mesh) =>
  (mesh.surfaces ?? []).filter((surface) => surface.indexCount > 0).map((surface) => surface.part),
);
function zebraArms(item: Instance) {
  return new Set(indexed(item).filter((part) => part.includes(".crossing.") &&
    part.includes(".stripe.")).map((part) => part.split(".crossing.")[0])).size;
}

/** Independent physical contacts on both banks, not only visual surface names. */
function proveRefuge(road: Instance) {
  assert.equal(road.params?.crossingStages, 2);
  const end = road.params.refugeEnd;
  assert(end === "start" || end === "end");
  const areaMesh = road.meshes.find((mesh) => mesh.material === "routes:road");
  assert(areaMesh);
  let begin = Infinity, finish = -Infinity;
  for (let i = 2; i < areaMesh.positions.length; i += 3) {
    const z = areaMesh.positions[i]!;
    begin = Math.min(begin, z);
    finish = Math.max(finish, z);
  }
  const bounds = area(road.at, 64);
  const motor = new SurfaceGrid(bounds), walk = new SurfaceGrid(bounds);
  for (const mesh of road.meshes) {
    for (const _ of walk.add(road, mesh)) void _;
    if (mesh.material === "routes:road")
      for (const _ of motor.add(road, mesh)) void _;
  }
  const at = (x: number, d: number) => offset(road.at, road.yaw, x,
    end === "start" ? begin + d : finish - d);
  for (const [d, rise] of [[3.5, .15], [4.6, .15], [6.1, 0], [8.2, .15], [9.8, .15]] as const) {
    const p = at(0, d), found = walk.sample(p.x, p.z);
    assert.equal(motor.sample(p.x, p.z), undefined);
    assert(found?.kind === "walk" && Math.abs(found.y - road.at.y - rise) < .003);
  }
  for (const side of [-7.01, 7.01]) {
    const p = at(side, 6.1), found = walk.sample(p.x, p.z);
    assert(found?.kind === "walk" && Math.abs(found.y - road.at.y) < .004);
  }
  for (const x of [-5.69, -4.23, -2.92, -1.46, 1.46, 2.92, 4.23, 5.69])
    for (let d = .15; d < 18; d += .075) {
      const p = at(x, d), found = motor.sample(p.x, p.z);
      assert(found?.kind === "road" && Math.abs(found.y - road.at.y) < .003);
    }
  const parts = indexed(road);
  for (const side of [0, 1]) assert(parts.some((part) => part.includes(".refuge.zebra." + side + ".")));
}

it("keeps the original two-stage refuge and its paired hub when another district requests terrain relief", async () => {
  const prepared = prepareMap(separateDistrict).prepared;
  assert(prepared);
  const local = prepared.forPage(point(-1, -2));
  const terrain = surfaceFor(local), grade = streetGrade(local, terrain);
  assert(grade, "the distant editor request must enter grade mode to reproduce the regression");
  for (const lod of [0, 1, 2] as const) {
    const [original, changed] = await Promise.all([refugePage(seed110, lod), refugePage(separateDistrict, lod)]);
    assert.deepEqual(original.issues, []);
    assert.deepEqual(changed.issues, []);
    const avenue = original.instances.find((item) => item.params?.crossingKind === "median-refuge");
    const incoming = changed.instances.find((item) => item.id === avenue?.id);
    const beforeHub = original.instances.find((item) => item.id === hubId);
    const afterHub = changed.instances.find((item) => item.id === hubId);
    assert(avenue && incoming && beforeHub && afterHub);
    assert.equal(grade.at(incoming.at), 0);
    assert.equal(grade.at(afterHub.at), 0);
    assert.equal(zebraArms(beforeHub), 3);
    assert.equal(zebraArms(afterHub), 3, "the replaced zebra may not coexist with its two new halves");
    // No road movement, normal changes, triangle reorder, paint duplication, or lane loss.
    assert.equal(digest(incoming), digest(avenue));
    assert.equal(digest(afterHub), digest(beforeHub));
    proveRefuge(incoming);
  }
}, 90_000);

it("checks interior lattice knots of both original actors even when both pivot heights are zero", async () => {
  const original = await refugePage(seed110, 2);
  const road = original.instances.find((item) => item.params?.crossingKind === "median-refuge");
  const hub = original.instances.find((item) => item.id === hubId);
  assert(road && hub);
  const members = [{ piece: road, meshes: road.meshes }, { piece: hub, meshes: hub.meshes }];
  const field = (knot?: XZ) => {
    const grade = streetGrade(separateDistrict, {
      wetDistance: () => Infinity, groundAt: () => 5, waterAt: () => undefined,
      urbanLiftAt: (p) => p.x === knot?.x && p.z === knot.z ? .04 : 0,
    });
    assert(grade);
    assert.equal(grade.at(road.at), 0);
    assert.equal(grade.at(hub.at), 0);
    return grade;
  };
  // Interior road/hub locations, at least one whole cell away from either pivot.
  // A grade check limited to pivot/end probes would silently accept these cases.
  const roadKnot = point(-40, -172), hubKnot = point(-74, -218);
  const surface = new SurfaceGrid(area(node, 80));
  for (const item of [road, hub]) for (const mesh of item.meshes)
    if (mesh.material === "routes:road") for (const _ of surface.add(item, mesh)) void _;
  for (const knot of [roadKnot, hubKnot]) assert.equal(surface.sample(knot.x, knot.z)?.kind, "road");
  assert(field().unchangedLevel(members));
  assert(field(point(-354, -330)).unchangedLevel(members));
  assert(!field(roadKnot).unchangedLevel([{ piece: road, meshes: road.meshes }]));
  assert(!field(hubKnot).unchangedLevel([{ piece: hub, meshes: hub.meshes }]));
}, 30_000);

function hillyTown(urbanRelief: number): VectorMap {
  return {
    version: 1, mode: "exterior", seed: 465,
    context: { region: "russia", era: "modern", density: .32, urbanSpread: 0, walkRightDemand: 1, walkLeftDemand: 1 },
    features: [
      { id: "Town", kind: "area", role: "settlement", points: ring(-171, -148, 214, 169),
        context: { density: .32, urbanRelief } },
      { id: "West-homes", kind: "line", role: "road", width: 9, points: [point(-108, -118), point(-100, 151)] },
      { id: "West-intersect", kind: "line", role: "road", width: 9, points: [point(-158, 72), point(-43, 79)] },
    ],
  };
}

it("does not add island hardware or flatten an actual editor slope and preserves its signed road geometry", async () => {
  const uphill = hillyTown(1), flat = hillyTown(0), page = point(-1, 0), crop = area(point(-104, 73), 48);
  const prepared = prepareMap(uphill).prepared;
  assert(prepared);
  const map = prepared.forPage(page), grade = streetGrade(map, surfaceFor(map));
  assert(grade);
  const [normal, raised] = await Promise.all([flat, uphill].map((map) =>
    openVectorGeneration(map).page({ page, lod: 2, crop }),
  ));
  assert.deepEqual(normal!.issues, []);
  assert.deepEqual(raised!.issues, []);
  const signed = (i: Instance) => (i.classId === "road" || i.classId === "junction") &&
    (i.source === "West-homes" || i.source === "West-intersect");
  const first = normal!.instances.filter(signed), second = raised!.instances.filter(signed);
  assert(first.length >= 4);
  assert.deepEqual(first.map((item) => item.id), second.map((item) => item.id));
  assert(second.some((item) => item.classId === "junction" && item.at.y > 6.75));
  for (const [i, item] of second.entries()) {
    const previous = first[i]!;
    assert.equal(previous.at.x, item.at.x);
    assert.equal(previous.at.z, item.at.z);
    assert.equal(previous.yaw, item.yaw);
    assert(Math.abs(item.at.y - previous.at.y - grade.at(item.at)) < 1e-6);
  }
  assert(!raised!.instances.some((item) => item.params?.crossingKind === "median-refuge" ||
    indexed(item).some((part) => part.includes(".refuge."))));
  const pavement = new SurfaceGrid(crop);
  for (const item of second) for (const mesh of item.meshes)
    if (mesh.material === "routes:road") for (const _ of pavement.add(item, mesh)) void _;
  const stations = [55, 75, 88, 105].map((z) => point(-108 + 8 * (z + 118) / 269, z));
  const contact = stations.map((p) => {
    const hit = pavement.sample(p.x, p.z);
    assert(hit?.kind === "road", "the signed climbing road must remain continuously drivable");
    assert(Math.abs(hit.y - 5.08 - grade.at(p)) < .009);
    return hit.y;
  });
  assert(contact[0]! - contact[3]! > .24, "this must measure a real road gradient, not only an editor flag");
}, 60_000);

