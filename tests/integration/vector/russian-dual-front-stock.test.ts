import { expect, it } from "vitest";
import type { Instance, Lod, XYZ } from "../../../asset-packs/generation/contracts";
import { regionalProviders } from "../../../asset-packs/generation/resolver/regional";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { decodeBlock } from "../../../asset-packs/russia/khrushchyovka/parameters";
import { walkUpGrocery } from "../../../asset-packs/russia/khrushchyovka/site";
import { panelEntrances } from "../../../asset-packs/russia/urban/entrances";
import { measureHousing } from "../../../asset-packs/russia/urban/measure";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";

const providerId = "russia.khrushchyovka";
const context = { region: "russia", era: "modern", density: 0.74 } as const;
const fixtures = [
  { seed: 138, yaw: -0.9258159, sections: 1, groundShop: "left", plinth: 0.60, depth: 11.6, canopyDepth: 1.52 },
  { seed: 361, yaw: 2.26, sections: 3, groundShop: "right", plinth: 0.4, depth: 12.8, canopyDepth: 1.70 },
] as const;

/** @param job - Incremental contact survey. @returns The completed proof, not a budget checkpoint. */
function finish<T>(job: Generator<unknown, T>): T {
  for (;;) {
    const row = job.next();
    if (row.done) return row.value;
  }
}

/** @param params - Real leaf parameters. @param seed - Builder variation. @param lod - World geometry tier.
 * @param yaw - Placement yaw. @returns Native installed stock without a site-specific procedural planner. */
async function install(params: Record<string, string | number>, seed: number, lod: Lod, yaw: number) {
  const producer = regionalProviders.find(p => p.id === providerId);
  if (!producer) throw Error("Missing registered walk-up provider");
  const result = await producer.build({
    id: "dual-front-walk-up", classId: "apartment", providerId, seed, lod, params, context,
  });
  if (result.issue) throw Error(result.issue.message);
  return { ...result.asset, id: "dual-front-walk-up", at: { x: 64, y: 5.23, z: 64 }, yaw } satisfies Instance;
}

/** @param box - Actual drive obstacle. @param p - World witness position.
 * @returns Whether the point lies inside the retained rotated proxy. */
function occupies(box: GroundBlock, p: XYZ) {
  const at = relative(box, box.yaw, p);
  return Math.abs(at.x) < box.halfWidth && Math.abs(at.z) < box.halfLength &&
    box.yMin < p.y && p.y < box.yMax;
}

for (const { seed, yaw, ...style } of fixtures) for (const lod of [2, 1, 0] as const) {
  it(`keeps rear domestic and street retail flights distinct on native stock (${seed}, ${lod})`, async () => {
    const params = { ...style, entranceSide: "rear", bays: 2, floors: 5, stairRise: 0.16, startFloor: 2 };
    const plan = decodeBlock(params), recipe = { kind: "khrushchyovka", params: plan } as const;
    const item = await install(params, seed, lod, yaw);
    const cold = panelEntrances(recipe);
    const measured = measureHousing(recipe, seed).entries;
    expect(cold).toHaveLength(style.sections);
    expect(measured).toHaveLength(style.sections);
    const shop = walkUpGrocery(plan);
    if (!shop) throw Error("Missing street shop survey");
    const surfaces = item.meshes.flatMap(m => m.surfaces ?? []);
    const homeDoors = surfaces.filter(m => m.part.endsWith(".core.entrance.door"));
    expect(homeDoors.map(m => m.part).sort()).toEqual(cold.flatMap(d => d.leaves).sort());
    expect(homeDoors.every(m => m.part.startsWith("rear.") && m.indexCount > 0)).toBe(true);
    expect(surfaces.some(s => s.part === `front.s${shop.section}.f1.grocery.door.pane`)).toBe(true);
    expect(surfaces.some(s => s.part.startsWith("rear.") && s.part.includes(".grocery."))).toBe(false);

    for (const d of cold) {
      const actual = measured.find(m => m.id === d.id);
      if (!actual) throw Error("Missing measured rear leaf");
      expect(actual.normal).toEqual([0, -1]);
      expect(actual.threshold[0]).toBeCloseTo(d.threshold[0], 6);
      expect(actual.threshold[2]).toBeCloseTo(d.threshold[2], 6);
      expect(actual.approach[1]).toBeCloseTo(d.approach[1], 6);
      expect(d.clearance.min[1]).toBeLessThan(d.approach[1]);
      expect(d.approach[1]).toBeLessThan(d.clearance.max[1]);
    }
    const proof = finish(walkUpContact(item));
    if (proof?.mode !== "strips") throw Error("Missing complete native front/rear contacts");
    expect(proof.strips).toHaveLength(style.sections + 1);
    expect(proof.strips.filter(s => s.outward === -1)).toHaveLength(style.sections);
    expect(proof.strips.find(s => s.outward === undefined)?.id.includes(".grocery.")).toBe(true);
    const blocks = [...obstacles(item, new WeakMap())].filter((b): b is GroundBlock => !!b);
    const floor = new SurfaceGrid({ min: { x: 0, z: 0 }, max: { x: 128, z: 128 } });
    for (const mesh of item.meshes) for (const _ of floor.add(item, mesh)) { /* Indexed world contacts. */ }
    for (const s of proof.strips) {
      const stairs = [...proof.byMesh.values()].flat().filter(t => t.id.startsWith(s.id + "."));
      expect(stairs).toHaveLength(Math.ceil(style.plinth / params.stairRise));
      const sign = s.outward ?? 1, x = (s.minX + s.maxX) / 2;
      for (const step of stairs) {
        const z = (step.min[2] + step.max[2]) / 2;
        expect(Math.sign(z)).toBe(sign);
        const point = offset(item.at, yaw, x, z), y = item.at.y + step.max[1];
        expect(floor.sample(point.x, point.z, y)).toMatchObject({ kind: "walk" });
        expect(floor.sample(point.x, point.z, y)?.y).toBeCloseTo(y, 4);
        expect(blocks.some(b => b.walkTread && occupies(b, { ...point, y: y - 0.04 }))).toBe(true);
        expect(blocks.some(b => !b.walkTread && occupies(b, { ...point, y: y + 0.18 }))).toBe(false);
      }
      const core = offset(item.at, yaw, x, s.lowFront - sign * 0.20);
      expect(blocks.some(b => !b.walkTread && occupies(b, { ...core, y: item.at.y + s.cut - 0.20 }))).toBe(true);
    }

    // A cloth-painted/incomplete native tread must not carve an access hole.
    const damaged = { ...item, meshes: item.meshes.map(m => ({ ...m,
      surfaces: m.surfaces?.filter(s => !s.part.endsWith(".core.entrance.landing")) ?? [],
    })) };
    expect(finish(walkUpContact(damaged))).toBeUndefined();
    expect([...obstacles(damaged, new WeakMap())].filter(Boolean)).toHaveLength(1);
  });
}

it("keeps the existing street default and a rear-only building certifies just its own flights", async () => {
  const style = { sections: 2, bays: 2, floors: 5, depth: 11.4, plinth: 0.48 };
  const old = decodeBlock(style), explicit = decodeBlock({ ...style, entranceSide: "front", groundShop: "none" });
  expect(JSON.stringify(explicit)).toBe(JSON.stringify(old));
  expect(panelEntrances({ kind: "khrushchyovka", params: old }).map(d => d.normal)).toEqual([[0, 1], [0, 1]]);
  expect(() => decodeBlock({ ...style, entranceSide: "east" })).toThrow();
  const rear = await install({ ...style, entranceSide: "rear" }, 27, 1, Math.PI / 3);
  const proof = finish(walkUpContact(rear));
  if (proof?.mode !== "strips") throw Error("Missing native residential flights");
  expect(proof.strips.map(s => s.outward)).toEqual([-1, -1]);
});
