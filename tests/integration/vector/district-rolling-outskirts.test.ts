import { expect, it } from "vitest";
import type { Area, Feature, Page, VectorMap, XZ } from "../../../asset-packs/generation/contracts";
import { owner, pageBounds } from "../../../asset-packs/generation/core/geometry";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { inlandGround } from "../../../asset-packs/generation/core/inland-ground";
import { soilWithInland, surfaceFor, surfaceMeshes } from "../../../asset-packs/generation/terrain";

const p = (x: number, z: number): XZ => ({ x, z });
const ring = (a: number, b: number, c: number, d: number) => [p(a, b), p(c, b), p(c, d), p(a, d)];
const host: Area = { id: "Railway-workers-village", kind: "area", role: "settlement", points: ring(-184, -145, 153, 145) };
const access = { id: "School-approach", kind: "line", role: "road", width: 8, points: [p(-124, -175), p(-124, 180)] } as const;

function survey(seed: number, role: "district" | "context", level?: number, extra?: Feature) {
  const local: Area = { id: "Dry-quarter", kind: "area", role, points: ring(-178, -141, 149, 141),
    context: { density: .22, ...(level !== undefined && { urbanRelief: level }) } };
  const map: VectorMap = { seed, version: 1, mode: "exterior",
    context: { region: "russia", era: "modern", density: .22, urbanSpread: 0, urbanRelief: 0 },
    features: [host, local, access, ...(extra ? [extra] : [])] };
  const {prepared,issues}=prepareMap(map);
  expect(issues).toEqual([]);
  if(!prepared) throw Error("No authored district");
  const surveyAt = (at: XZ) => {
    const page=owner(at), map=prepared.forPage(page);
    return {map, bounds:pageBounds(page), surface:surfaceFor(map), reservations:[]};
  };
  const field = inlandGround(prepared, page => {
    const read=surveyAt(p(page.x*128+64,page.z*128+64));
    return {surface:read.surface,layout:{...read,page,lod:1,contextAt:prepared.contextAt,surveyAt,
      resolve:async()=>{throw Error("A terrain census cannot acquire assets");}}};
  });
  return {field,prepared,surveyAt};
}

it.each([613,1403])("restores a drawn district's dry outskirts without moving the street, seed %d", seed => {
  const district=survey(seed,"district",1), control=survey(seed,"context",1);
  const a=district.field, b=control.field;
  if(!a || !b) throw Error("Missing district ground; Context alone is not sufficient");
  // Check real, indexed terrain at the absolute stations used by the native contact solver.
  // This includes road setbacks, the adjacent unrequested territory and shared owner seam.
  for(let z=-112;z<=-12;z+=4)for(let x=-140;x<=28;x+=4){
    const y=a.knot(x,z);expect(y).toBe(b.knot(x,z));
    if(Math.abs(x+124)<=12)expect(y).toBe(0);
  }
  for(const sample of [p(-192,-20),p(160,-20),p(0,148)]) expect(a.knot(sample.x,sample.z)).toBe(0);
  const page: Page = {x:0,z:-1}, source=district.surveyAt(p(64,-64));
  const rendered=soilWithInland(source.surface,(x,z)=>a.knot(x,z),p=>a.apronDetail(p));
  const world=surfaceMeshes(pageBounds(page),rendered,()=>false,undefined,district.prepared.contextAt);
  const ground=world.find(i=>i.classId==="terrain");
  if(!ground?.meshes[0])throw Error("Missing physical terrain");
  const positions=ground.meshes[0].positions; let lifted=0;
  for(let j=0;j<positions.length;j+=3){
    const at=p(ground.at.x+positions[j]!,ground.at.z+positions[j+2]!);
    const y=ground.at.y+positions[j+1]!;
    expect(y).toBe(rendered.groundAt(at));
    if(y-source.surface.groundAt(at)>.05)lifted++;
  }
  expect(lifted).toBeGreaterThan(10);
});

it("does not survey hills for absent or zero consent or a wet authored town",()=>{
  const pond:Area={id:"Park-pond",kind:"area",role:"lake",points:ring(-96,-80,-64,-45)};
  const stream={id:"River",kind:"line",role:"river",width:13,points:[p(-74,-160),p(-50,150)]} as const;
  expect(survey(613,"district").field).toBeUndefined();
  expect(survey(613,"district",0).field).toBeUndefined();
  expect(survey(613,"district",1,pond).field).toBeUndefined();
  expect(survey(1403,"district",1,stream).field).toBeUndefined();
});
