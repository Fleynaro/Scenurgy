import { legacyCourtFeatures } from "./estate-court-fixture";
import { openVectorGeneration, type Context, type Instance, type Page } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { standAt } from "../../../apps/client/games/city/walk";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { estateAmenity, estateWatchLayout } from "../../../asset-packs/generation/urban/estate-amenities";
import {
  estateGradeFootprint, estateGradeGeometry, estateGradeRole, estateGradeRise, estateGradeToe,
} from "../../../asset-packs/generation/urban/estate-grade";

const context = { era: "modern", region: "russia", density: 0.71, cost: 0.42, urbanDetail: 0.85, warmth: 0.46 } as const;
const role = ":reserved-court:";
function all<T>(plan: Generator<unknown, T>): T {
  for (;;) { const step = plan.next(); if (step.done) return step.value; }
}
const cases: readonly { seed: number; cfg?: Context; owner: Page; next: Page;
  streetParcel: readonly [number, number, string, number]; variant: "family" | "mobility" }[] = [
  { seed: 237, owner: { x: 1, z: -2 }, next: { x: 1, z: -1 }, streetParcel: [1, -2, "n", 0], variant: "family" },
  { seed: 273, owner: { x: 0, z: -2 }, next: { x: 0, z: -1 }, streetParcel: [1, -1, "e", 0],
    cfg: { centrality: 0.33, landUse: "residential" }, variant: "mobility" },
];

// Inspect the mesh actually delivered to the normal resident controller,
// rather than confusing its rectangular ownership envelope with its shape.
function apronArea(instance: Instance, material: string) {
  expect(instance.providerId).toBe("base.public-paving");
  const [mesh] = instance.meshes;
  if (!mesh) throw Error("Missing native estate deck");
  expect(instance.meshes).toHaveLength(1);
  expect(mesh.material).toBe(material);
  const width = Number(instance.params?.width), depth = Number(instance.params?.depth);
  const cutArea = ["sw", "nw", "ne", "se"]
    .reduce((sum, key) => sum + Number(instance.params?.[key]) ** 2 / 2, 0);
  let area = 0;
  const { indices, positions } = mesh;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 3, b = indices[i + 1]! * 3, c = indices[i + 2]! * 3;
    const ux = positions[b]! - positions[a]!, uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!, vz = positions[c + 2]! - positions[a + 2]!;
    const twice = uz * vx - ux * vz;
    if (Math.abs(twice) < 1e-6) continue;
    expect(twice).toBeGreaterThan(0);
    for (const p of [a, b, c]) {
      expect(positions[p + 1]).toBeCloseTo(0.23, 5);
      expect(Math.abs(positions[p]!)).toBeLessThanOrEqual(width / 2 + 1e-5);
      expect(Math.abs(positions[p + 2]!)).toBeLessThanOrEqual(depth / 2 + 1e-5);
    }
    area += twice / 2;
  }
  expect(indices.length / 3).toBeLessThanOrEqual(24);
  expect(area).toBeCloseTo(width * depth - cutArea, 4);
  return cutArea;
}

it("reserves two genuinely different complete shared courts before the paired homes occupy each block", async () => {
  for (const x of cases) {
    const v = openVectorGeneration({ version: 1, seed: x.seed, mode: "exterior", context: { ...context, ...x.cfg }, features: [] });
    const rows = new Map<string, Instance>();
    for (const page of [x.owner, x.next]) {
      const result = await v.page({ page, lod: 1 });
      expect(result.issues).toEqual([]);
      for (const item of result.instances) rows.set(item.id, item);
    }
    const host = JSON.stringify(["streets", "~auto:0:0:region", "parcel", ...x.streetParcel]);
    const instances = [...rows.values()];
    const from = (key: string) => rows.get(host + key);
    const programme = instances.filter(p => p.id.startsWith(host + role) && !p.id.startsWith(host + estateAmenity));
    const additions = instances.filter(p => p.id.startsWith(host + estateAmenity));
    expect(additions.map(p => p.id.split(estateAmenity)[1]).sort()).toEqual(x.variant === "family"
      ? ["guardian-basket", "guardian-seat"] : ["chat-basket", "chat-table", "chat-terrace"]);
    expect(additions.map(p => p.classId).sort()).toEqual(x.variant === "family"
      ? ["bench", "litter-bin"] : ["litter-bin", "park-table", "public-paving"]);
    expect(programme.map(p => p.id.split(role)[1]).sort()).toEqual(x.variant === "family"
      ? ["play-course", "quiet-course", "seat", "shrub-1", "shrub1", "swing"]
      : ["bike-course", "cycle-rack", "end-seat", "green-edge", "quiet-end"]);
    expect(programme.some(p => p.classId === "car" || p.classId === "vehicle" || p.classId === "animal")).toBe(false);
    const spine = from(":panel-court:walk"), street = from(":panel-court:street");
    const activity = from(role + (x.variant === "family" ? "play-course" : "bike-course"));
    const quiet = from(role + (x.variant === "family" ? "quiet-course" : "quiet-end"));
    if (!spine || !street || !activity || !quiet) throw Error("Incomplete native programme");
    const played = apronArea(activity, x.variant === "family" ? "estate-play-aggregate" : "estate-cycle-aggregate");
    const rested = apronArea(quiet, "estate-rest-pavers");
    if (x.variant === "family") {
      expect(played).toBeGreaterThan(2);
      expect(rested).toBe(0); // Retain the small bench landing at full size.
    } else {
      expect(played).toBe(0); // Give the tight rack all of its handling area.
      expect(rested).toBeGreaterThan(2);
    }
    expect(spine.params?.width).toBe(2.75);
    expect(Number(quiet.params?.width)).toBeGreaterThan(2.7);
    expect(instances.filter(p => p.id.startsWith(host + ":panel-court:spur"))).toHaveLength(4);
    const homes = instances.filter(p => p.id.startsWith(host + ":panel-court:block") && p.classId === "apartment");
    expect(homes).toHaveLength(2);
    for (const home of homes) {
      const stock = all(walkUpContact(home));
      expect(home.providerId).toBe("russia.khrushchyovka");
      expect([...stock?.byMesh.values() ?? []].flat().filter(p => p.id.endsWith(".landing"))).toHaveLength(2);
    }
    const ground = new ResidentGround({ center: x.owner, radius: 1, instances });
    function walkable(a: number, b: number, standing = true, apron = false) {
      const p = offset(spine!.at, spine!.yaw, a, b);
      const floor = ground.sample(p.x, p.z, spine!.at.y + 0.26);
      expect(floor?.kind).toBe("walk");
      if (apron) expect(floor?.y).toBeCloseTo(spine!.at.y + 0.23, 1);
      if (standing) expect(standAt(ground, { ...p, yaw: spine!.yaw, y: floor!.y })).toBeDefined();
    }
    const grade = from(estateGradeRole + (x.variant === "family" ? "play" : "rest"));
    const apron = x.variant === "family" ? activity : from(estateAmenity + "chat-terrace");
    if (!grade || !apron) throw Error("Missing admitted outboard ground connection");
    expect(grade.providerId).toBe("base.public-paving");
    expect(grade.meshes).toHaveLength(1);
    expect(grade.meshes[0]?.material).toBe("estate-compacted-gravel");
    expect(grade.meshes[0]?.indices.length).toBe(24);
    const width = Number(grade.params?.width), run = Number(grade.params?.depth), out = Number(grade.params?.side);
    expect([.95, .83]).toContain(width);
    const projectedApron = relative(spine.at, spine.yaw, apron.at);
    const projectedGrade = relative(spine.at, spine.yaw, grade.at);
    expect(Math.sign(projectedGrade.x - projectedApron.x)).toBe(Math.sign(projectedApron.x));
    // Sample the real contact plane, not its render normal or its class.
    // Don't count these slopes toward any of the independent walking bands.
    for (const z of [-run / 2 + .36, 0, run / 2 - .36]) {
      for (const t of [.05, .20, .50, .80, .95]) {
        const p = offset(grade.at, grade.yaw, out * (t - .5) * width, z);
        const floor = ground.sample(p.x, p.z, grade.at.y + .29);
        expect(floor?.kind).toBe("walk");
        expect(floor?.y).toBeCloseTo(grade.at.y + estateGradeRise * (1 - t) + estateGradeToe * t, 3);
      }
    }
    const high = offset(grade.at, grade.yaw, -out * (width / 2 + .04), 0);
    const soil = offset(grade.at, grade.yaw, out * (width / 2 + .07), 0);
    expect(ground.sample(high.x, high.z, grade.at.y + .29)?.y).toBeCloseTo(grade.at.y + estateGradeRise, 2);
    expect(ground.sample(soil.x, soil.z, grade.at.y + .29)?.y).toBeCloseTo(grade.at.y, 2);
    const half = Number(spine.params?.depth) / 2;
    for (const side of [-0.81, 0, 0.81]) {
      for (let z = -half + 0.18; z <= half + 0.46; z += 0.25) walkable(side, z);
    }
    function sideApproach(at: Instance["at"]) {
      const pad = relative(spine!.at, spine!.yaw, at);
      // Probe a full 2.0 m wide floor from the spine into the useful bay,
      // in addition to physically standing on the route's unobstructed axis.
      for (let m = 1.21; m <= 2.85; m += 0.08) {
        for (const across of [-1, -0.5, 0, 0.5, 1])
          walkable(Math.sign(pad.x) * m, pad.z + across, across === 0 && m <= 2.13, true);
      }
      return pad;
    }
    const side = sideApproach(activity.at);
    if (x.variant === "family") {
      const bench = sideApproach(quiet.at);
      expect(Math.sign(bench.x)).not.toBe(Math.sign(side.x));
      const seat = from(estateAmenity + "guardian-seat");
      if (!seat) throw Error("Missing play-side guardian seat");
      expect(seat.providerId).toBe("streetscape.waiting-seats");
      // Five contact samples each way on the connected 1.50m turning bay,
      // beside the new seat, rather than through its solid legs.
      for (const across of [-.75, -.375, 0, .375, .75]) {
        for (const forward of [-.75, -.375, 0, .375, .75]) {
          const point = offset(seat.at, seat.yaw, across, 1.21 + forward);
          const local = relative(spine.at, spine.yaw, point);
          walkable(local.x, local.z, across === 0 && forward === 0, true);
        }
      }
    } else {
      const terrace = from(estateAmenity + "chat-terrace"), table = from(estateAmenity + "chat-table");
      if (!terrace || !table) throw Error("Incomplete furnished side terrace");
      expect(table.providerId).toBe("streetscape.park-table");
      expect(table.params?.seats).toBeGreaterThanOrEqual(3);
      expect(Math.sign(sideApproach(terrace.at).x)).not.toBe(Math.sign(side.x));
      const envelope = table.meshes.reduce((top, mesh) => {
        for (let i = 1; i < mesh.positions.length; i += 3) top = Math.max(top, mesh.positions[i]!);
        return top;
      }, 0);
      if (table.params?.shade === true) expect(envelope).toBeGreaterThan(2.1);
      else expect(envelope).toBeLessThan(1.1);
      expect(table.at.y).toBeCloseTo(spine.at.y + 0.23, 3);
      const end = relative(spine.at, spine.yaw, quiet.at);
      expect(end.z).toBeLessThan(-half);
      for (let z = -half + 0.16; z >= -half - 0.65; z -= 0.08)
        for (const across of [-1.25, -0.625, 0, 0.625, 1.25]) walkable(across, z, across === 0, true);
      const rack = from(role + "cycle-rack");
      if (!rack) throw Error("Missing reserved cycle handling");
      const wheel = relative(spine.at, spine.yaw, rack.at);
      // 2.50 × 3.20 m signed handling box. The rack is an occupied actor:
      // test bearing under it, not a fictional rider through its steel.
      for (const dx of [-1.25, -0.625, 0, 0.625, 1.25])
        for (const dz of [-1.60, -0.8, 0, 0.8, 1.60]) walkable(wheel.x + dx, wheel.z + dz, false, true);
    }
  }
}, 24_000);

it("keeps both grades mirrored, and refuses a straight edge shortened by occupied corners", () => {
  const pad = { x: 0, z: 0, width: 5.55, depth: 6.45 };
  const left = estateGradeFootprint(pad, [.62, .97, 1.45, 1.27], -1, .95);
  const right = estateGradeFootprint(pad, [1.27, 1.45, .97, .62], 1, .95);
  if (!left || !right) throw Error("Expected two equivalent free straight runs");
  expect(right).toEqual({ ...left, x: -left.x });
  expect(estateGradeFootprint({ ...pad, depth: 2.80 }, [1, 1, 1, 1], 1, .95)).toBeUndefined();
  for (const side of [-1, 1] as const) {
    const mesh = estateGradeGeometry(.95, right.depth, side, estateGradeRise);
    expect(mesh.indices).toHaveLength(24);
    expect(mesh.positions[1]).toBe(estateGradeRise);
    expect(mesh.positions[7]).toBe(estateGradeToe);
    expect(mesh.normals[1]).toBeGreaterThan(.96);
    expect(Math.sign(mesh.normals[0]!)).toBe(side);
  }
});

it("does not fit a guardian perch through a protected sweep, even on a full rectangular deck", () => {
  const pad = { x: 0, z: 0, width: 3.40, depth: 3.30 };
  const sweep = { x: -0.10, z: 0, width: 3.10, depth: 3 };
  for (const hand of [-1, 1] as const)
    expect(estateWatchLayout(pad, [0, 0, 0, 0], hand, -1, [sweep])).toBeUndefined();
});

it("preserves earlier narrow vehicle-access courts, including their existing signed entry and original homes", async () => {
  for (const [seed, owner, index] of [[162, { x: 0, z: -2 }, [1, -1,"s",1]],
    [194, { x: -1, z: -1 }, [-1, -2,"s",1]]] as const) {
    const host = JSON.stringify(["streets","~auto:0:0:region","parcel",...index]);
    const world = openVectorGeneration({ version: 1, seed, mode: "exterior", context, features: legacyCourtFeatures(seed) });
    const result = await world.page({ page: owner, lod: 1 });
    expect(result.issues).toEqual([]);
    const rows = result.instances.filter(i => i.id.startsWith(host + ":"));
    expect(rows.find(i => i.id === host + ":inward-block:drive")?.params?.width).toBe(5.6);
    expect(rows.filter(i => i.id.startsWith(host + ":inward-block:bar") && i.classId === "apartment")).toHaveLength(3);
    expect(rows.filter(i => i.id.startsWith(host + ":inward-block:spur"))).toHaveLength(4);
    expect(rows.some(i => i.id.startsWith(host + role) || i.id.startsWith(host + estateGradeRole))).toBe(false);
  }
}, 24_000);
