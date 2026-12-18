import {describe,expect,it} from "vitest";
import {originalCapture,originalCamera} from "../../asset-packs/real-cities/perm/kondratovo/reference/original-camera";
import {anchorApron,anchorLaneWidth,anchorPaint} from "../../asset-packs/real-cities/perm/kondratovo/reference/north-road-profile";
import {survey as contextSource} from "../../asset-packs/real-cities/perm/kondratovo/reference/survey-north";
import {originalContext} from "../../asset-packs/real-cities/perm/kondratovo/reference/north-context";
import {referenceObjects,photographGround} from "../../asset-packs/real-cities/perm/kondratovo/reference/reference-furniture";
import {streetCard} from "../../asset-packs/real-cities/perm/kondratovo/surfaces-gallery";
import {survey as primary} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
describe("Original photograph A and one owned map tile",()=>{
 it("calibrates a south-facing perspective at A, distinct from the north-facing alternate B",()=>{
  const [x,y,z,tx,ty,tz,v]=originalCamera;expect(Math.hypot(x,z)).toBeLessThan(1e-8);
  expect(tx).toBeGreaterThan(x);expect(tz).toBeGreaterThan(z);expect(ty).toBeGreaterThan(y);
  expect(Math.atan2(tx-x,-(tz-z))*180/Math.PI).toBeCloseTo(originalCapture.heading,4);
  expect(Math.asin((ty-y)/20)*180/Math.PI).toBeCloseTo(originalCapture.pitch,4);
  // A rectilinear vertical camera derived from the requested horizontal FOV at full native aspect.
  expect(v*180/Math.PI).toBeCloseTo(originalCapture.verticalFov,0);
  expect(originalCapture.heightConfidence).toContain("estimated");expect(originalCapture.station.endsWith("_1759223974")).toBe(true);
 });
 it("isolates secondary-map data, so switching cameras never enables a new authored tile",async()=>{
  const card=streetCard();const base=await card.build({lod:"far",view:"original",northContext:"off"});
  const comparison=await card.build({lod:"far",view:"original",northContext:"on"});
  const a=base.meshes.filter(m=>m.part.startsWith("perm/")).map(m=>m.part);
  const b=comparison.meshes.filter(m=>m.part.startsWith("perm/")).map(m=>m.part);
  expect(a).toEqual(b);expect(primary.tile.y).toBe(9903);expect(contextSource.tile.y).toBe(9902);
  expect(contextSource.usage).toBe("read-only-reference");
  expect(base.meshes.some(m=>m.part.startsWith("preview/reference/"))).toBe(false);
  expect(comparison.meshes.some(m=>m.part.includes("preview/reference/")&&m.part.includes("road-711474-"))).toBe(true);
  for(const p of card.presets) expect(p.values.northContext).toBe(p.values.view==="original"||p.values.view==="kiosk"?"on":"off");
 });
 it("routes height choices independently from street/camera and keeps the archived comparison accessible",async()=>{
  const modes:string[]=[];const card=streetCard((_lod,mode)=>{modes.push(String(mode));return {meshes:[]};});
  const presets=card.presets.filter(p=>p.values.view==="original");expect(presets).toHaveLength(2);
  const [photo,archive]=await Promise.all(presets.map(p=>card.build(p.values)));
  expect(modes).toEqual(["panorama","archive"]);expect(photo!.stage!.camera).toEqual(archive!.stage!.camera);
  expect(photo!.facts!["Height display"]).not.toEqual(archive!.facts!["Height display"]);
 });
 it("places evidence-backed comparison furniture on the expected street sides, not from one generic prop scatter",()=>{
  expect(referenceObjects.nearCrossing[0]).toBeGreaterThan(0);
  expect(referenceObjects.streetlight[1]).toBeLessThan(referenceObjects.pairedSigns[1]);
  expect(referenceObjects.curbRailFar[0]).toBeLessThan(0);
  expect(()=>photographGround(777,470)).toThrow();
  const tags=originalContext("mid").meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
  expect(tags.some(id=>id.startsWith("referenceA.lowCrossing."))).toBe(true);
  expect(tags.some(id=>id.startsWith("referenceA.publicVergeRail."))).toBe(true);
 });
 it("marks the visible 15 alternating bands inside the longer measured pedestrian route",()=>{
  const path=contextSource.objects.find(f=>f.id===anchorPaint.sourceId)!.paths[0]!;
  const route=Math.hypot(path[1]![0]-path[0]![0],path[1]![1]-path[0]![1]);expect(route).toBeGreaterThan(9.8);
  const canopy=originalContext("far");
  const white=canopy.meshes.find(m=>m.part.includes("road-711474-")&&m.material==="crosswalk-paint")!;
  const ochre=canopy.meshes.find(m=>m.part.includes("road-711474-")&&m.material==="weathered-yellow-marking")!;
  expect(white.indices.length/6).toBe(8);expect(ochre.indices.length/6).toBe(7);
  const width=anchorLaneWidth(contextSource.objects)!;expect(width).toBeGreaterThan(7.5);expect(width).toBeLessThan(route);
  expect(anchorApron(contextSource.objects)?.length).toBeGreaterThanOrEqual(4);
  expect(canopy.meshes.every(m=>/^preview\//.test(m.part))).toBe(true);
  expect(canopy.meshes.some(m=>/(vehicle|pedestrian-person|spawn)/i.test(m.material))).toBe(false);
 });
});
