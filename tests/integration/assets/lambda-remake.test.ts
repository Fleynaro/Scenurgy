import { readFileSync } from "node:fs";
import { expect,it } from "vitest";
import { checkedGalleryValues,type GalleryModel } from "@scenurgy/asset-sdk";
import {buildFlight} from "@scenurgy/star-wars-pack/spacecraft/flight";
import cards from "@scenurgy/star-wars-pack/gallery";
import {decode} from "../../../asset-packs/star-wars/spacecraft/ships/lambda-remake/contract";
import {fabricate} from "../../../asset-packs/star-wars/spacecraft/ships/lambda-remake/geometry";
import {directory} from "../../../asset-packs/star-wars/spacecraft/ships/lambda-remake/stock";

/** @returns Registered second card. Tests must never accept the original as a fallback. */
function installed(){
  const item = cards.find(card=>card.id==="lambda-remake");
  if(!item||!cards.find(card=>card.id==="lambda")) throw Error("Both shuttles must coexist");
  return item;
}

const count=(model:GalleryModel)=>model.meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
it("preserves source topology and applies the same three mechanisms at every preset",async()=>{
  const item=installed();
  for(const preset of item.presets){
    const checked=checkedGalleryValues(item,preset.values);
    const m=await item.build(checked);
    expect(count(m)).toBe(24484);
    expect(m.mechanisms?.controls.map(c=>c.id)).toEqual(["wing-fold","landing-gear","boarding-ramp"]);
    expect(m.meshes.every(draw=>!draw.skin&&!draw.surfaceMap)).toBe(true);
    expect(m.meshes.some(draw=>draw.stock==="panel")).toBe(true);
    expect(m.meshes.length).toBeLessThan(16);
  }
  expect(()=>decode({fold:101})).toThrow();
  expect(()=>decode({wingLength:10})).toThrow();
},20000);

it("compares all parked parts against skin matrices, apart from the deck offset",()=>{
  const data:unknown=JSON.parse(readFileSync("asset-packs/star-wars/spacecraft/ships/lambda-remake/stock-check.json","utf8"));
  if(!data||typeof data!=="object")throw Error("Missing independent endpoint evidence");
  const parked=fabricate(decode({fold:100,ramp:100,gearTravel:100}),0,new AbortController().signal);
  let largest=0, below=Infinity;
  const seen=new Set<string>();
  for (const batch of parked){
    let vertexStart=0;
    for(const range of batch.surfaces){
      const entry=directory.find(([id,,finish])=>id+"."+finish===range.slot);
      if(!entry)throw Error("Unknown part");
      const [name,,,,,vertices]=entry;
      const probe:unknown=Reflect.get(data,name);
      if(!Array.isArray(probe)||probe.length!==4||!probe.every(Number.isFinite))throw Error("No probe: "+name);
      const [i,x,y,z]=probe;
      if(!Number.isInteger(i)||i<0||i>=vertices)throw Error("Bad probe index");
      const offset=3*(vertexStart+Number(i));
      const [u,v,w]=batch.positions.subarray(offset,offset+3);
      if(u===undefined||v===undefined||w===undefined)throw Error("Unmapped probe");
      const error=Math.hypot(u-Number(x),v-2.9854-Number(y),w-Number(z));
      if(error>0.001)throw Error(name+" disagrees with author endpoint by "+String(error)+" metres");
      largest=Math.max(largest,error);
      for(let j=vertexStart;j<vertexStart+vertices;j++)below=Math.min(below,batch.positions[3*j+1]??Infinity);
      seen.add(name);
      vertexStart+=vertices;
    }
  }
  expect(seen.size).toBe(366);
  expect(largest).toBeLessThan(0.001);
  expect(Math.abs(below)).toBeLessThan(0.001);
});

it("keeps the fixed centre foil still and detaches buffers between jobs",()=>{
  const frame=(fold:number)=>fabricate(decode({fold}),0,new AbortController().signal);
  const a=frame(0),b=frame(50);
  for(const id of ["dorsal.ivory","port.wing.ivory","starboard.wing.ivory"]){
    const read=(batches:typeof a)=>{
      const draw=batches.find(m=>m.surfaces.some(s=>s.slot===id));
      const range=draw?.surfaces.find(s=>s.slot===id);
      if(!draw||!range)throw Error("No surface "+id);
      return Array.from(draw.indices.subarray(range.firstIndex,range.firstIndex+range.indexCount),
        i=>draw.positions[i*3+1]);
    };
    expect(JSON.stringify(read(a))===JSON.stringify(read(b))).toBe(id==="dorsal.ivory");
  }
  expect(a[0]?.positions.buffer).not.toBe(b[0]?.positions.buffer);
});

it("launches the independent flight edition, respecting physical cabin visibility and LOD",async()=>{
  const near=await buildFlight("lambda-remake",{lod:"near",geometry:"ultra",damage:true});
  expect(near.model.fracture).toBeDefined();
  expect(near.engines[0]?.parts.length).toBe(4);
  expect(near.pilot).toBeDefined();
  const far=await buildFlight("lambda-remake",{lod:"far",geometry:"eco"});
  expect(far.pilot).toBeUndefined();
  expect(count(far.model)).toBe(13972);
  expect(far.model.mechanisms?.controls).toHaveLength(3);
},15000);
