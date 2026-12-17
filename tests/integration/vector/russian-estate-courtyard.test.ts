import { openVectorGeneration, type Context, type Instance, type Page } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { standAt } from "../../../apps/client/games/city/walk";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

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
    const programme = instances.filter(p => p.id.startsWith(host + role));
    expect(programme.map(p => p.id.split(role)[1]).sort()).toEqual(x.variant === "family"
      ? ["play-course", "quiet-course", "seat", "shrub-1", "shrub1", "swing"]
      : ["bike-course", "cycle-rack", "end-seat", "green-edge", "quiet-end"]);
    expect(programme.some(p => p.classId === "car" || p.classId === "vehicle" || p.classId === "animal")).toBe(false);
    const spine = from(":panel-court:walk"), street = from(":panel-court:street");
    const activity = from(role + (x.variant === "family" ? "play-course" : "bike-course"));
    const quiet = from(role + (x.variant === "family" ? "quiet-course" : "quiet-end"));
    if (!spine || !street || !activity || !quiet) throw Error("Incomplete native programme");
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
    function legal(a: number, b: number) {
      const p = offset(spine!.at, spine!.yaw, a, b);
      const floor = ground.sample(p.x, p.z, spine!.at.y + 0.26);
      expect(floor?.kind).toBe("walk");
      expect(standAt(ground, { ...p, yaw: spine!.yaw, y: floor!.y })).toBeDefined();
    }
    const half = Number(spine.params?.depth) / 2;
    for (const side of [-0.81, 0, 0.81]) {
      for (let z = -half + 0.18; z <= half + 0.46; z += 0.25) legal(side, z);
    }
    const pad = relative(spine.at, spine.yaw, activity.at);
    for (let m = 1.21; m <= 2.13; m += 0.08) legal(Math.sign(pad.x) * m, pad.z);
    if (x.variant === "family") {
      const pad = relative(spine.at, spine.yaw, quiet.at);
      expect(Math.sign(pad.x)).not.toBe(Math.sign(relative(spine.at, spine.yaw, activity.at).x));
      for (let m = 1.21; m <= 2.13; m += 0.08) legal(Math.sign(pad.x) * m, pad.z);
    } else {
      const end = relative(spine.at, spine.yaw, quiet.at);
      expect(end.z).toBeLessThan(-half);
      for (let z = -half + 0.16; z >= -half - 0.65; z -= 0.08) legal(0, z);
    }
  }
}, 24_000);

it("preserves earlier narrow vehicle-access courts, including their existing signed entry and original homes", async () => {
  for (const [seed, owner, index] of [[162, { x: 0, z: -2 }, [1, -1,"s",1]],
    [194, { x: -1, z: -1 }, [-1, -2,"s",1]]] as const) {
    const host = JSON.stringify(["streets","~auto:0:0:region","parcel",...index]);
    const world = openVectorGeneration({ version: 1, seed, mode: "exterior", context, features: [] });
    const result = await world.page({ page: owner, lod: 1 });
    expect(result.issues).toEqual([]);
    const rows = result.instances.filter(i => i.id.startsWith(host + ":"));
    expect(rows.find(i => i.id === host + ":inward-block:drive")?.params?.width).toBe(5.6);
    expect(rows.filter(i => i.id.startsWith(host + ":inward-block:bar") && i.classId === "apartment")).toHaveLength(3);
    expect(rows.filter(i => i.id.startsWith(host + ":inward-block:spur"))).toHaveLength(4);
    expect(rows.some(i => i.id.startsWith(host + role))).toBe(false);
  }
}, 24_000);
