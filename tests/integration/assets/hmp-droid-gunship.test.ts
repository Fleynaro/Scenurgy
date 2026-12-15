import { createHash } from "node:crypto";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { createInteractionPlayer, ownerOf } from "../../../apps/client/gallery/interactions/player";
import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import {
  hmpConstruction, hmpDefaults, decodeHmpParameters, hmpGallery,
} from "@scenurgy/star-wars-pack/spacecraft/hmp-droid-gunship";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { motionFrames } from "../../../apps/client/gallery/interactions/motion-frames";

const id = "hmp-droid-gunship";
it("rejects unknown or partial typed overrides without losing explicit zeros",()=>{
  for (const bad of [{pods:-1},{pods:8},{deflection:0.1},{beam:Infinity},{cockpit:true},{marks:1}])
    expect(()=>decodeHmpParameters(bad)).toThrow();
  expect(decodeHmpParameters({beacon:0,marks:false,pods:0})).toMatchObject({beacon:0,marks:false,pods:0});
});

it.each(hmpGallery.presets)("HMP $name: keeps one assembly and one optical identity at each LOD",async({name,values})=>{
  const {lod,...raw} = values;
  expect(lod).toBe("near");
  const p = decodeHmpParameters(raw);
  const chart = hmpConstruction(p);
  expect(chart.attachments).toHaveLength(0);
  expect(chart.colliders.length).toBeGreaterThan(6);
  expect(new Set(chart.parts.map(part=>part.id)).size).toBe(chart.parts.length);
  const count = chart.parts.filter(part=>/\.saddle\.pod\d+$/u.test(part.id)).length;
  expect(count).toBe(2*p.pods);
  let previous = 48000;
  for(const [i,lod] of (["near","mid","far"] as const).entries()){
    const craft = await buildFlight(id,{preset:name,lod,damage:true});
    expect(craft.pilot).toBeUndefined();
    expect(craft.profile.cockpit).toBe(false);
    expect(craft.groups.map(g=>g.id)).toEqual(["all","chin","cheeks","outer"]);
    expect(craft.groups[0]?.anchors).toHaveLength(7);
    expect(craft.exhausts).toHaveLength(16);
    expect(craft.engines).toHaveLength(1);
    expect(craft.engines[0]?.initial).toBeCloseTo(p.driveLight/100);
    const owners = new Set(craft.model.meshes.flatMap(m=>m.surfaces?.map(face=>face.part)??[m.part]));
    expect(owners).toEqual(new Set(chart.lods[i]?.exactParts));
    expect(owners.has("port.badge")).toBe(p.marks && lod!=="far");
    expect(owners.has("starboard.saddle")).toBe(p.pods>0);
    expect(craft.half[2]*2).toBeCloseTo(p.length/100,1);
    const triangles = craft.model.meshes.reduce((n,m)=>n+m.indices.length/3,0);
    expect(triangles).toBeLessThan(previous);
    previous = triangles;
    expect(craft.model.meshes.length).toBeLessThanOrEqual(10);
    const bound = bindMechanisms(craft.model);
    expect(motionFrames(bound.motionParents,bound.mechanisms)).toBeDefined();
    expect(bound.mechanisms?.controls.filter(c=>c.id==="yaw")).toHaveLength(5);
    expect(bound.mechanisms?.controls.filter(c=>c.id==="pitch")).toHaveLength(5);
    expect(bound.mechanisms?.controls.filter(c=>c.pulse)).toHaveLength(5);
    expect(bound.mechanisms?.controls.find(c=>c.id==="spread")?.initial).toBeCloseTo(p.deflection/74);
    const parts = craft.model.fracture?.components;
    expect(parts?.find(c=>c.part==="hull")).toMatchObject({solid:true,structure:"root"});
    expect(parts?.find(c=>c.part==="starboard.eye")).toMatchObject({breakaway:true,supports:["starboard.socket"]});
  }
},30000);

it("refines only near curvature, not the inventory or the distant geometry",async()=>{
  const chart = hmpConstruction(hmpDefaults);
  const costs: number[] = [], far: number[] = [];
  for (const geometry of ["eco","standard","high","ultra"] as const){
    for (const lod of ["near","far"] as const) {
      const {model} = await buildFlight(id,{geometry,lod});
      const count = model.meshes.reduce((n,m)=>n+m.indices.length/3,0);
      const admitted = chart.lods[lod==="near"?0:2];
      if(!admitted) throw Error("Missing HMP level");
      const {exactParts,maxTriangles} = admitted;
      expect(new Set(model.meshes.flatMap(m=>m.surfaces?.map(s=>s.part)??[m.part]))).toEqual(new Set(exactParts));
      expect(count).toBeLessThan(maxTriangles);
      (lod==="near"?costs:far).push(count);
    }
  }
  expect(costs).toEqual([...costs].sort((a,b)=>a-b));
  expect(new Set(costs).size).toBe(4);
  expect(new Set(far).size).toBe(1);
},30000);

it("fits extreme typed settings; visible cuts do not require a hidden cabin",async()=>{
  for(const hi of [true,false]){
    const values: Record<string,number|boolean> = {};
    for(const field of hmpGallery.fields){
      if(field.kind==="range") values[field.key] = hi ? field.max : field.min;
      if(field.kind==="toggle") values[field.key] = hi;
    }
    const ship = await buildFlight(id,{values,geometry:"ultra",damage:true});
    expect(ship.groups[0]?.anchors).toHaveLength(7);
    const session = createGalleryDamageSession(ship.model);
    const hit = session.pick([0,5,0],[0,-1,0]);
    if(!hit) throw Error("No visible hub");
    expect(session.impact(hit,0.31,0.88).changed.length).toBeGreaterThan(0);
  }
},30000);

it.each(["near","mid","far"] as const)("HMP %s: the cosmetic pulse rides two parent poses and the folded leaf",async lod=>{
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const {model} = await buildFlight(id,{lod,preset:"Offline"});
    const bound = bindMechanisms(model);
    const draws = bound.meshes.map(source=>({source,mesh:new Mesh(source.part,scene)}));
    const player = createInteractionPlayer(bound.mechanisms,draws,()=>undefined,undefined,bound.lightControls,undefined,bound);
    const matrix = (part:string)=>{
      const draw = draws.find(({source})=>ownerOf(source)===part);
      if (!draw) throw Error("Missing HMP range " + part);
      return Array.from(draw.mesh.computeWorldMatrix(true).asArray());
    };
    const leaf="port.leaf", turn="port.outer", cap=turn+".cap", tip=turn+".lamp0.tip";
    const parked = matrix(tip), opposite = matrix("starboard.outer.lamp0.tip");
    const pose = (part:string,key:string,n:number,dt=2)=>{
      const control = player.controlForPart(part);
      if (!control) throw Error("Missing HMP control " + part);
      expect(control.id).toBe(key);
      player.target(control,n); player.advance(dt);
    };
    pose(leaf,"spread",0.2);
    const first = matrix(leaf);
    expect(matrix(tip)).toEqual(first);
    expect(first).not.toEqual(parked);
    const other = matrix("starboard.outer.lamp0.tip");
    expect(other).not.toEqual(opposite);
    pose(turn,"yaw",0.79);
    expect(matrix(tip)).toEqual(matrix(turn));
    expect(matrix(turn)).not.toEqual(first);
    pose(cap,"pitch",0.78);
    const atRest = matrix(tip);
    expect(atRest).toEqual(matrix(cap));
    expect(atRest).not.toEqual(matrix(turn));
    pose(tip,"stroke",1,0.1);
    expect(matrix(tip)).not.toEqual(atRest);
    expect(matrix(cap)).toEqual(atRest);
    player.advance(2);
    expect(matrix(tip)).toEqual(atRest);
    expect(matrix("starboard.outer.lamp0.tip")).toEqual(other);
    expect(player.controlForPart("port.eye")?.id).toBe("eyes");
    expect(player.controlForPart("starboard.drive.light")?.id).toBe("power");
    player.initial();player.advance(3);
    expect(player.atRest()).toBe(true);
    player.dispose();
  } finally {engine.dispose();}
},15000);

it.each(["near","mid","far"] as const)("HMP %s: replays finite stock and picks independent fittings, not contact boxes",async lod=>{
  const sample=async()=>{
    const {model}=await buildFlight(id,{lod,damage:true});
    const hash=createHash("sha256");
    let bytes=0;
    for(const m of model.meshes) {
      if(!m.normals) throw Error("Missing HMP surface normals");
      expect(m.positions.every(Number.isFinite)).toBe(true);
      expect(m.normals.every(Number.isFinite)).toBe(true);
      expect(m.normals.length).toBe(m.positions.length);
      expect(m.indices.every(i=>i<m.positions.length/3)).toBe(true);
      bytes+=m.positions.byteLength+m.normals.byteLength+m.indices.byteLength;
      hash.update(m.part).update(m.material).update(m.positions).update(m.normals).update(m.indices);
    }
    const limit = hmpConstruction(hmpDefaults).lods[["near","mid","far"].indexOf(lod)];
    if (!limit) throw Error("Missing HMP survey");
    expect(bytes).toBeLessThanOrEqual(limit.maxBytes);
    return {model, digest:hash.digest("hex")};
  };
  const {model,digest}=await sample();
  expect((await sample()).digest).toBe(digest);
  const session = createGalleryDamageSession(model);
  // The forward-facing rays hit opposite decorations; a proxy box would
  // return a single saddle. A top-down ray must stop at the cap over the
  // grille, not the machinery underneath.
  for (const sign of [-1,1]) {
    const side=sign<0?"port":"starboard";
    const pod=session.pick([sign*3.063,-0.625,4],[0,0,-1]);
    expect(pod?.part).toBe(side+".saddle.pod0");
    const slit=session.pick([sign*0.445,-0.733,7],[0,0,-1]);
    expect(slit?.part).toBe(side+".eye");
  }
  expect(session.pick([0.08,5,0],[0,-1,0])?.part).toBe("hub");
},30000);
