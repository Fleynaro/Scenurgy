import { describe, expect, it } from "vitest";
import { createResolver } from "@scenurgy/generation-pack";
import { regionalSkyline } from "@scenurgy/generation-pack/providers";
import { garageYard, sideGarage, relative } from "@scenurgy/generation-pack/urban";
import { decodeGarage, garagePlan } from "@scenurgy/russia-pack/urban/parameters";

const parcel: Parameters<typeof garageYard>[0] = {
  id: "yard", source: "town", corridor: "side", block: 5, station: 0, count: 1,
  at: { x: -514, z: -12 }, yaw: 0.942, width: 31, depth: 27, verge: 4.1,
  bounds: {min: { x: -540, z: -37 },max:{ x: -488,z:13 }},
  context: {region:"russia", era:"modern", cost:0.21}, roadWidth: 8.8,
  centerScore:0.23, urbanity:1, density:0.83, village:false, court:false,
  kerbReach: 0.4, pavingWidth:32, exposed: false, returns: [],
};
const seeds = Array.from({ length: 64 }, (_, n) => n);

describe("Russian service-plot leases", () => {
  it("reserves the full shared approach and never borrows a crossing, mews or civic edge", async () => {
    const count = (lot: typeof parcel) => seeds.flatMap((seed) => garageYard(lot, seed, 0.23) ?? []);
    for(const veto of [
      { exposed:true }, { court:true }, { kerbReach:0 }, { centerScore:1 },
      { ribbon:true } as const, { roadWidth:11 }, {depth:17}, {density:0.25},
      {context:{ region:"american" as const }}, {context:{region:"russia" as const, era:"medieval"}},
    ]) expect(count({...parcel,...veto})).toHaveLength(0);
    const slots = count(parcel);
    const choice = slots[0]?.options[0];
    if (!choice?.params) throw Error("No row admitted");
    const native = decodeGarage(choice.params), plan = garagePlan(native);
    expect(plan.entries.length).toBeGreaterThan(1);
    for (const e of plan.entries) {
      expect(e.z + e.pullout).toBeLessThan(parcel.depth / 2);
      expect(Math.abs(e.x) + e.width / 2).toBeLessThan(parcel.width / 2);
    }
    expect(slots.every((slot) => ["public-paving","garage-row"].includes(slot.options[0]?.classId ?? ""))).toBe(true);
    const req = { ...choice, seed:1883, id: "row", lod: 2 as const,
      maxWidth: parcel.width, maxDepth:parcel.depth, context:parcel.context };
    const resolve = createResolver([], {domain:"exterior"});
    const actual = await resolve(req);
    expect(actual.issue).toBeUndefined();
    expect(actual.asset?.params).toEqual(native);
    expect(regionalSkyline(req)).toMatchObject({garageBays:native.bays,width:plan.span});
    expect((await resolve({...req,maxWidth:plan.width - 0.2})).issue?.code).toBe("conflict");
  });

  it("reserves a detached outbuilding on either handed lot without clipping the home", () => {
    const home = {...parcel, density:0.45};
    for (const hand of [-1,1]) {
      const offer = seeds.map(seed => sideGarage(home,seed,hand,13,11,0.23)).find(Boolean);
      if(!offer) throw Error("Missing detached option");
      const p = relative(home.at,home.yaw,offer.slot.at);
      const gate = garagePlan(decodeGarage(offer.slot.options[0]?.params)).entries[0];
      if (!gate) throw Error("No native gate");
      expect(p.x).toBeCloseTo(offer.drive);
      expect(Math.sign(p.x)).toBe(hand);
      expect(Math.abs(p.x)-offer.slot.width/2).toBeGreaterThan(offer.room/2);
      expect(Math.abs(p.x)+offer.slot.width/2).toBeLessThan(home.width/2);
      expect(p.z+gate.z).toBeCloseTo(5);
      expect(p.z+gate.z+gate.pullout).toBeLessThan(home.depth/2);
      expect(gate.width).toBeLessThan(3.26);
    }
  });
});
