import { compileRigidStroke } from "@scenurgy/asset-sdk/mechanisms";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  type PreparedAsset,
  type ProviderData,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsSetting } from "@scenurgy/star-wars-pack";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet } from "../../../apps/client/games/space/fleet";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeNimbusParameters,
  linkNimbus,
  nimbusProvider,
  nimbusGallery,
  nimbusInspectionManifest,
} from "@scenurgy/star-wars-pack/spacecraft/alpha3-vwing";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** Isolated real provider registry: no registration against the historical World lock. */
async function rig() {
  const manifest = await nimbusInspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkNimbus(pin)]).open(
    "star-wars:Starfighter",
    nimbusProvider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:nimbus", ""),
    token = {
      world: frame,
      timeline: frame,
      session: frame,
      writerEpoch: 1,
      revision: 0,
      branch: parseLocalId("root", ""),
      job: parseLocalId("review", ""),
    };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "gallery/nimbus",
    seed: parseWorldSeed(416),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, -16, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await op.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await op.build({ prepared, level, token, budget }, control));
  return { prepare, build, token, control, op };
}
it("keeps a 7.9 m wedge, four radiators and two stacked, unobstructed outlets",async()=>{
  const {prepare,build}=await rig(),p=await prepare(),counts:number[]=[];
  expect(p.construction.attachments.map(port=>port.id)).toEqual(["seat","eye"]);
  for(const level of [0,1,2]){
    const result=await build(structuredClone(p),level),parts=draws(p,result);
    expect(validateBuiltAsset(p,result).bytes).toBeLessThan(3600000);
    expect(new Set(parts.map(x=>x.part))).toEqual(new Set(p.construction.lods[level]?.exactParts));
    expect(geometryDigest(await build(p,level))).toEqual(geometryDigest(result));
    expect(result.geometry.length).toBeLessThanOrEqual(13);
    const [back,tip]=extents(parts,2);
    expect(tip-back).toBeCloseTo(7.90,4);
    for(const side of ["port","starboard"]){
      expect(extents(parts.filter(x=>x.part===side+".upper"),1)[1]).toBeGreaterThan(7);
      expect(extents(parts.filter(x=>x.part===side+".lower"),1)[0]).toBeLessThan(.8);
    }
    expect(axisHit(parts,.012,3.915,2,-1)?.part).toBe("bottom.light");
    expect(axisHit(parts,.012,4.865,2,-1)?.part).toBe("top.light");
    expect(axisHit(parts,.021,-1.23,1,1)?.part).toBe("canopy");
    expect(axisHit(parts,.021,-1.23,1,1,4.49)?.part).toBe("pilot.pad");
    counts.push(triangleCount(result));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]??0);
  expect(counts[1]).toBeGreaterThan(counts[2]??0);
});
it("reveals the pilot pad and rests on three pads, never the folded blades",async()=>{
  const {prepare,build}=await rig();
  for(const q of [{},{stance:1.48,span:108,chord:104,cant:8,foot:.36,slide:-55}]){
    const p=await prepare({...q,park:100,canopy:80});
    expect(p.construction.attachments.map(a=>a.id)).toContain("deck");
    for(const level of [0,1,2]){
      const parts=draws(p,await build(p,level));
      expect(axisHit(parts,.022,-1.27,1,1)?.part).toBe("pilot.pad");
      for(const foot of ["fore","port.aft","starboard.aft"]){
        expect(extents(parts.filter(x=>x.part===foot+".leg.shoe"),1)[0]).toBeCloseTo(0,5);
      }
      expect(extents(parts.filter(x=>!x.part.endsWith(".shoe")),1)[0]).toBeGreaterThan(.005);
      for(const side of ["port","starboard"]){
        for(const vane of [".upper",".lower"]){
          const ranges=parts.filter(x=>x.part===side+vane);
          expect(extents(ranges,2)[0]).toBeLessThan(-4.55);
          expect(extents(ranges,1)[0]).toBeGreaterThan(.10);
        }
      }
    }
  }
},30000);
it("sweeps actual indexed vertices over the complete phased motion, starting from arbitrary builds",async()=>{
  const card=cards.find(x=>x.id==="alpha3-vwing");
  if(!card)throw Error("No Models card");
  for(const park of [0,47,91,100]){
    const values=checkedGalleryValues(card,{...card.presets[0]?.values,park,span:108,chord:104,stance:1.48,canopy:53});
    const model=await card.build(values);
    const hold=bindMechanisms(model);
    expect(hold.stage?.profile).toBe(park===100?"deck":"orbit");
    const controls=model.mechanisms?.controls;
    if (!controls) throw Error("No Nimbus controls");
    expect(controls.map((x) => x.id)).toEqual(["park", "hatch"]);
    const [c, hatch] = controls;
    if (!c || !hatch) throw Error("No landing drive or canopy");
    expect(c.initial).toBe(park/100);
    expect(model.motionParents?.map((link) => link.part)).toEqual(hatch.outputs.map((op) => op.part));
    const found=new Set<string>();
    for(const mesh of model.meshes){
      for(const range of mesh.surfaces??[]){
        if(!/\.(upper|lower|leg)(\.|$)/u.test(range.part))continue;
        const ops=c.outputs.filter(item=>item.part===range.part);
        const sweep=compileRigidStroke(ops,c.initial);
        if(!sweep)throw Error("Missing sweep: "+range.part);
        let low=Infinity;
        for(let j=range.firstIndex;j<range.firstIndex+range.indexCount;j++){
          const i=3*(mesh.indices[j]??NaN),a=mesh.positions;
          low=Math.min(low,sweep([a[i]??NaN,a[i+1]??NaN,a[i+2]??NaN]).min[1]);
        }
        expect(low,range.part).toBeGreaterThan(-.00001);
        if(range.part.endsWith(".shoe"))expect(low).toBeCloseTo(0,5);
        found.add(range.part);
      }
    }
    expect(found).toContain("fore.leg.shoe");
    expect(found).toContain("starboard.lower");
    expect(found).toContain("port.upper.inside");
  }
},30000);
it("allows compact and wide compound edits without changing detail-independent owners", async () => {
  const { prepare, op, control, token } = await rig();
  for (const pin of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      nimbusGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[pin]]] : [])),
    );
    const prepared = await prepare(patch);
    const counts: number[] = [];
    for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
      const result = witness(
        await op.build({ prepared, level: 0, budget, token, geometryQuality }, control),
      );
      expect(new Set(draws(prepared, result).map((x) => x.part))).toEqual(
        new Set(prepared.construction.lods[0]?.exactParts),
      );
      counts.push(triangleCount(result));
    }
    expect(new Set(counts).size).toBe(4);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
  }
}, 30000);
it("projects a real pilot station, labelled lights and breakaway glazing",async()=>{
  const id="alpha3-vwing",model="star-wars/"+id;
  for(const preset of nimbusGallery.presets){
    for(const lod of ["near","mid","far"] as const){
      const build=await buildFlight(id,{preset:preset.name,lod,damage:true});
      expect(build.pilot?.eye[1]).toBeGreaterThan(build.pilot?.seat[1]??Infinity);
      expect(build.pilot?.floor).toBeLessThan(build.pilot?.seat[1]??-Infinity);
      expect(build.pilot?.toeStop).toBeGreaterThan(build.pilot?.seat[2]??Infinity);
      expect(build.exhausts).toHaveLength(2);
      expect(build.groups[0]?.anchors).toHaveLength(4);
      expect(build.engines[0]?.initial).toBe(Number(preset.values.power)/100);
      expect(build.model.emissionControls?.map(c=>c.path)).toEqual(lod==="far"?[["engines"]]:[["engines"],["cockpit"]]);
      const stock=build.model.fracture?.components;
      expect(stock?.find(x=>x.part==="canopy")?.breakaway).toBe(true);
      expect(stock?.find(x=>x.part==="port.upper")?.solid).toBe(true);
      expect(stock?.find(x=>x.part==="tub")?.solid).toBeFalsy();
    }
  }
  const fleet=await buildFleet({pilot:{model},contacts:[],quality:"eco",materials:"standard",seed:81});
  expect(fleet.pilot?.positions.length).toBeGreaterThan(1000);
},45000);
it("rejects unknown controls, bad replay requests and underfunded builds", async () => {
  for (const edit of [
    { length: NaN },
    { spokes: 7.5 },
    { park: 101 },
    { tips: 1 },
    { cockpit: true },
    { design: "other" },
  ])
    expect(() => decodeNimbusParameters(edit)).toThrow();
  const { prepare, op, token, control } = await rig(),
    prepared = await prepare();
  expect(
    (await op.build({ prepared, level: 0, token, budget: { ...budget, triangles: 1 } }, control))
      .kind,
  ).toBe("Unknown");
  expect((await op.build({ prepared, level: 4, token, budget }, control)).kind).toBe("Unknown");
});
